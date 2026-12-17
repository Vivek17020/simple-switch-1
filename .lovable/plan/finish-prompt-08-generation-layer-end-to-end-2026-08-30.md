# Finish Prompt 08 — generation layer end to end

Verified state: the migration, `_shared/knowledge-generation.ts`, the updated validation/prompt/dedup modules and the rewritten `knowledge-question-generate` all exist. `knowledge-article-generate/index.ts` still uses the old inline run handling. `supabase/config.toml` contains only `project_id`. Generation currently lives as tabs inside `AdminKnowledgeReview.tsx` (Generate Questions, Generate Article, AI Questions, Article Drafts) — there is no standalone generation page, no sidebar entry, and no Origin filter.

## 1. Article function parity

Rewrite `knowledge-article-generate/index.ts` to mirror the question function:

- Use `createOrResumeRun` / `recordProcessedSources` / `resolveRunStatus` / `finalizeRun` with `ARTICLE_PROMPT_VERSION`, accepting an optional `run_id` for retry of failed/partial runs.
- Store `source_document_ids`, `source_chunk_ids`, `grounding_score` (via `computeGroundingScore`), `generation_confidence` (via `clampConfidence`) and `grounding_confidence` on the source rows.
- Force `is_published = false`, `is_indexable = false`, `published_at = null`, `canonical_url = null` on every insert, alongside the existing `needs_review` / `unverified` / `ai_derived`.
- Route every error string through `safeErrorMessage`.

## 2. Register and deploy

Append to `supabase/config.toml`:

```toml
[functions.knowledge-question-generate]
verify_jwt = false

[functions.knowledge-article-generate]
verify_jwt = false
```

Both verify admin in code via `requireAdmin`. Deploy both, then probe remotely: unauthenticated `OPTIONS` -> 200 + CORS, no token -> 401, non-admin token -> 403. A 404 means the deploy did not land and is reported as blocked, not done.

## 3. Frontend

- `src/hooks/use-knowledge-generation.ts`: add the new columns to the select field lists (grounding_score, generation_confidence, source ids, is_published/is_indexable), plus `pollRun(runId)`, `retryRun(runId)` and `regenerateArticle(articleId)`.
- New `src/pages/AdminKnowledgeGeneration.tsx`: Generate Questions (exam / chapter / concept / difficulty / type / count) and Generate Article (exam / chapter / concept / target length) sections, live run status with counters (requested / generated / accepted / rejected / duplicates) and a Retry action for partial/failed runs. Reuses the existing panel components rather than duplicating them.
- Route `knowledge-generation` in `src/App.tsx` next to `knowledge-review`, and a sidebar entry after "Knowledge Review".
- `AdminKnowledgeReview.tsx`: an Origin filter (Source / Generated / All) over the question lists, and generated-item cards showing quality, grounding, confidence, duplicate warning and source document/page/excerpt, with Approve / Reject / Edit / Mark Duplicate going through the existing QA state machine. Article review gains Regenerate, which creates a new candidate and never overwrites an approved record.
- No protected field (status, verification, origin, is_published, is_indexable) is settable from the UI.

The generation tabs stay in the review page for now so nothing breaks; the new page is the primary entry point.

## 4. Testing before reporting done

Real runs, not just build/deploy: question generation against the Rotational Motion (theory-only) corpus, notation preservation (ω, τ, v = rω), a repeat run for duplicate control, a cross-table duplicate against `knowledge_questions` / `pyq_questions`, a forced malformed model response, a student-owned document (expect 403, zero rows), article generation, and a retry of a partial run proving processed sources are skipped. Final safety query: every generated row is `needs_review` / `unverified` / not indexable / not published.

Regression: `pyq_questions` = 4, `exam_questions` = 100, student upload, PYQ tab, AI Tutor, ExamBriefs, existing knowledge pages, the Prompt 07 publication gate, sitemaps and public routes unchanged. Then typecheck and production build.

## Guardrails

No schema changes (migration already applied), no RLS loosening, nothing published, indexed, added to a sitemap or exposed on a public route.
