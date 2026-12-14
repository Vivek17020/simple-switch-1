import { corsHeaders } from "../_shared/cors.ts";
import { HttpError, requireAdmin, serviceClient } from "../_shared/corpus-auth.ts";
import { ContextError, gatherApprovedContext } from "../_shared/knowledge-context.ts";
import {
  GENERATION_MODEL,
  MAX_QUESTIONS_PER_REQUEST,
  QUESTION_BATCH_SIZE,
  generateQuestionBatch,
} from "../_shared/question-generation.ts";
import { DIFFICULTIES, GENERATED_QUESTION_TYPES } from "../_shared/generation-validation.ts";
import { evaluateGeneratedQuestion, reconcileCounters } from "../_shared/knowledge-generation-evaluation.ts";
import { requireCount, requireEnum, requireScope } from "../_shared/generation-request.ts";
import { normalizeQuestionText } from "../_shared/knowledge-normalization.ts";
import { resolveQuestionIdentity } from "../_shared/question-dedup.ts";
import {
  QUESTION_PROMPT_VERSION,
  createOrResumeRun,
  finalizeRun,
  logGenerationEvent,
  recordProcessedSources,
  resolveRunStatus,
  safeErrorMessage,
} from "../_shared/knowledge-generation.ts";

const DEDUP_TABLES = ["knowledge_questions", "knowledge_generated_questions"];


