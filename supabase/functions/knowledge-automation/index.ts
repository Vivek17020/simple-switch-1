import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { serviceClient } from "../_shared/corpus-auth.ts";
import {
  AUTOMATION_CAPS,
  type AutomationAction,
  type DocumentSnapshot,
  planAutomation,
} from "../_shared/knowledge-automation.ts";

/**
 * Scheduled knowledge automation worker.
 *
 * Safe subset only: it moves admin corpus documents forward to the review desk
 * (embed → extract → queue generation) and stops there. It never approves,
 * verifies, publishes or indexes anything — every downstream function it calls
 * writes needs_review / unverified rows, and the planner's action union has no
 * approve/publish member.
 *
 * Concurrency: guarded by the existing exam_job_state lease so overlapping cron
 * ticks or a manual invocation can never run two passes at once.
 */

const JOB_KEY = "knowledge-automation";
const LEASE_SECONDS = 600;

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const CRON_SECRET = Deno.env.get("KNOWLEDGE_AUTOMATION_SECRET") || "";
const QUESTION_FN_URL = Deno.env.get("KNOWLEDGE_QUESTION_FN_URL") ||
  `${SUPABASE_URL}/functions/v1/knowledge-question-generate`;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  // Only the platform may run this: the service-role key, the env cron secret,
  // or the Vault-held token pg_cron sends (verified server-side, never read here).
  const auth = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "").trim();
  const secret = req.headers.get("x-automation-secret") || "";
  const db = serviceClient();
  let authorised = (SERVICE_KEY && auth === SERVICE_KEY) || (CRON_SECRET && secret === CRON_SECRET);
  if (!authorised && secret) {
    const { data } = await db.rpc("verify_automation_secret", { _token: secret });
    authorised = data === true;
  }
  if (!authorised) return json({ error: "Not authorised" }, 401);

  const body = await req.json().catch(() => ({}));
  const dryRun = body?.dry_run === true;

  const { data: leased, error: leaseError } = await db.rpc("acquire_exam_job_lease", {
    _job_key: JOB_KEY,
    _lease_seconds: LEASE_SECONDS,
  });
  if (leaseError) return json({ error: leaseError.message }, 500);
  if (leased !== true) return json({ skipped: "another pass holds the lease" }, 200);

  const started = Date.now();
  const results: Record<string, unknown>[] = [];
  let actions: AutomationAction[] = [];

  try {
    const snapshot = await buildSnapshot(db);
    actions = planAutomation({ documents: snapshot });

    for (const action of actions) {
      if (dryRun) {
        results.push({ ...action, executed: false });
        continue;
      }
      const outcome = await execute(action);
      results.push({ kind: action.kind, document_id: action.document_id, ...outcome });
    }


    await log(db, "completed", { actions: actions.length, results }, null);
    await db.rpc("release_exam_job_lease", {
      _job_key: JOB_KEY,
      _result: { actions: actions.length, ok: true },
    });

    return json({
      job: JOB_KEY,
      dry_run: dryRun,
      caps: AUTOMATION_CAPS,
      planned: actions.length,
      results,
      duration_ms: Date.now() - started,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Automation pass failed";
    console.error("knowledge-automation", message);
    await log(db, "failed", { actions: actions.length, results }, message);
    await db.rpc("release_exam_job_lease", { _job_key: JOB_KEY, _result: { ok: false, error: message } });
    return json({ error: message }, 500);
  }
});

/** Builds the planner input from live tables. Read-only. */
async function buildSnapshot(db: ReturnType<typeof serviceClient>): Promise<DocumentSnapshot[]> {
  const { data: docs, error } = await db
    .from("user_pdf_documents")
    .select(
      "id, ownership_type, tenant_id, processing_stage, status, chunks_count, embedded_chunks_count, exam_category_id, chapter_id, updated_at",
    )
    .eq("ownership_type", "admin_corpus")
    .is("tenant_id", null)
    .order("updated_at", { ascending: true })
    .limit(AUTOMATION_CAPS.documentsPerPass);
  if (error) throw new Error(error.message);

  const documents: DocumentSnapshot[] = [];
  for (const doc of docs || []) {
    const { data: run } = await db
      .from("knowledge_extraction_runs")
      .select("status, updated_at, concepts_extracted")
      .eq("document_id", doc.id)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    const { count: attempts } = await db
      .from("knowledge_extraction_runs")
      .select("id", { count: "exact", head: true })
      .eq("document_id", doc.id)
      .in("status", ["failed", "partial"]);

    let hasGenerationRun = false;
    if (doc.exam_category_id || doc.chapter_id) {
      let q = db.from("knowledge_generation_runs").select("id", { count: "exact", head: true });
      q = doc.chapter_id ? q.eq("chapter_id", doc.chapter_id) : q.eq("exam_category_id", doc.exam_category_id);
      const { count } = await q;
      hasGenerationRun = (count ?? 0) > 0;
    }

    documents.push({
      id: doc.id,
      ownership_type: doc.ownership_type,
      tenant_id: doc.tenant_id,
      processing_stage: doc.processing_stage,
      status: doc.status,
      chunks_count: doc.chunks_count,
      embedded_chunks_count: doc.embedded_chunks_count,
      exam_category_id: doc.exam_category_id,
      chapter_id: doc.chapter_id,
      extraction: run ? { status: run.status, updated_at: run.updated_at } : null,
      concepts_extracted: run?.concepts_extracted ?? 0,
      has_generation_run: hasGenerationRun,
      last_attempt_at: null,
      attempts: attempts ?? 0,
    });
  }
  return documents;
}

async function execute(action: AutomationAction): Promise<Record<string, unknown>> {
  const url = action.kind === "embed"
    ? `${SUPABASE_URL}/functions/v1/corpus-embed`
    : action.kind === "extract"
    ? `${SUPABASE_URL}/functions/v1/corpus-extract`
    : QUESTION_FN_URL;

  try {
    const res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        // Server-to-server: the downstream function recognises the service-role
        // key as an internal caller. The key never leaves the server.
        Authorization: `Bearer ${SERVICE_KEY}`,
        apikey: SERVICE_KEY,
      },
      body: JSON.stringify(action.payload),
    });
    const text = await res.text();
    return { ok: res.ok, status: res.status, response: text.slice(0, 400) };
  } catch (err) {
    return { ok: false, status: 0, response: err instanceof Error ? err.message : "request failed" };
  }
}

async function log(
  db: ReturnType<typeof serviceClient>,
  status: string,
  summary: Record<string, unknown>,
  error: string | null,
) {
  await db.from("exam_agent_runs").insert({
    job_key: JOB_KEY,
    phase: "knowledge_automation",
    input_summary: summary,
    action: "advance_pipeline",
    status,
    error,
  });
}

function json(payload: unknown, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}
