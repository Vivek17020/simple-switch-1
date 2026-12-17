# ExamBriefs Phase 1 — End-to-End Test Run

This is a test/verification plan only. No production logic, security rule, RLS policy, approval gate, cycle guard, autonomy setting, or allowlist will be changed. Any fix found is reported, not applied.

## What I already inspected (read-only)

- `exam-source-watcher` (239 lines): paused-guard, `acquire_exam_job_lease` single-flight, due-filter on `check_interval_minutes`, SHA-256 body hash vs `last_hash`, deterministic extraction (no AI), dedupe against pending queue + stored resources/dates, circuit breaker at 5 all-failed runs.
- `exam-curator-agent` (244 lines): reads `curator-2026-08-19.1` prompts, Gemini 2.5 Flash triage, hard code-side allowlist (`exam_resources`/`exam_hub_sections`, non-delete, risk=low, official `gov.in`/`nic.in` host), autonomy mode + confidence threshold, escalate-on-write-failure, logs verdict/confidence/reason to `exam_agent_runs`.
- `exam-review-action` (102 lines): bearer token -> `auth.getUser` -> `profiles.role = 'admin'`, apply/reject, provenance write via `applyApprovedItem`, run log.
- `_shared/exam-approval.ts`: previous-cycle write refusal, provenance stamping, `exam_content_status` upsert.
- Admin UI: `src/components/admin/exambriefs/CuratorTab.tsx`.
- Current data: 5 `exam_sources`, 5 `exam_automation_settings`, 2 `exam_job_state` rows; `exam_review_queue`, `exam_agent_runs`, `exam_facts`, `exam_resources`, `exam_important_dates`, `exam_content_status` are all empty (0 rows) — so this is a first live run.

## Pre-test observation to confirm during the run

`supabase/config.toml` sets `verify_jwt = false` for all three functions, and `exam-source-watcher` / `exam-curator-agent` contain no in-code caller authentication. Test 1 and Test 11 will confirm whether an unauthenticated caller can trigger them; if so it is reported as a finding (severity assessed then), not silently fixed.

## Test execution approach

Target exam: SSC CGL (single exam, real `exam_sources` rows).

- Tests 1, 2, 3, 12 (watcher): invoke `exam-source-watcher` with `limit: 1-2` against the already-registered official SSC source, at most 3 total fetches spaced apart. No official site is hammered and no official source is modified.
- Test 3/4 (candidates + dedupe): if the first run yields no queue rows (hash unchanged / no matching notices), I insert clearly-labelled TEST DATA rows directly into `exam_review_queue` with `source_snippet` prefixed `[TEST FIXTURE]`, then submit the identical candidate a second time to confirm the dedupe path. All test rows are deleted at the end and never approved into a live-content table except the one deliberate Test 7 candidate.
- Test 5/6 (triage): seed six labelled fixtures — eligibility, fee, vacancy, syllabus/pattern, old-cycle, non-official URL — plus one allowlisted official-domain link, run `exam-curator-agent` once, then read `exam_review_queue.status/review_note` and `exam_agent_runs` (verdict, confidence, prompt_version, action). Autonomy stays at its configured value; I will read the SSC CGL `automation_mode` first and report it rather than change it.
- Test 7 (approval): approve one safe TEST FIXTURE resource candidate via `exam-review-action` with a real admin JWT, then verify the written row's provenance columns, `exam_content_status`, `exam_agent_runs`, and whether any sitemap/search-notification trigger fired only after approval. The approved test row is deleted afterwards.
- Test 8 (rejection): reject a second fixture, confirm no content table changed and the reason is logged.
- Test 9 (Admin UI): drive `/admin/exambriefs` Curator tab in a headless browser as an admin and exercise pause banner, resume, "Check official sources now", "Run triage", autonomy dial, diff, snippet, approve, edit-and-approve, reject, reviewer note, recent activity. Destructive UI buttons are used only on TEST FIXTURE rows.
- Test 10 (circuit breaker): no failure injection against a real site. I insert a labelled test `exam_sources` row pointing at an unroutable test URL, run the watcher 5 times against only that source, and confirm failure count, pause, skip-when-paused, and resume; the test source is deleted afterwards. If that is not cleanly isolatable, the code path is inspected and reported NOT LIVE-TESTED.
- Test 11 (security): direct anon-key calls to `exam-review-action` (no token, non-admin token), anon reads/writes against `exam_review_queue` and `exam_automation_settings`, plus a scan of frontend bundles for service-role key exposure.
- Test 12 (idempotency): re-run watcher and triage and re-approve the same item, checking for duplicate facts/dates/resources/queue rows and repeated notifications.

## Cleanup

Every TEST FIXTURE queue row, test source row, and any content row written during Test 7 is deleted at the end; job state and autonomy settings are restored to their pre-test values. A before/after row count of each table is included in the report.

## Deliverable

A table of `Test | Result | Evidence | Issue | Severity` using only PASS / FAIL / NOT TESTED / BLOCKED, followed by overall status, counts, critical blockers, security issues, data-integrity issues, and the recommended next action. No production-readiness claim unless the critical path is actually verified.