/**
 * Admin-only AI question generation from approved + verified knowledge.
 * Writes only to knowledge_generated_questions (origin = ai_derived) at
 * needs_review / unverified / not published / not indexable.
 * Source questions and pyq_questions are read for dedup only, never modified.
 */
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  const db = serviceClient();
  let runId: string | null = null;

  try {
    const { userId } = await requireAdmin(req);
    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;

    // --- Strict validation: bad input is a 400, never a silent clamp. ---
    const scope = requireScope(body);
    const questionType = requireEnum(body?.question_type, "question_type", GENERATED_QUESTION_TYPES, "mcq_single");
    const difficulty = requireEnum(body?.difficulty, "difficulty", DIFFICULTIES, "medium");
    const language = requireEnum(body?.language, "language", ["en", "hi"] as const, "en");
    const count = requireCount(body?.count, "count", MAX_QUESTIONS_PER_REQUEST, 5);
    const retryRunId = str(body?.run_id);

    const apiKey = Deno.env.get("LOVABLE_API_KEY");
    if (!apiKey) throw new HttpError(500, "LOVABLE_API_KEY is not configured");

    // --- Auditable run first: every request is traceable even when it fails. ---
    const run = await createOrResumeRun(db, {
      runId: retryRunId,
      generationType: "questions",
      scope,
      language,
      questionType,
      difficulty,
      requestedCount: count,
      model: GENERATION_MODEL,
      promptVersion: QUESTION_PROMPT_VERSION,
      userId,
    });
    runId = run.id;
    logGenerationEvent("generation_run_start", {
      run_id: runId,
      type: "questions",
      question_type: questionType,
      difficulty,
      requested: count,
      resumed: run.resumed,
      reused: run.reused,
    });


    // --- Context: approved + verified admin-corpus knowledge only, derived server-side. ---
    const ctx = await gatherApprovedContext(db, scope);
    const chunkIds = new Set(ctx.chunks.map((c) => c.id));
    const chunkById = new Map(ctx.chunks.map((c) => [c.id, c]));
    const conceptNames = new Set(ctx.concepts.map((c) => c.name.trim().toLowerCase()));
    const conceptIdByName = new Map(ctx.concepts.map((c) => [c.name.trim().toLowerCase(), c.id]));

    // Resumability: batches already processed by an earlier attempt are skipped.
    const processed = new Set(run.processed_source_ids ?? []);
    const processedList = [...processed];

    const avoid: string[] = [];
    let generated = run.generated_count;
    let accepted = run.accepted_count;
    let duplicates = run.duplicate_count;
    let rejected = run.rejected_count;
    let promptTokens = 0;
    let completionTokens = 0;
    const errors: string[] = [];

    for (let offset = 0; offset < count; offset += QUESTION_BATCH_SIZE) {
      const batchKey = `${runId}:${offset}`;
      if (processed.has(batchKey)) continue;
      const batchCount = Math.min(QUESTION_BATCH_SIZE, count - offset);

      const batch = await generateQuestionBatch(
        apiKey,
        ctx,
        { count, difficulty, questionType, language },
        batchCount,
        avoid,
      );
      promptTokens += batch.usage.prompt_tokens ?? 0;
      completionTokens += batch.usage.completion_tokens ?? 0;
      if (batch.error) errors.push(batch.error);
      rejected += batch.malformed;
      generated += batch.candidates.length;

      for (const candidate of batch.candidates) {
        const validChunkIds = candidate.source_chunk_ids.filter((id) => chunkIds.has(id)).slice(0, 3);
        const chunkTexts = validChunkIds.map((id) => chunkById.get(id)!.content_chunk);

        // --- Deterministic QA: answer integrity, provenance, notation, fabrication. ---
        const evaluation = evaluateGeneratedQuestion(candidate, {
          chunkIds,
          conceptNames,
          chunkTexts,
          validChunkIds,
        });
        if (!evaluation.valid) {
          rejected++;
          errors.push(`rejected: ${evaluation.issues.slice(0, 3).join(", ")}`);
          continue;
        }

        const normalized = normalizeQuestionText(candidate.question_text);

        const identity = await resolveQuestionIdentity(
          db,
          apiKey,
          {
            exam_category_id: scope.exam_category_id,
            chapter_id: scope.chapter_id,
            subject: scope.subject,
            question_type: questionType,
            language,
          },
          normalized,
          candidate.question_text,
          { tables: DEDUP_TABLES, includePyq: true },
        );

        const isDuplicate = identity.decision === "same";
        const isPossible = identity.decision === "possible";
        const conceptId = candidate.concept_name
          ? conceptIdByName.get(candidate.concept_name.trim().toLowerCase()) ?? scope.concept_id
          : scope.concept_id;

        const grounding = evaluation.grounding_score / 100;
        const qaIssues = [
          ...evaluation.issues.map((code) => ({ severity: "error", code })),
          ...evaluation.warnings.map((code) => ({ severity: "warning", code })),
        ];


        const { data: inserted, error: insertError } = await db
          .from("knowledge_generated_questions")
          .insert({
            exam_category_id: scope.exam_category_id,
            chapter_id: scope.chapter_id,
            concept_id: conceptId ?? null,
            subject: scope.subject,
            question_text: candidate.question_text,
            normalized_text: normalized,
            question_type: questionType,
            options_json: candidate.options,
            correct_answer: candidate.correct_answer,
            solution_markdown: candidate.explanation,
            explanation_markdown: candidate.explanation,
            calculation_check: candidate.calculation_check,
            difficulty: candidate.difficulty ?? difficulty,
            language,
            // --- Server-derived state. Never accepted from the browser. ---
            origin: "ai_derived",
            status: isDuplicate ? "duplicate" : "needs_review",
            verification_status: "unverified",
            is_indexable: false,
            is_published: false,
            published_at: null,
            canonical_url: null,
            quality_score: evaluation.quality_score / 100,
            qa_score: evaluation.quality_score,
            qa_issues: qaIssues,
            quality_tier: evaluation.tier,
            grounding_score: grounding,
            generation_confidence: evaluation.confidence,
            source_document_id: validChunkIds.length ? chunkById.get(validChunkIds[0])!.document_id : null,
            source_chunk_ids: validChunkIds,
            duplicate_of_id:
              isDuplicate && identity.matchTable === "knowledge_generated_questions" ? identity.matchId : null,
            duplicate_of_source_id:
              identity.matchTable && identity.matchTable !== "knowledge_generated_questions"
                ? identity.matchId
                : null,
            duplicate_warning: isPossible
              ? `Possible duplicate of ${identity.matchTable} ${identity.matchId} (similarity ${
                identity.similarity.toFixed(3)
              })`
              : null,
            batch_key: batchKey,
            generation_run_id: runId,
            generated_by: userId,
          })
          .select("id")
          .single();

        if (insertError) {
          // The unique identity index makes a re-run land here instead of duplicating.
          if (/duplicate key|unique constraint/i.test(insertError.message)) duplicates++;
          else {
            rejected++;
            errors.push(safeErrorMessage(insertError.message));
          }
          continue;
        }

        // --- Provenance is derived server-side, never trusted from the browser. ---
        const sourceRows = validChunkIds.map((id) => {
          const chunk = chunkById.get(id)!;
          return {
            generated_question_id: inserted.id,
            document_id: chunk.document_id,
            chunk_id: chunk.id,
            concept_id: conceptId ?? null,
            page_number: chunk.page_number,
            source_excerpt: (candidate.source_excerpt ?? chunk.content_chunk).slice(0, 2000),
            relevance_score: 1 / validChunkIds.length,
            grounding_confidence: grounding,
          };
        });
        if (sourceRows.length) await db.from("knowledge_generated_question_sources").insert(sourceRows);

        if (isDuplicate) duplicates++;
        else {
          accepted++;
          avoid.push(candidate.question_text);
        }
      }

      processedList.push(batchKey);
      await recordProcessedSources(db, runId, processedList);
      logGenerationEvent("generation_batch_done", {
        run_id: runId,
        batch: batchKey,
        accepted,
        duplicates,
        rejected,
      });
    }

    const status = resolveRunStatus(count, accepted, errors.length > 0);

    // Counters must add up; a mismatch is recorded rather than hidden.
    const reconciliation = reconcileCounters({ generated, accepted, rejected, duplicates });
    if (!reconciliation.ok && reconciliation.note) errors.push(reconciliation.note);

    await finalizeRun(db, runId, {
      generated_count: generated,
      accepted_count: accepted,
      duplicate_count: duplicates,
      rejected_count: rejected,
      prompt_tokens: promptTokens || null,
      completion_tokens: completionTokens || null,
      source_chunk_ids: [...chunkIds],
      status,
      error_message: errors.length ? safeErrorMessage(errors.slice(0, 5).join(" | ")) : null,
    });

    logGenerationEvent("generation_run_finalize", {
      run_id: runId,
      status,
      requested: count,
      generated,
      accepted,
      duplicates,
      rejected,
      counters_ok: reconciliation.ok,
    });

    return json({
      run_id: runId,
      status,
      resumed: run.resumed,
      requested: count,
      generated,
      accepted,
      duplicates,
      rejected,
      counters_ok: reconciliation.ok,
      model: GENERATION_MODEL,
      prompt_version: QUESTION_PROMPT_VERSION,
      source_chunks: chunkIds.size,
      errors: errors.slice(0, 5).map(safeErrorMessage),
    });

  } catch (err) {
    const status = err instanceof HttpError ? err.status : err instanceof ContextError ? 422 : 500;
    const message = safeErrorMessage(err instanceof Error ? err.message : "Generation failed");
    if (runId) {
      await finalizeRun(db, runId, { status: "failed", error_message: message });
    }
    return json({ error: message, run_id: runId }, status);
  }
});

function json(payload: unknown, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function str(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

