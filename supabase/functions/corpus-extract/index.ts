import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { HttpError, requireAdmin, serviceClient } from "../_shared/corpus-auth.ts";
import {
  extractBatch,
  probeModel,
  selectPendingChunks,
  type SourceChunk,
} from "../_shared/knowledge-extraction.ts";

import {
  cleanSourceText,
  conceptKey,
  jaccard,
  normalizeConceptName,
  normalizeLatex,
  normalizeQuestionText,
  questionSeo,
  scoreQuestion,
  slugify,
  validateConcept,
} from "../_shared/knowledge-normalization.ts";
import { resolveQuestionIdentity } from "../_shared/question-dedup.ts";

const DEFAULT_BATCH_SIZE = 12;
const DEFAULT_MAX_BATCHES = 12;

/**
 * Source-grounded knowledge extraction for admin corpus documents.
 * Everything it writes lands at status='needs_review' / verification_status='unverified'.
 * It never publishes, never touches student documents, and is resumable per chunk.
 */
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  let runId: string | null = null;
  const db = serviceClient();

  try {
    const { userId } = await requireAdmin(req);
    const body = await req.json().catch(() => ({}));

    const documentId = body?.document_id;
    if (typeof documentId !== "string" || !documentId) throw new HttpError(400, "Missing document_id");

    const batchSize = clampInt(body?.batch_size, 5, 20, DEFAULT_BATCH_SIZE);
    const maxBatches = clampInt(body?.max_batches, 1, 40, DEFAULT_MAX_BATCHES);
    // Re-extraction of already-processed chunks only happens when explicitly forced.
    const force = body?.force === true;

    // --- Server-side ownership gate: student documents can never enter this pipeline. ---
    const { data: doc, error: docError } = await db
      .from("user_pdf_documents")
      .select("id, title, file_name, subject, ownership_type, tenant_id, exam_category_id, chapter_id, status")
      .eq("id", documentId)
      .maybeSingle();
    if (docError) throw new HttpError(500, docError.message);
    if (!doc) throw new HttpError(404, "Document not found");
    if (doc.ownership_type !== "admin_corpus") throw new HttpError(403, "Not an admin corpus document");
    if (doc.tenant_id !== null) throw new HttpError(403, "Tenant-scoped documents are out of scope");

    const apiKey = Deno.env.get("LOVABLE_API_KEY");

    // --- Chunks: public admin corpus chunks only. ---
    const { data: allChunks, error: chunkError } = await db
      .from("document_embeddings")
      .select("id, page_number, chunk_index, content_chunk, visibility")
      .eq("document_id", documentId)
      .order("page_number", { ascending: true })
      .order("chunk_index", { ascending: true })
      .limit(5000);
    if (chunkError) throw new HttpError(500, chunkError.message);

    const chunks: SourceChunk[] = (allChunks ?? [])
      .filter((c: { visibility: string }) => c.visibility === "public")
      .map((c: SourceChunk) => ({
        id: c.id,
        page_number: c.page_number,
        chunk_index: c.chunk_index,
        content_chunk: c.content_chunk,
      }));
    if (!chunks.length) throw new HttpError(422, "This document has no public corpus chunks to extract from");

    // --- Resumable run row ---
    const { data: runHistory } = await db
      .from("knowledge_extraction_runs")
      .select("id, processed_chunk_ids, concepts_extracted, questions_extracted, duplicates_detected, invalid_items, status, started_at")
      .eq("document_id", documentId)
      .order("started_at", { ascending: false });

    // Chunk-level idempotency spans every run for this document (see selectPendingChunks).
    const selection = selectPendingChunks(chunks, runHistory ?? [], force);
    const pending = selection.pending;
    const processed = new Set<string>(selection.processed);
    let run = selection.resumeRun as { id: string } | null;



    if (!pending.length) {
      const latest = run ?? (runHistory ?? [])[0] ?? null;
      if (latest) {
        runId = latest.id;
        await db
          .from("knowledge_extraction_runs")
          .update({ status: "completed", completed_at: new Date().toISOString(), total_chunks: chunks.length })
          .eq("id", latest.id);
      }
      return json({
        document_id: documentId,
        run_id: runId,
        status: "completed",
        message: "All chunks were already extracted for this document. Pass force:true to re-extract.",
      });
    }

    if (!run) {
      const { data: created, error } = await db
        .from("knowledge_extraction_runs")
        .insert({
          document_id: documentId,
          status: "processing",
          total_chunks: chunks.length,
          created_by: userId,
        })
        .select("id, processed_chunk_ids, concepts_extracted, questions_extracted, duplicates_detected, invalid_items, status")
        .single();
      if (error) throw new HttpError(500, error.message);
      run = created;
    }
    runId = run.id;

    // --- Provider probe before any processing. ---
    if (!apiKey) return await failRun(db, runId, "AI gateway is not configured for this project (LOVABLE_API_KEY missing)");
    const probe = await probeModel(apiKey);
    if (!probe.model) {
      return await failRun(db, runId, `No usable extraction model: ${probe.notes.join("; ")}`);
    }
    const model = probe.model;

    await db
      .from("knowledge_extraction_runs")
      .update({ status: "processing", model, total_chunks: chunks.length, error_message: null })
      .eq("id", runId);

    // Chapter name for concept/SEO context only.
    let chapterName: string | null = null;
    if (doc.chapter_id) {
      const { data: chapter } = await db
        .from("chapters_and_topics")
        .select("name")
        .eq("id", doc.chapter_id)
        .maybeSingle();
      chapterName = chapter?.name ?? null;
    }

    const counters = {
      concepts: run.concepts_extracted ?? 0,
      questions: run.questions_extracted ?? 0,
      duplicates: run.duplicates_detected ?? 0,
      invalid: run.invalid_items ?? 0,
    };
    let batchesRun = 0;
    let batchError: string | null = null;

    for (let i = 0; i < pending.length && batchesRun < maxBatches; i += batchSize) {
      const batch = pending.slice(i, i + batchSize);
      const extraction = await extractBatch(apiKey, model, batch, { subject: doc.subject, chapter: chapterName });

      if (!extraction.ok) {
        batchError = extraction.error;
        break; // earlier batches stay persisted
      }

      counters.invalid += extraction.result.invalid;

      // --- Concepts ---
      const conceptIdsByName = new Map<string, string>();
      for (const concept of extraction.result.concepts) {
        const check = validateConcept({
          name: concept.name,
          kind: concept.kind,
          source_excerpt: concept.source_excerpt,
          page_number: concept.page_number,
          latex: concept.latex,
        });
        if (!check.ok) {
          counters.invalid++;
          continue;
        }
        const conceptId = await upsertConcept(db, {
          name: normalizeConceptName(concept.name),
          kind: concept.kind,
          description: concept.description,
          latex: concept.latex,
          source_excerpt: concept.source_excerpt,
          page_number: concept.page_number,
          exam_category_id: doc.exam_category_id ?? null,
          chapter_id: doc.chapter_id ?? null,
          subject: doc.subject ?? null,
          document_id: documentId,
          created_by: userId,
        });
        if (conceptId) {
          conceptIdsByName.set(normalizeConceptName(concept.name).toLowerCase(), conceptId.id);
          if (conceptId.created) counters.concepts++;
        }
      }

      // --- Questions ---
      for (const question of extraction.result.questions) {
        const chunk =
          batch.find((c) => c.page_number === question.page_number && c.content_chunk.includes(question.source_excerpt.slice(0, 40))) ??
          batch.find((c) => c.page_number === question.page_number) ??
          null;

        const normalized = normalizeQuestionText(question.question_text);
        if (!normalized) {
          counters.invalid++;
          continue;
        }

        const scope = {
          exam_category_id: doc.exam_category_id ?? null,
          chapter_id: doc.chapter_id ?? null,
          subject: doc.subject ?? null,
          question_type: question.question_type,
          language: "en",
        };

        const identity = await resolveQuestionIdentity(db, apiKey, scope, normalized, question.question_text);

        let questionId: string | null = null;

        if (identity.decision === "same" && identity.matchId) {
          questionId = identity.matchId;
          counters.duplicates++;
        } else {
          const conceptId = question.concept_name
            ? conceptIdsByName.get(normalizeConceptName(question.concept_name).toLowerCase()) ?? null
            : null;

          const quality = scoreQuestion({
            question_text: question.question_text,
            question_type: question.question_type,
            options: question.options,
            correct_answer: question.correct_answer,
            solution: question.solution,
            source_excerpt: question.source_excerpt,
            page_number: question.page_number,
            chunk_id: chunk?.id ?? null,
            extraction_confidence: question.confidence,
          });

          const seo = questionSeo(question.question_text, chapterName);

          const { data: inserted, error } = await db
            .from("knowledge_questions")
            .insert({
              exam_category_id: doc.exam_category_id ?? null,
              chapter_id: doc.chapter_id ?? null,
              concept_id: conceptId,
              subject: doc.subject ?? null,
              question_text: cleanSourceText(question.question_text),
              normalized_text: normalized,
              question_type: question.question_type,
              options_json: question.options,
              correct_answer: question.correct_answer,
              solution_markdown: question.solution,
              difficulty: question.difficulty,
              exam_year: question.exam_year,
              origin: "source",
              status: "needs_review",
              quality_score: quality,
              verification_status: "unverified",
              language: "en",
              slug: `${seo.slug}-${crypto.randomUUID().slice(0, 8)}`,
              canonical_url: null,
              seo_title: seo.seo_title,
              seo_description: seo.seo_description,
              is_indexable: false,
              published_at: null,
              duplicate_of_id: identity.decision === "possible" ? identity.matchId : null,
              tenant_id: null,
              created_by: userId,
            })
            .select("id")
            .single();

          if (error) {
            counters.invalid++;
            continue;
          }
          questionId = inserted.id;
          counters.questions++;
          if (identity.decision === "possible") counters.duplicates++;
        }

        // --- Provenance: one row per appearance. ---
        if (questionId) {
          const { data: existingSource } = await db
            .from("knowledge_question_sources")
            .select("id")
            .eq("question_id", questionId)
            .eq("document_id", documentId)
            .eq("page_number", question.page_number)
            .limit(1);

          if (!existingSource?.length) {
            await db.from("knowledge_question_sources").insert({
              question_id: questionId,
              document_id: documentId,
              page_number: question.page_number,
              chunk_id: chunk?.id ?? null,
              source_excerpt: question.source_excerpt,
              extraction_confidence: question.confidence,
              extracted_at: new Date().toISOString(),
            });
          }
        }
      }

      for (const c of batch) processed.add(c.id);
      batchesRun++;

      await db
        .from("knowledge_extraction_runs")
        .update({
          processed_chunk_ids: [...processed],
          processed_chunks: processed.size,
          concepts_extracted: counters.concepts,
          questions_extracted: counters.questions,
          duplicates_detected: counters.duplicates,
          invalid_items: counters.invalid,
        })
        .eq("id", runId);
    }

    const allDone = processed.size >= chunks.length;
    const status = batchError ? "partial" : allDone ? "completed" : "partial";

    await db
      .from("knowledge_extraction_runs")
      .update({
        status,
        error_message: batchError,
        completed_at: status === "completed" ? new Date().toISOString() : null,
      })
      .eq("id", runId);

    return json({
      document_id: documentId,
      run_id: runId,
      status,
      model,
      total_chunks: chunks.length,
      processed_chunks: processed.size,
      concepts_extracted: counters.concepts,
      questions_extracted: counters.questions,
      duplicates_detected: counters.duplicates,
      invalid_items: counters.invalid,
      error: batchError,
    });
  } catch (err) {
    const status = err instanceof HttpError ? err.status : 500;
    const message = err instanceof Error ? err.message : "Extraction failed";
    if (runId) {
      await db
        .from("knowledge_extraction_runs")
        .update({ status: "failed", error_message: message })
        .eq("id", runId)
        .then(() => {}, () => {});
    }
    // Log every failure, not only 5xx — a silent 4xx is what makes the UI say
    // "Edge Function failed" with nothing to debug.
    console.error("corpus-extract failed", status, message, err instanceof Error ? err.stack : "");
    return json({ error: message }, status);
  }

});

