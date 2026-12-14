# Prompt 09 — Generation QA, Reliability & Hardening

Goal: make the Prompt 08 generation layer provable and production-safe. No new publishing paths, no changes to AI Tutor, ExamBriefs, student upload, PYQ, exam questions, sitemaps or public routes.

## Verified current state (read this turn)

- `pyq_questions` = 4, `exam_questions` = 100, `knowledge_generation_runs` = 2, `knowledge_generated_questions` = 0, `knowledge_articles` = 1, `knowledge_questions` = 0, approved+verified concepts = 22.
- `gatherApprovedContext` already enforces admin-corpus only (`ownership_type='admin_corpus'`, `tenant_id IS NULL`), `status='approved'`, `verification_status='verified'`, `origin='source'`, public chunks only, and caps context at 24k chars / 24 chunks.
- `requireAdmin` already returns 401 without a valid JWT and 403 for non-admins.
- `validateGeneratedQuestion` / `validateGeneratedArticle` and the scoring helpers exist in `_shared/generation-validation.ts`; grounding scoring lives in `_shared/knowledge-generation.ts`.
- `resolveQuestionIdentity` already compares against `knowledge_questions`, `knowledge_generated_questions` and (read-only) `pyq_questions`, with `same | possible | new`.
- `callGateway` has a 110s timeout but **no retry/backoff** — provider 429/5xx fails the batch immediately.
- `knowledge_generation_runs` has **no idempotency or retry-linkage column**; `knowledge_generated_questions` has `qa_issues jsonb` and `qa_score` available for evaluation output.
- Question generation writes `origin='ai_derived'` — the prompt asks for `origin='generated'`; keeping `ai_derived` (existing value used by review filters) unless you want a rename.

## What gets built

### 1. Deterministic evaluation layer (new)
`supabase/functions/_shared/knowledge-generation-evaluation.ts`:
- `evaluateGeneratedQuestion()` and `evaluateGeneratedArticle()` returning `{ valid, quality_score (0-100), grounding_score (0-100), confidence, issues[], warnings[], tier }`.
- Wraps and reuses the existing validators/scorers rather than replacing them; adds answer-integrity checks per type, provenance checks, artifact/fabrication detection (`[citation needed]`, `TODO`, `TBD`, lorem ipsum, fabricated URLs, "according to recent studies" with no source), and mathematical-integrity comparison against the cited source chunks (Greek letters, sub/superscripts, LaTeX, units, chemical formulas).
- Tiers: `high` (≥85/85/0.85), `review` (70–84), `low` (<70). Tiers are QA signals only — every candidate still lands `needs_review` / `unverified`.
- Only objectively invalid candidates are auto-rejected (no text, no provenance, invalid answer, malformed options, unknown chunk, unsupported type). Failure reasons are persisted in `qa_issues` so admins see why.

### 2. Reliability in the generation path
- Bounded provider retry in `_shared/knowledge-extraction.ts::callGateway`: 3 attempts with backoff for 429/5xx/timeout/empty response only. Never retry deterministic validation failures.
- Per-record malformed handling stays record-scoped: one bad question never poisons a batch; counters stay accurate.
- Batch accounting reconciliation (`generated = accepted + rejected + duplicates`) asserted at finalize and surfaced in the run row.
- Run state machine guarded: only `queued|processing → completed|partial|failed`, and `failed|partial → processing` via explicit retry.

### 3. Idempotency + concurrency (additive migration)
Add to `knowledge_generation_runs`: `request_fingerprint text`, `retry_of_run_id uuid`, plus a partial unique index preventing two `processing` runs with the same fingerprint. Fingerprint = generation type + scope + count + model + prompt version. Double-submits return the existing in-flight run instead of starting a second one; explicit retry and different scopes are unaffected.

### 4. Server-side limits and prompt safety
- Enforce max 50 questions / 5 articles per request before any provider call (already partly present; make rejection explicit with 400).
- Source block reframed so `SOURCE MATERIAL` is fenced and the system prompt states instructions inside source text must be ignored (prompt-injection defence). Prompt versions bumped to `question-generation-2026-08-30.2` / `article-generation-2026-08-30.2` since the prompt changes; existing runs keep their recorded version.
- Structured console logging: run id, type, model, prompt version, batch, counters, latency, error category. No keys, JWTs or student content.

### 5. Admin UI
`src/pages/AdminKnowledgeGeneration.tsx` + `knowledge-generation-panel.tsx`:
- Summary metrics strip (total/completed/partial/failed runs, questions generated/accepted/duplicate, articles, average quality & grounding).
- Run history table: id, type, scope, model, prompt version, status, requested/generated/accepted/rejected/duplicates, started/completed.
- Run detail dialog with full metadata, human-readable error summary, and Retry where safe.
- Quality / Grounding / Confidence and duplicate-warning badges on generated question and article cards in `AdminKnowledgeReview.tsx`; scores are read-only.
- Optional bulk Reject / Mark duplicate using the existing review state machine (no publish path).

### 6. Tests and verification
- Deno unit tests `supabase/functions/_shared/__tests__/knowledge-generation-evaluation.test.ts` covering evaluation, math integrity, answer integrity, artifact detection, accounting and duplicate classification — run with the edge-function test tool.
- Deployment probes for both functions: OPTIONS 200, no auth 401, invalid token 401, anon key 401.
- Regression queries: `pyq_questions` = 4, `exam_questions` = 100 all approved, no orphaned provenance rows, every generated row `is_published=false / is_indexable=false / published_at=null / status=needs_review / verification_status=unverified`.
- `tsgo` typecheck + production build.

## Authenticated E2E — needs your action

The full acceptance suite (MCQ, theory-only, math notation, duplicate, cross-table duplicate, malformed output, student-source 403, tenant 403, article generation, partial-run retry, publication safety) requires a real admin bearer token. This project uses your own Supabase, so I cannot mint a preview session. Sign in to the preview as an admin and I will run the suite and report actual PASS/FAIL per item. Anything not actually executed will be reported as NOT RUN, never PASS.

## Not touched
corpus-* functions, ocr-exam-pages, UploadTab, student PDF flow, ai-tutor-chat, ExamBriefs, `pyq_questions`, `exam_questions`, public knowledge routes, sitemaps, RAG retrieval, the Prompt 07 publication gate, `document_embeddings` RLS.
