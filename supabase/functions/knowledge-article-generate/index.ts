import { corsHeaders } from "../_shared/cors.ts";
import { HttpError, requireAdmin, serviceClient } from "../_shared/corpus-auth.ts";
import { ContextError, gatherApprovedContext } from "../_shared/knowledge-context.ts";
import { ARTICLE_MODEL, MAX_ARTICLES_PER_REQUEST, generateArticle } from "../_shared/article-generation.ts";
import {
  classifyArticleDuplicate,
  evaluateGeneratedArticle,
  reconcileCounters,
} from "../_shared/knowledge-generation-evaluation.ts";
import { requireCount, requireEnum, requireScope } from "../_shared/generation-request.ts";
import { slugify } from "../_shared/knowledge-normalization.ts";
import {
  ARTICLE_PROMPT_VERSION,
  createOrResumeRun,
  finalizeRun,
  logGenerationEvent,
  recordProcessedSources,
  resolveRunStatus,
  safeErrorMessage,
} from "../_shared/knowledge-generation.ts";

/**
 * Admin-only AI article drafting from approved + verified knowledge.
 * Drafts land at needs_review / unverified / not published / not indexable with
 * full server-derived provenance. Nothing here is published, routed publicly,
 * or added to any sitemap.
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
    const language = requireEnum(body?.language, "language", ["en", "hi"] as const, "en");
    const length = requireEnum(body?.length, "length", ["short", "medium", "long"] as const, "medium");
    const count = requireCount(body?.count, "count", MAX_ARTICLES_PER_REQUEST, 1);
    const retryRunId = str(body?.run_id);

    const apiKey = Deno.env.get("LOVABLE_API_KEY");
    if (!apiKey) throw new HttpError(500, "LOVABLE_API_KEY is not configured");

    // --- Auditable run first: every request is traceable even when it fails. ---
    const run = await createOrResumeRun(db, {
      runId: retryRunId,
      generationType: "article",
      scope,
      language,
      requestedCount: count,
      targetLength: LENGTH_WORDS[length] ?? null,
      model: ARTICLE_MODEL,
      promptVersion: ARTICLE_PROMPT_VERSION,
      userId,
    });
    runId = run.id;
    logGenerationEvent("generation_run_start", {
      run_id: runId,
      type: "article",
      length,
      requested: count,
      resumed: run.resumed,
      reused: run.reused,
    });

    const ctx = await gatherApprovedContext(db, scope);
    const chunkIds = new Set(ctx.chunks.map((c) => c.id));
    const chunkById = new Map(ctx.chunks.map((c) => [c.id, c]));

    // Existing drafts in the same scope, read-only, for duplicate classification.
    const { data: existingArticles } = await db
      .from("knowledge_articles")
      .select("id, title, slug, content_markdown, concept_id")
      .eq("language", language)
      .or(
        [
          scope.chapter_id ? `chapter_id.eq.${scope.chapter_id}` : null,
          scope.concept_id ? `concept_id.eq.${scope.concept_id}` : null,
          scope.exam_category_id ? `exam_category_id.eq.${scope.exam_category_id}` : null,
        ].filter(Boolean).join(","),
      )
      .limit(100);
    const existing = (existingArticles ?? []) as Array<
      { id: string; title: string; slug: string; content_markdown: string; concept_id: string | null }
    >;

    // Resumability: articles already produced by an earlier attempt are skipped.
    const processed = new Set(run.processed_source_ids ?? []);
    const processedList = [...processed];

    let generated = run.generated_count;
    let accepted = run.accepted_count;
    let rejected = run.rejected_count;
    let duplicates = run.duplicate_count;
    let promptTokens = 0;
    let completionTokens = 0;
    const errors: string[] = [];
    const articles: Array<{ id: string; title: string; quality_score: number; grounding_score: number }> = [];


    for (let i = 0; i < count; i++) {
      const batchKey = `${runId}:${i}`;
      if (processed.has(batchKey)) continue;

      const result = await generateArticle(apiKey, ctx, length);
      promptTokens += result.usage.prompt_tokens ?? 0;
      completionTokens += result.usage.completion_tokens ?? 0;
      if (result.error) errors.push(safeErrorMessage(result.error));
      if (!result.article) {
        rejected++;
        processedList.push(batchKey);
        await recordProcessedSources(db, runId, processedList);
        continue;
      }
      generated++;

      const validChunkIds = result.article.source_chunk_ids.filter((id) => chunkIds.has(id));
      const chunkTexts = validChunkIds.map((id) => chunkById.get(id)!.content_chunk);
      const documentIds = [...new Set(validChunkIds.map((id) => chunkById.get(id)!.document_id))];

      // --- Deterministic QA: structure, provenance, notation, fabrication. ---
      const evaluation = evaluateGeneratedArticle(result.article, {
        chunkIds,
        chunkTexts,
        validChunkIds,
        documentIds,
      });
      if (!evaluation.valid) {
        rejected++;
        errors.push(safeErrorMessage(evaluation.issues.slice(0, 3).join(", ")));
        processedList.push(batchKey);
        await recordProcessedSources(db, runId, processedList);
        continue;
      }

      const slug = `${slugify(result.article.title)}-${runId!.slice(0, 8)}${count > 1 ? `-${i + 1}` : ""}`;

      const dup = classifyArticleDuplicate(
        {
          title: result.article.title,
          slug,
          content_markdown: result.article.content_markdown,
          concept_id: scope.concept_id,
        },
        existing,
      );
      const isDuplicate = dup.decision === "exact_duplicate";

      const quality = evaluation.quality_score / 100;
      const grounding = evaluation.grounding_score / 100;
      const qaIssues = [
        ...evaluation.issues.map((code) => ({ severity: "error", code })),
        ...evaluation.warnings.map((code) => ({ severity: "warning", code })),
        ...(dup.decision === "distinct"
          ? []
          : [{ severity: isDuplicate ? "error" : "warning", code: `${dup.decision}:${dup.matchId}` }]),
      ];

      const { data: inserted, error: insertError } = await db
        .from("knowledge_articles")
        .insert({
          exam_category_id: scope.exam_category_id,
          chapter_id: scope.chapter_id,
          concept_id: scope.concept_id,
          subject: scope.subject,
          title: result.article.title,
          slug,
          excerpt: result.article.excerpt,
          content_markdown: result.article.content_markdown,
          // Audit trail: admin edits never overwrite what the model produced.
          original_generated_content: result.article.content_markdown,
          seo_title: result.article.seo_title,
          seo_description: result.article.seo_description,
          language,
          // --- Server-derived state. Never accepted from the browser. ---
          origin: "ai_derived",
          status: isDuplicate ? "duplicate" : "needs_review",
          verification_status: "unverified",
          is_published: false,
          is_indexable: false,
          published_at: null,
          canonical_url: null,
          quality_score: quality,
          qa_score: evaluation.quality_score,
          qa_issues: qaIssues,
          quality_tier: evaluation.tier,
          grounding_score: grounding,
          generation_confidence: evaluation.confidence,
          source_document_ids: documentIds,
          source_chunk_ids: validChunkIds,
          generation_run_id: runId,
          created_by: userId,
          updated_by: userId,
        })
        .select("id, title")
        .single();


      if (insertError) {
        rejected++;
        errors.push(safeErrorMessage(insertError.message));
        processedList.push(batchKey);
        await recordProcessedSources(db, runId, processedList);
        continue;
      }

      // --- Provenance is derived server-side, never trusted from the browser. ---
      const sourceRows = validChunkIds.slice(0, 24).map((id) => {
        const chunk = chunkById.get(id)!;
        return {
          article_id: inserted.id,
          document_id: chunk.document_id,
          chunk_id: chunk.id,
          concept_id: scope.concept_id,
          page_number: chunk.page_number,
          source_excerpt: chunk.content_chunk.slice(0, 2000),
        };
      });
      if (sourceRows.length) await db.from("knowledge_article_sources").insert(sourceRows);

      if (isDuplicate) duplicates++;
      else {
        accepted++;
        existing.push({
          id: inserted.id,
          title: result.article.title,
          slug,
          content_markdown: result.article.content_markdown,
          concept_id: scope.concept_id,
        });
      }
      articles.push({ id: inserted.id, title: inserted.title, quality_score: quality, grounding_score: grounding });

      processedList.push(batchKey);
      await recordProcessedSources(db, runId, processedList);
      logGenerationEvent("generation_batch_done", {
        run_id: runId,
        batch: batchKey,
        accepted,
        duplicates,
        rejected,
        tier: evaluation.tier,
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
      articles,
      model: ARTICLE_MODEL,
      prompt_version: ARTICLE_PROMPT_VERSION,
      source_chunks: chunkIds.size,
      errors: errors.slice(0, 5).map(safeErrorMessage),
    });

  } catch (err) {
    const status = err instanceof HttpError ? err.status : err instanceof ContextError ? 422 : 500;
    const message = safeErrorMessage(err instanceof Error ? err.message : "Generation failed");
    if (runId) await finalizeRun(db, runId, { status: "failed", error_message: message });
    return json({ error: message, run_id: runId }, status);
  }
});

const LENGTH_WORDS: Record<string, number> = { short: 750, medium: 1300, long: 2100 };

function json(payload: unknown, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function str(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

