# Prompt 10 — finish the last hardening items

## Already in place (verified this turn)

- Audits A1–A5 and the limits/prompt-injection posture: `_shared/prompt-safety.ts`, `_shared/generation-request.ts`, plus `knowledge-identity.test.ts` and `knowledge-generation-evaluation.test.ts`.
- Operational visibility (D): `src/hooks/use-knowledge-ops.ts` + `src/components/admin/knowledge/KnowledgeOpsPanel.tsx`.
- Documentation (F): `docs/knowledge-platform.md` (173 lines).
- Automation worker (E): `supabase/functions/knowledge-automation/index.ts` with the pure planner in `_shared/knowledge-automation.ts` and `_shared/knowledge-automation.test.ts`, lease-guarded by `exam_job_state`.

## What is still missing

1. The worker is written but **not deployed and not scheduled** — `supabase/config.toml` still only holds `project_id`, and there is no pg_cron job invoking it.
2. Two test suites from section C do not exist: idempotency and failure injection.
3. Documentation does not yet describe the automation worker or its schedule.
4. The section G verification pass and the final PASS/FAIL/BLOCKED report have not been produced.

## Work to do

### 1. Deploy and schedule the automation worker

- Register `knowledge-automation` in `supabase/config.toml` with `verify_jwt = false` (authorisation is enforced in code via the service-role/cron-secret check) and deploy it.
- Probe the deployed function: `OPTIONS` returns 200 with CORS, no token returns 401, anon key returns 401.
- Schedule with pg_cron every 30 minutes against the deployed function URL, using the existing cron secret pattern. If the Supabase function slot limit rejects the deploy, ship it as a Deno Deploy app (`deno-deploy/knowledge-automation.ts` + `build.sh` entry) and say so explicitly in the report.

### 2. Missing test suites

- `_shared/knowledge-idempotency.test.ts` — fingerprint stability, in-flight run reuse instead of a second run, retry linkage via `retry_of_run_id` leaving the original run immutable, extraction no-op vs `force=true`, and non-multiplying source occurrences. Pure helpers with in-memory fakes; no network, no DB.
- `_shared/knowledge-failure.test.ts` — the failure-injection matrix over the real pure paths: malformed model response, model timeout, embedding provider unavailable, partial batch failure, duplicate question, unverified publish attempt, corrupt/empty PDF text. Each asserts a recoverable state and that prior successful work is untouched.

### 3. Documentation update

Add an automation section to `docs/knowledge-platform.md`: what the worker may and may not do, its caps, the lease key, the cron schedule, where its run summaries land, and how to disable it.

### 4. Verification and report

`deno check` on the knowledge functions, the full Deno test suite, typecheck, production build, sitemap and public-route HTTP checks, deployed-function probes, and the regression queries (`pyq_questions` = 4, `exam_questions` = 100 approved). Then the area-by-area report with PASS only where a check actually ran, ending in READY or NOT READY.

## Known blockers (reported, not simulated)

- Anything needing an authenticated admin or non-admin session — the full upload → publish → unpublish lifecycle, non-admin 403 probes, review-UI approve/reject, bulk publication accounting, authenticated student regressions — stays **BLOCKED**: this project uses an external Supabase, so no session can be minted here.
- With 0 canonical questions and 0 source occurrences, dedup/identity behaviour is proven only by deterministic unit tests over the real matcher.

## Guardrails

No schema changes, no RLS loosening, no publishing or indexing of generated content, no changes to student-facing flows.
