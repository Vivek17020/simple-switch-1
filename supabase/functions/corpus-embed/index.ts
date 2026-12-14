import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { HttpError, requireAdmin, serviceClient } from "../_shared/corpus-auth.ts";

const GATEWAY = "https://ai.gateway.lovable.dev/v1/embeddings";
const REQUIRED_DIMENSION = 1536;
const BATCH_SIZE = 64;

/**
 * Independently retryable embedding stage.
 * No model is chosen by name alone: a single controlled probe must return a vector
 * whose length is exactly 1536 before any production embedding runs. If it does not,
 * chunks stay intact with embedding = NULL and the document stays at awaiting_embedding.
 * Vectors are never truncated or padded, and the column dimension is never changed.
 */
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    await requireAdmin(req);
    const body = await req.json().catch(() => ({}));
    const documentId = body?.document_id;
    if (typeof documentId !== "string" || !documentId) throw new HttpError(400, "Missing document_id");

    const apiKey = Deno.env.get("LOVABLE_API_KEY");
    const db = serviceClient();

    if (!apiKey) {
      return await pending(db, documentId, "AI gateway is not configured for this project");
    }

    const candidates: string[] = Array.isArray(body?.models) && body.models.length
      ? body.models.filter((m: unknown) => typeof m === "string")
      : ["openai/text-embedding-3-small", "text-embedding-3-small"];

    // --- Controlled probe: verify the exact returned dimension programmatically. ---
    let model: string | null = null;
    const probeNotes: string[] = [];
    for (const candidate of candidates) {
      const probe = await embed(apiKey, candidate, ["dimension probe"]);
      if (!probe.ok) {
        probeNotes.push(`${candidate}: ${probe.error}`);
        continue;
      }
      const length = probe.vectors[0]?.length ?? 0;
      if (length !== REQUIRED_DIMENSION) {
        probeNotes.push(`${candidate}: returned ${length} dimensions, expected ${REQUIRED_DIMENSION}`);
        continue;
      }
      model = candidate;
      break;
    }

    if (!model) {
      return await pending(
        db,
        documentId,
        `No verified ${REQUIRED_DIMENSION}-dimension embedding model is available. ${probeNotes.join("; ")}`,
      );
    }

    await db
      .from("user_pdf_documents")
      .update({ status: "processing", processing_stage: "embedding", updated_at: new Date().toISOString() })
      .eq("id", documentId);

    const { data: chunks, error } = await db
      .from("document_embeddings")
      .select("id, content_chunk")
      .eq("document_id", documentId)
      .is("embedding", null)
      .order("page_number", { ascending: true })
      .limit(2000);
    if (error) throw new HttpError(500, error.message);

    let embedded = 0;
    const failures: string[] = [];

    for (let i = 0; i < (chunks?.length ?? 0); i += BATCH_SIZE) {
      const batch = chunks!.slice(i, i + BATCH_SIZE);
      const result = await embed(apiKey, model, batch.map((c) => c.content_chunk));
      if (!result.ok) {
        failures.push(`batch ${i / BATCH_SIZE + 1}: ${result.error}`);
        continue; // per-batch isolation — never discard extracted chunks
      }
      if (result.vectors.length !== batch.length || result.vectors.some((v) => v.length !== REQUIRED_DIMENSION)) {
        failures.push(`batch ${i / BATCH_SIZE + 1}: unexpected vector shape`);
        continue;
      }
      for (let j = 0; j < batch.length; j++) {
        const { error: upErr } = await db
          .from("document_embeddings")
          .update({ embedding: result.vectors[j] as unknown as string })
          .eq("id", batch[j].id);
        if (upErr) failures.push(`chunk ${batch[j].id}: ${upErr.message}`);
        else embedded++;
      }
    }

    const { count: total } = await db
      .from("document_embeddings")
      .select("id", { count: "exact", head: true })
      .eq("document_id", documentId);
    const { count: done } = await db
      .from("document_embeddings")
      .select("id", { count: "exact", head: true })
      .eq("document_id", documentId)
      .not("embedding", "is", null);

    const complete = (done ?? 0) > 0 && (done ?? 0) === (total ?? 0);
    await db
      .from("user_pdf_documents")
      .update({
        status: complete ? "completed" : "processing",
        processing_stage: complete ? "done" : "awaiting_embedding",
        embedded_chunks_count: done ?? 0,
        chunks_count: total ?? 0,
        processing_completed_at: complete ? new Date().toISOString() : null,
        processing_error: failures.length ? failures.slice(0, 5).join("; ") : null,
        updated_at: new Date().toISOString(),
      })
      .eq("id", documentId);

    return json({
      model,
      dimension: REQUIRED_DIMENSION,
      embedded_now: embedded,
      embedded_total: done ?? 0,
      chunks_total: total ?? 0,
      complete,
      failures,
    });
  } catch (err) {
    const status = err instanceof HttpError ? err.status : 500;
    const message = err instanceof Error ? err.message : "Embedding failed";
    if (status >= 500) console.error("corpus-embed", message);
    return json({ error: message }, status);
  }
});

async function embed(
  apiKey: string,
  model: string,
  input: string[],
): Promise<{ ok: true; vectors: number[][] } | { ok: false; error: string }> {
  try {
    const res = await fetch(GATEWAY, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({ model, input, encoding_format: "float" }),
    });
    if (!res.ok) {
      const detail = await res.text();
      return { ok: false, error: `HTTP ${res.status} ${detail.slice(0, 200)}` };
    }
    const data = await res.json();
    const vectors = (data?.data ?? []).map((d: { embedding: number[] }) => d.embedding);
    if (!vectors.length) return { ok: false, error: "no embeddings returned" };
    return { ok: true, vectors };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "request failed" };
  }
}

/** Embeddings pending provider configuration — chunks and document stay intact. */
async function pending(db: ReturnType<typeof serviceClient>, documentId: string, reason: string) {
  const { count: total } = await db
    .from("document_embeddings")
    .select("id", { count: "exact", head: true })
    .eq("document_id", documentId);

  await db
    .from("user_pdf_documents")
    .update({
      status: "processing",
      processing_stage: "awaiting_embedding",
      chunks_count: total ?? 0,
      processing_error: `Embeddings pending provider configuration. ${reason}`,
      updated_at: new Date().toISOString(),
    })
    .eq("id", documentId);

  return json({
    embeddings_pending: true,
    reason,
    chunks_total: total ?? 0,
    processing_stage: "awaiting_embedding",
  });
}

function json(payload: unknown, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}
