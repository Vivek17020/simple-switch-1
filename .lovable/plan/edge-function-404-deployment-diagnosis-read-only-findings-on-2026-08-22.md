# Edge Function 404 — Deployment Diagnosis (read-only findings + one controlled retry)

## A. Root cause (evidence-backed)

The three ExamBriefs functions were **never registered on the remote Supabase project**. This is a deployment/platform-layer failure, not an ExamBriefs code failure: the same symptom affects other recently added functions that share no code with ExamBriefs, while every older function on the project is live and responding.

## B. Evidence

Probed all 79 function slugs in `supabase/functions/` against `https://tadcyglvsjycpgsjkywj.supabase.co/functions/v1/<name>` (project ref confirmed: **tadcyglvsjycpgsjkywj**, `sb-project-ref` header echoes it back).

- 74 functions answer with real status codes (200 / 400 / 401 / 500) — the deploy pipeline works in general for this project.
- Exactly 5 return 404: `exam-source-watcher`, `exam-curator-agent`, `exam-review-action`, `ocr-exam-pages`, `semrush-insights`.
- The 404 body is byte-identical to a slug that does not exist at all (`nonexistent-xyz`): `{"code":"NOT_FOUND","message":"Requested function was not found"}`, served by `x-served-by: supabase-edge-runtime`. A deployed-but-crashing function returns 500 with boot logs; these produce neither.
- `edge_function_logs` for `exam-source-watcher` returns "No logs found" — no boot event has ever occurred.
- Previous turn: a brand-new empty probe function (`tmp-deploy-probe`, no imports, no shared modules) also 404'd, and the directory is no longer present in the working tree.

Ruled out by evidence:

| Suspicion | Verdict | Why |
|---|---|---|
| `../_shared/*` imports break activation | Ruled out | 20+ live functions import `../_shared/cors.ts`, e.g. `publish-scheduled-articles` (200, has recent boot logs) |
| Bad npm specifier (`npm:@supabase/supabase-js@2/cors`) | Ruled out as the cause | `parse-exam-paper` uses the identical import and is deployed (400) |
| `verify_jwt = false` misconfiguration | Not reachable | `config.toml` declares all three correctly; settings can't reach a runtime that has no deployment |
| Entrypoint naming | Ruled out | All three use `supabase/functions/<name>/index.ts`, same as live functions |
| Function-count/plan limit | Unlikely | ~74 deployed, below the per-project cap |
| ExamBriefs-specific code | Ruled out | The dependency-free probe and two unrelated functions fail identically |

## C. Application code or platform?

**Platform / deployment infrastructure.** The deploy step reports success ("uploaded, still running previous settings") but no new function record is created remotely — a stale or stuck deploy state for this project. Nothing in the ExamBriefs source explains it.

## D. Exact recommended fix

1. One controlled deployment attempt (no loop) of the three ExamBriefs functions through the platform deploy tool, reading the returned deploy output verbatim rather than assuming success.
2. Immediately re-probe the three endpoints. Any non-404 status means the deployment layer recovered.
3. If still 404, stop. The fix is not in this repo — escalate.

## E. Can Lovable safely perform it?

Yes for step 1–2: redeploying unchanged source is non-destructive, touches no RLS, approval gates, cycle guards, autonomy rules or prompts, and no production logic is edited. If the retry fails, no further redeploys are attempted.

## F. What must be escalated

Escalate to Lovable / Supabase support with: project ref `tadcyglvsjycpgsjkywj`, the five slugs that 404 (`exam-source-watcher`, `exam-curator-agent`, `exam-review-action`, `ocr-exam-pages`, `semrush-insights`), the fact that a dependency-free probe function also 404'd, a sample `sb-request-id` (`01a027fa-2063-7f72-b2fd-9b6ae74241d7`), and the ask: inspect the functions deploy queue / build logs for this project and clear the stuck deployment state so newly created functions get registered.

## G. Verification test to run afterward

```bash
for f in exam-source-watcher exam-curator-agent exam-review-action; do
  printf "%-22s " $f
  curl -s -o /dev/null -w "%{http_code}\n" -X POST \
    "https://tadcyglvsjycpgsjkywj.supabase.co/functions/v1/$f" \
    -H "apikey: <anon key>" -d '{}'
done
```

Pass condition: no `404`. `exam-source-watcher` should return 200 with a JSON summary or `{"skipped":...}`; `exam-review-action` should return **401** (its own auth guard) — which is itself proof the runtime is live. Then confirm boot logs exist via edge function logs, and only after that resume Phase 1 tests 1–12. The pipeline is not declared fixed until a real response replaces the 404.

## Scope guard

No ExamBriefs logic, RLS, security policy, approval gate, cycle guard, autonomy rule, prompt, or business logic is modified. No execution is moved to the frontend. Maximum one deployment attempt.
