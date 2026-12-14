# Why ExamBriefs is not running autonomously

## What I checked just now

- Live probe of the three automation endpoints on project `tadcyglvsjycpgsjkywj`:
  - `exam-source-watcher` → **404**
  - `exam-curator-agent` → **404**
  - `exam-review-action` → **404**
  (Same `NOT_FOUND` body a non-existent slug returns — the functions are not registered on the remote project.)
- Cron is fine: jobs 30 and 31 exist, are `active`, and every run since 20 Aug shows `status = succeeded` (cron only reports that the HTTP call was *dispatched*, not that it worked).
- Result of that: every table the pipeline should fill is still empty — `exam_review_queue` 0, `exam_agent_runs` 0, `exam_facts` 0, `exam_resources` 0, `exam_important_dates` 0, and `exam_sources.last_checked_at` is NULL for every source (never once fetched).

## Diagnosis

Nothing is wrong with the ExamBriefs logic, the sources, the RLS, the approval gates or the cron wiring. The automation is silently dead for one reason: **the three edge functions were never deployed to the remote Supabase project**, so the scheduled POSTs hit a 404 and cron happily records "succeeded". This is the same stuck deploy state diagnosed on 22 Aug; a dependency-free probe function also 404'd, so it is a platform/deploy-layer failure, not code.

Because the watcher never runs, the whole chain stalls at step one: no source fetch → no candidate rows → nothing for the curator to triage → nothing in the admin review queue → no published facts.

## Proposed plan

1. **Re-attempt deployment** of `exam-source-watcher`, `exam-curator-agent`, `exam-review-action` (source unchanged), reading the deploy output verbatim.
2. **Probe immediately**: any non-404 means the deploy layer recovered (`exam-review-action` returning 401 is a healthy sign — its own admin guard).
3. **If live**: trigger one manual watcher run with `limit: 2` against the real SSC sources, then confirm `exam_sources.last_checked_at` is set and check `exam_agent_runs` / `exam_review_queue` for rows. Then run the curator once and inspect its verdicts.
4. **Make failures visible in future** — add a cron-side health check so a 404 or error response is recorded instead of vanishing: log `net._http_response` status into `exam_agent_runs`, and surface "last successful watcher run" in the admin Curator tab so a dead pipeline is obvious.
5. **If still 404 after one deploy attempt**: stop retrying and escalate to Lovable/Supabase support with the project ref and slug list — no in-repo change can fix it.

## Technical notes

- No ExamBriefs business logic, RLS policy, approval gate, cycle guard, autonomy rule or prompt is modified in steps 1–3.
- Step 4 is additive only (a status write plus a read-only admin display).
- Maximum one deploy attempt, no retry loop.
