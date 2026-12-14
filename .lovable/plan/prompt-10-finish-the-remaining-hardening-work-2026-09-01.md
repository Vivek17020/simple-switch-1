# Prompt 10 — finish the remaining hardening work

## What is already in place (verified this turn)

- **Audits A1–A5, live checks B, hardening C (limits + injection posture)** — the limits table, prompt-safety module (`sanitizeSourceText`, `SOURCE_DATA_NOTICE`, fenced chunk wrapper) and identity/injection tests exist: `_shared/prompt-safety.ts`, `_shared/knowledge-identity.test.ts` (8 tests), `_shared/knowledge-generation-evaluation.test.ts` (7 tests).
- **D. Operational visibility** — `src/hooks/use-knowledge-ops.ts` + `src/components/admin/knowledge/KnowledgeOpsPanel.tsx` are live (stage counts, run counters, published counts, integrity invariants, stale runs).
- **F. Documentation** — `docs/knowledge-platform.md` (173 lines) covers architecture, state machines, env var names, limits table, retry behaviour, publication rules, sitemap behaviour and all four runbooks.

## What is missing

1. **E. Automation worker** — no `knowledge-automation` function exists anywhere in the repo.
2. **C. Idempotency and failure-injection test suites** — only identity/injection and evaluation tests exist. No tests for fingerprint reuse, `retry_of_run_id` immutability, extraction no-op/force, or the failure-injection matrix.
3. **G. Final report** — cannot be produced until the above run.

## Work to do

### 1. `knowledge-automation` worker

New function `supabase/functions/knowledge-automation/index.ts`, service-role only, wrapped in the existing `acquire_exam_job_lease` / `release_exam_job_lease` pattern with job key `knowledge-automation` so concurrent invocations are safe.

Each pass, bounded by explicit caps (documents per pass, retries per pass):

- documents at `awaiting_embedding` or with `embedded_chunks_count < chunks_count` → invoke `corpus-embed`
- documents at `completed` embedding with no successful extraction run → invoke `corpus-extract`
- documents with extracted, approved-eligible content and no generation run → queue `knowledge-question-generate` via the existing fingerprint path
- failed embedding/extraction runs younger than a retry window → one bounded retry

Hard constraints written into the code and asserted by a test: the worker never writes `is_published`, `is_indexable`, `status='approved'`, `verification_status`, or `published_at`. Everything it produces lands at `needs_review`.

Every pass writes a summary row to `exam_agent_runs` (existing table) so the ops panel and logs show what it did.

Scheduling: pg_cron every 30 minutes hitting the deployed function. If the Supabase function slot limit rejects the deploy, it ships as a Deno Deploy app alongside the two generators (`deno-deploy/knowledge-automation.ts` + `build.sh` entry) and the report says so explicitly.

### 2. Test suites

- `_shared/knowledge-idempotency.test.ts` — fingerprint computation stability, retry linkage shape, extraction no-op vs `force`, source-occurrence non-multiplication, using the real helpers with in-memory fakes (no network, no DB).
- `_shared/knowledge-failure.test.ts` — failure-injection matrix over the real handlers' pure paths: malformed model response, model timeout, embedding provider unavailable, partial batch failure, duplicate question, unverified publish attempt, corrupt/empty PDF text. Each asserts a recoverable state and that no prior successful work is mutated.
- `_shared/knowledge-automation.test.ts` — the worker's planner is pure and testable: given a document/run snapshot it returns the intended actions; assert it never emits an approve/publish action and respects the per-pass caps.

### 3. Verification and report

Run `deno check` on the knowledge functions, the full Deno test suite, typecheck and production build, the sitemap and public-route HTTP checks, and the regression queries (`pyq_questions` = 4, `exam_questions` = 100 approved). Then the area-by-area PASS/FAIL/BLOCKED report.

## Known blockers (will be reported, not simulated)

- Anything needing an authenticated admin or non-admin session — section 21 lifecycle, non-admin 403 probes, review-UI approve/reject, bulk publication accounting, authenticated student regressions — stays **BLOCKED**: this project uses an external Supabase, so no session can be minted here.
- With 0 canonical questions and 0 source occurrences in the database, dedup/identity behaviour is proven only by deterministic unit tests over the real matcher.
- Final verdict line is READY or NOT READY based only on checks that actually executed.

## Technical notes

- Worker uses `serviceClient()` from `_shared/corpus-auth.ts` and reuses `generation-request.ts` validation so limits stay in one place.
- No schema change is required: `exam_job_state` and `exam_agent_runs` already exist and carry the lease and run-log shape needed.
