import { corsHeaders } from "../_shared/cors.ts";
import { HttpError, requireAdmin, serviceClient } from "../_shared/corpus-auth.ts";

/**
 * Admin-only publication control for knowledge questions and concepts.
 *
 * Publication is always explicit. This function re-reads the current database
 * row, re-checks eligibility server-side, and refuses blocked or stale records.
 * The enforce_knowledge_publish_gate trigger remains the final enforcement.
 *
 * Nothing is ever deleted here — unpublish only reverts publication fields.
 */

const SITE_ORIGIN = "https://www.thebulletinbriefs.in";
const PUBLIC_LANGUAGE = "en";

type Action = "publish" | "unpublish" | "preview";
type Kind = "question" | "concept";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

const nonEmpty = (v: unknown) => typeof v === "string" && v.trim().length > 0;

function slugify(input: string): string {
  return input
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/[\s_]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

function questionBlockReason(q: Record<string, any>): string | null {
  if (q.origin === "student") return "student-origin content cannot be published";
  if (q.tenant_id !== null) return "tenant-scoped content cannot be published";
  if (q.language !== PUBLIC_LANGUAGE) return `language ${q.language} is not publishable`;
  if (q.verification_status !== "verified") return "not verified";
  if (!["approved", "published"].includes(q.status)) return `status ${q.status} is not publishable`;
  if (q.duplicate_of_id) return "duplicate questions cannot be published";
  if (!nonEmpty(q.question_text)) return "question text is empty";
  return null;
}

function conceptBlockReason(c: Record<string, any>): string | null {
  if (c.origin === "student") return "student-origin content cannot be published";
  if (c.tenant_id !== null) return "tenant-scoped content cannot be published";
  if (c.language !== PUBLIC_LANGUAGE) return `language ${c.language} is not publishable`;
  if (c.verification_status !== "verified") return "not verified";
  if (!["approved", "published"].includes(c.status)) return `status ${c.status} is not publishable`;
  if (!nonEmpty(c.name)) return "concept name is empty";
  if (!nonEmpty(c.description_markdown) && !nonEmpty(c.latex)) {
    return "concept has no description or formula (thin content)";
  }
  return null;
}

async function conceptCanonicalUrl(db: ReturnType<typeof serviceClient>, concept: Record<string, any>) {
  const [{ data: exam }, { data: chapter }] = await Promise.all([
    db.from("exam_categories").select("slug").eq("id", concept.exam_category_id).maybeSingle(),
    concept.chapter_id
      ? db.from("chapters_and_topics").select("slug").eq("id", concept.chapter_id).maybeSingle()
      : Promise.resolve({ data: null }),
  ]);
  if (!exam?.slug || !chapter?.slug) return null;
  return `${SITE_ORIGIN}/knowledge/${exam.slug}/${chapter.slug}/${concept.slug}`;
}

async function publishQuestion(db: ReturnType<typeof serviceClient>, id: string, expectedUpdatedAt?: string) {
  const { data: row, error } = await db.from("knowledge_questions").select("*").eq("id", id).maybeSingle();
  if (error) throw new HttpError(500, error.message);
  if (!row) return { id, ok: false, reason: "record not found" };
  if (expectedUpdatedAt && row.updated_at !== expectedUpdatedAt) {
    return { id, ok: false, reason: "record changed since the page loaded — refresh and retry" };
  }
  const blocked = questionBlockReason(row);
  if (blocked) return { id, ok: false, reason: blocked };

  const slug = nonEmpty(row.slug)
    ? row.slug.trim()
    : `${slugify(String(row.question_text).slice(0, 70)) || "question"}-${String(row.id).slice(0, 8)}`;
  const canonical = `${SITE_ORIGIN}/knowledge/questions/${slug}`;

  const { data: updated, error: upErr } = await db
    .from("knowledge_questions")
    .update({
      slug,
      canonical_url: canonical,
      status: "published",
      is_indexable: true,
      published_at: row.published_at ?? new Date().toISOString(),
    })
    .eq("id", id)
    .select("id, slug, canonical_url, status, is_indexable, published_at")
    .maybeSingle();
  if (upErr) return { id, ok: false, reason: upErr.message };
  // The database trigger is the final gate — verify it did not veto us.
  if (!updated?.is_indexable || updated.status !== "published") {
    return { id, ok: false, reason: "database publish gate rejected the record" };
  }
  return { id, ok: true, slug: updated.slug, canonical_url: updated.canonical_url };
}

async function publishConcept(db: ReturnType<typeof serviceClient>, id: string, expectedUpdatedAt?: string) {
  const { data: row, error } = await db.from("knowledge_concepts").select("*").eq("id", id).maybeSingle();
  if (error) throw new HttpError(500, error.message);
  if (!row) return { id, ok: false, reason: "record not found" };
  if (expectedUpdatedAt && row.updated_at !== expectedUpdatedAt) {
    return { id, ok: false, reason: "record changed since the page loaded — refresh and retry" };
  }
  const blocked = conceptBlockReason(row);
  if (blocked) return { id, ok: false, reason: blocked };

  const canonical = await conceptCanonicalUrl(db, row);
  if (!canonical) return { id, ok: false, reason: "concept has no exam/chapter path for a canonical URL" };

  const { data: updated, error: upErr } = await db
    .from("knowledge_concepts")
    .update({
      status: "published",
      is_published: true,
      published_at: row.published_at ?? new Date().toISOString(),
    })
    .eq("id", id)
    .select("id, slug, status, is_published, published_at")
    .maybeSingle();
  if (upErr) return { id, ok: false, reason: upErr.message };
  if (!updated?.is_published || updated.status !== "published") {
    return { id, ok: false, reason: "database publish gate rejected the record" };
  }
  return { id, ok: true, slug: updated.slug, canonical_url: canonical };
}

async function unpublish(db: ReturnType<typeof serviceClient>, kind: Kind, id: string) {
  const table = kind === "question" ? "knowledge_questions" : "knowledge_concepts";
  const patch =
    kind === "question"
      ? { status: "approved", is_indexable: false, published_at: null }
      : { status: "approved", is_published: false, published_at: null };
  const { data, error } = await db.from(table).update(patch).eq("id", id).select("id").maybeSingle();
  if (error) return { id, ok: false, reason: error.message };
  if (!data) return { id, ok: false, reason: "record not found" };
  return { id, ok: true };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    await requireAdmin(req);
    const db = serviceClient();

    const body = await req.json().catch(() => ({}));
    const action = body.action as Action;
    const kind = body.kind as Kind;
    const ids: string[] = Array.isArray(body.ids) ? body.ids.filter((v: unknown) => typeof v === "string") : [];
    const expectedUpdatedAt: string | undefined =
      typeof body.expected_updated_at === "string" ? body.expected_updated_at : undefined;

    if (!["publish", "unpublish", "preview"].includes(action)) {
      return json({ error: "action must be publish, unpublish or preview" }, 400);
    }
    if (!["question", "concept"].includes(kind)) {
      return json({ error: "kind must be question or concept" }, 400);
    }
    if (ids.length === 0) return json({ error: "ids is required" }, 400);
    if (ids.length > 200) return json({ error: "maximum 200 records per request" }, 400);

    if (action === "preview") {
      const table = kind === "question" ? "knowledge_questions" : "knowledge_concepts";
      const { data, error } = await db.from(table).select("*").in("id", ids);
      if (error) throw new HttpError(500, error.message);
      const eligible: string[] = [];
      const blocked: { id: string; reason: string }[] = [];
      for (const row of data ?? []) {
        const reason = kind === "question" ? questionBlockReason(row) : conceptBlockReason(row);
        if (reason) blocked.push({ id: row.id, reason });
        else eligible.push(row.id);
      }
      return json({ eligible_count: eligible.length, blocked_count: blocked.length, eligible, blocked });
    }

    const results = [];
    for (const id of ids) {
      try {
        if (action === "publish") {
          results.push(
            kind === "question"
              ? await publishQuestion(db, id, ids.length === 1 ? expectedUpdatedAt : undefined)
              : await publishConcept(db, id, ids.length === 1 ? expectedUpdatedAt : undefined),
          );
        } else {
          results.push(await unpublish(db, kind, id));
        }
      } catch (e) {
        results.push({ id, ok: false, reason: e instanceof Error ? e.message : "unknown error" });
      }
    }

    const succeeded = results.filter((r) => r.ok);
    const failed = results.filter((r) => !r.ok);

    return json({
      action,
      kind,
      requested: ids.length,
      succeeded: succeeded.length,
      skipped: failed.length,
      results,
    }, failed.length > 0 && succeeded.length === 0 ? 409 : 200);
  } catch (error) {
    if (error instanceof HttpError) return json({ error: error.message }, error.status);
    console.error("knowledge-publish error", error);
    return json({ error: error instanceof Error ? error.message : "Unexpected error" }, 500);
  }
});
