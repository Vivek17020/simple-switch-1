# Finish Prompt 09 — wire the evaluation layer in and harden generation

Verified state: `_shared/knowledge-generation-evaluation.ts` exists (tier resolution, per-type answer integrity, math-notation integrity, fabrication detection, article duplicate classification, counter reconciliation) but is imported nowhere — both generate functions still use `validateGeneratedQuestion` / `scoreGeneratedQuestion` only. `knowledge_generated_questions` and `knowledge_articles` already have `qa_issues` and `qa_score`; neither has a tier column. `knowledge_generation_runs` has `request_fingerprint` and `retry_of_run_id`. `supabase/config.toml` holds only `project_id`, so neither generate function is registered. `AdminKnowledgeGeneration.tsx` shows a runs list and an in-progress card, but no run-detail dialog, no quality/grounding/confidence badges and no bulk QA actions.

## 1. Small additive migration

Add `quality_tier text` (nullable, no default) to `knowledge_generated_questions` and `knowledge_articles`, plus an index on (`status`, `quality_tier`) for the review queue. No policy changes, no existing column altered.

## 2. Wire the evaluation module into both functions

`knowledge-question-generate`:

- Replace the standalone validate/score pair with `evaluateGeneratedQuestion`, passing cited chunk texts, chunk ids and concept names.
- Persist `qa_score`, `qa_issues` (issues + warnings, structured), `quality_tier`, and keep `grounding_score` / `generation_confidence` from the evaluation result.
- Reject a candidate when `valid` is false, counting it as rejected with its reason recorded on the run.
- Reconcile counters with `reconcileCounters` before `finalizeRun`, so requested/generated/accepted/duplicate/rejected always add up.
- Emit `logGenerationEvent` at run start, per batch and at finalize (ids and counts only, no prompts, no secrets).

`knowledge-article-generate`: the same treatment with `evaluateGeneratedArticle`, plus `classifyArticleDuplicate` against existing `knowledge_articles` rows in scope — an exact duplicate is stored as `status = 'duplicate'`, a possible duplicate keeps `needs_review` with a duplicate warning. An approved article is never overwritten.

## 3. Request caps as explicit 400s

Reject out-of-range or malformed input with a 400 and a clear message instead of silently clamping: `count` above the per-request maximum, unknown `question_type` / `difficulty` / `length`, non-uuid scope ids, and a scope with no exam/chapter/concept selector at all.

## 4. Prompt-injection hardening

Wrap every source chunk in delimited, labelled blocks with an explicit instruction that source text is data only, strip control characters and instruction-shaped lines ("ignore previous", "system:", fenced role markers) from chunk text before it reaches the prompt, and keep the requirement that cited chunk ids must exist in the server-derived context.

## 5. Admin UI

- Run history table on the generation page: type, scope, status, counters, model, prompt version, duration, retry-of link.
- Run detail dialog: per-run items with quality / grounding / confidence badges, tier, QA issues and warnings, source document + page + excerpt.
- Dashboard metrics extended with tier distribution and average grounding.
- Bulk QA actions (approve / reject / mark duplicate) over selected review-queue items, going through the existing QA state machine. No protected field (status, verification, origin, is_published, is_indexable, tier, scores) becomes directly settable from the UI.

## 6. Register, deploy, verify

- Add `[functions.knowledge-question-generate]` and `[functions.knowledge-article-generate]` with `verify_jwt = false` to `supabase/config.toml` (both verify admin in code), deploy both, then probe remotely: `OPTIONS` -> 200 with CORS, no token -> 401, non-admin token -> 403. A 404 means the deploy did not land and is reported as blocked, not done.
- Deno unit tests for the evaluation module: answer integrity per question type, math-notation loss, fabrication detection, tier boundaries, article duplicate classification, counter reconciliation.
- Typecheck, production build, and regression queries (`pyq_questions` = 4, `exam_questions` = 100, publication gate intact, no row published or indexable).

The authenticated end-to-end acceptance suite stays blocked until an admin session exists for this Supabase project; I will report it as blocked rather than claim it passed.

## Guardrails

No RLS loosening, no change to publication or indexing behaviour, no sitemap or public route touched, PYQ and exam question tables read-only.
