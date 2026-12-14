import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { HttpError, requireAdmin, serviceClient } from "../_shared/corpus-auth.ts";
import { buildChunks, corpusStats, type RawPage } from "../_shared/corpus-text.ts";

/** Normalizes + chunks extracted page text and upserts chunks. Deterministic, no LLM. */
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const { userId } = await requireAdmin(req);
    const body = await req.json().catch(() => ({}));

    const documentId = body?.document_id;
    if (typeof documentId !== "string" || !documentId) throw new HttpError(400, "Missing document_id");

    const pages: RawPage[] = Array.isArray(body?.pages)
      ? body.pages
          .filter((p: unknown) => p && typeof (p as RawPage).page === "number")
          .map((p: RawPage) => ({ page: p.page, text: typeof p.text === "string" ? p.text : "" }))
      : [];
    if (!pages.length) throw new HttpError(400, "Send at least one page");

    const db = serviceClient();

    const { data: doc, error: docError } = await db
      .from("user_pdf_documents")
      .select("id, ownership_type")
      .eq("id", documentId)
      .maybeSingle();
    if (docError) throw new HttpError(500, docError.message);
    if (!doc) throw new HttpError(404, "Document not found");
    if (doc.ownership_type !== "admin_corpus") throw new HttpError(403, "Not an admin corpus document");

    await db
      .from("user_pdf_documents")
      .update({
        status: "processing",
        processing_stage: "normalizing",
        processing_started_at: new Date().toISOString(),
        processing_error: null,
        updated_at: new Date().toISOString(),
      })
      .eq("id", documentId);

    const stats = corpusStats(pages);
    const chunks = buildChunks(pages);

    if (!chunks.length) {
      const emptyPages = pages.length - stats.pages_with_text;
      await failDocument(
        db,
        documentId,
        `No usable text after extraction: ${emptyPages} of ${pages.length} pages had no readable content.`,
      );
      throw new HttpError(422, "No usable text could be extracted from this PDF");
    }

    // Postgres text cannot store NUL or lone surrogates; some PDFs extract them and the
    // insert then dies with "unsupported Unicode escape sequence".
    const pgSafe = (s: string) =>
      s.replace(/\u0000/g, "").replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, "");

    const rows = chunks.map((c) => ({
      document_id: documentId,
      exam_category_id: body.exam_category_id || null,
      chapter_id: body.chapter_id || null,
      user_id: userId,
      source_label: body.source_label || null,
      page_number: c.page_number,
      chunk_index: c.chunk_index,
      content_chunk: pgSafe(c.content_chunk),
      token_count: c.token_count,
      content_type: c.content_type,
      language: body.language || "en",
      visibility: "public",
      tenant_id: null,
    }));


    // Retries upsert onto the stable (document_id, page_number, chunk_index) identity.
    for (let i = 0; i < rows.length; i += 200) {
      const slice = rows.slice(i, i + 200);
      const { error } = await db
        .from("document_embeddings")
        .upsert(slice, { onConflict: "document_id,page_number,chunk_index" });
      if (error) {
        await failDocument(db, documentId, `Chunk write failed at chunk ${i}: ${error.message}`);
        throw new HttpError(500, error.message);
      }
    }

    // Drop chunks left over from an earlier, longer run of the same document.
    const maxPage = Math.max(...chunks.map((c) => c.page_number));
    await db.from("document_embeddings").delete().eq("document_id", documentId).gt("page_number", maxPage);

    const { count } = await db
      .from("document_embeddings")
      .select("id", { count: "exact", head: true })
      .eq("document_id", documentId);

    const { count: embedded } = await db
      .from("document_embeddings")
      .select("id", { count: "exact", head: true })
      .eq("document_id", documentId)
      .not("embedding", "is", null);

    await db
      .from("user_pdf_documents")
      .update({
        status: "processing",
        processing_stage: "awaiting_embedding",
        page_count: pages.length,
        pages_with_text: stats.pages_with_text,
        total_characters: stats.total_characters,
        chunks_count: count ?? chunks.length,
        embedded_chunks_count: embedded ?? 0,
        extraction_tier: body.extraction_tier || null,
        processing_error: null,
        updated_at: new Date().toISOString(),
      })
      .eq("id", documentId);

    return json({
      document_id: documentId,
      chunks: count ?? chunks.length,
      pages: pages.length,
      pages_with_text: stats.pages_with_text,
      total_characters: stats.total_characters,
      processing_stage: "awaiting_embedding",
    });
  } catch (err) {
    const status = err instanceof HttpError ? err.status : 500;
    const message = err instanceof Error ? err.message : "Ingestion failed";
    if (status >= 500) console.error("corpus-ingest", message);
    return json({ error: message }, status);
  }
});

async function failDocument(db: ReturnType<typeof serviceClient>, id: string, error: string) {
  await db
    .from("user_pdf_documents")
    .update({ status: "failed", processing_error: error, updated_at: new Date().toISOString() })
    .eq("id", id);
}

function json(payload: unknown, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}