/**
 * Reuses an existing canonical concept instead of inserting a phrasing variant.
 * Four conservative stages, all deterministic:
 *   1. exact deterministic slug
 *   2. canonical concept key (qualifier/stopword/word-order/inflection folded)
 *   3. identical normalized LaTeX within the same chapter
 *   4. high lexical overlap (Jaccard >= 0.85) on the concept key tokens
 * Anything below those thresholds stays a separate concept — "Parallel Axis Theorem"
 * and "Perpendicular Axis Theorem" must never collapse into one another.
 */
// deno-lint-ignore no-explicit-any
async function upsertConcept(db: any, input: {
  name: string;
  kind: string;
  description: string | null;
  latex: string | null;
  source_excerpt: string;
  page_number: number;
  exam_category_id: string | null;
  chapter_id: string | null;
  subject: string | null;
  document_id: string;
  created_by: string;
}): Promise<{ id: string; created: boolean } | null> {
  const slug = slugify(`${input.name}-${input.kind}`);
  const key = conceptKey(input.name);
  const latexKey = normalizeLatex(input.latex);

  let lookup = db
    .from("knowledge_concepts")
    .select("id, name, slug, latex, chapter_id")
    .eq("language", "en")
    .limit(1000);
  lookup = input.exam_category_id
    ? lookup.eq("exam_category_id", input.exam_category_id)
    : lookup.is("exam_category_id", null);

  const { data: candidates } = await lookup;
  const scope = (candidates ?? []) as Array<{
    id: string;
    name: string;
    slug: string;
    latex: string | null;
    chapter_id: string | null;
  }>;

  const bySlug = scope.find((c) => c.slug === slug);
  if (bySlug) return { id: bySlug.id, created: false };

  const byKey = scope.find((c) => conceptKey(c.name) === key);
  if (byKey) return { id: byKey.id, created: false };

  if (latexKey.length > 6) {
    const byLatex = scope.find(
      (c) => c.chapter_id === input.chapter_id && normalizeLatex(c.latex) === latexKey,
    );
    if (byLatex) return { id: byLatex.id, created: false };
  }

  const keyTokens = new Set(key.split("-").filter(Boolean));
  const byOverlap = scope.find(
    (c) => jaccard(keyTokens, new Set(conceptKey(c.name).split("-").filter(Boolean))) >= 0.85,
  );
  if (byOverlap) return { id: byOverlap.id, created: false };

  const { data, error } = await db
    .from("knowledge_concepts")
    .insert({
      exam_category_id: input.exam_category_id,
      chapter_id: input.chapter_id,
      subject: input.subject,
      name: input.name,
      slug,
      kind: input.kind,
      description_markdown: input.description,
      latex: input.latex,
      language: "en",
      origin: "source",
      status: "needs_review",
      verification_status: "unverified",
      is_published: false,
      source_document_id: input.document_id,
      source_page: input.page_number,
      source_excerpt: input.source_excerpt,
      tenant_id: null,
      created_by: input.created_by,
    })
    .select("id")
    .single();

  if (error) return null;
  return { id: data.id, created: true };
}

// deno-lint-ignore no-explicit-any
async function failRun(db: any, runId: string, message: string) {
  await db
    .from("knowledge_extraction_runs")
    .update({ status: "failed", error_message: message, completed_at: new Date().toISOString() })
    .eq("id", runId);
  return json({ error: message, run_id: runId, status: "failed" }, 502);
}

function clampInt(value: unknown, min: number, max: number, fallback: number) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.trunc(n)));
}

function json(payload: unknown, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}
