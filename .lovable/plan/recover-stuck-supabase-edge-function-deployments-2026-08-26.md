# Recover stuck Supabase Edge Function deployments

## Confirmed diagnosis

`ai-tutor-chat` is not failing inside its handler. The live endpoint returns Supabase's registry-level `404 NOT_FOUND`, while both dedicated function logs and Edge Runtime analytics contain no invocation or boot record. Its source and `verify_jwt = false` configuration exist locally, so the request never reaches that code.

This matches the deployment-state failure previously confirmed for five unrelated new functions on the same project. The affected slugs are:

- `ai-tutor-chat`
- `exam-source-watcher`
- `exam-curator-agent`
- `exam-review-action`
- `ocr-exam-pages`
- `semrush-insights`

## Recovery steps

1. Make one controlled redeploy of `ai-tutor-chat` without changing application code.
2. Immediately probe its deployed endpoint and inspect boot/invocation logs.
3. Treat any non-404 response—including an expected 401 authentication response—as proof that remote registration recovered.
4. If it still returns 404 with no logs, stop redeploying and escalate to Lovable/Supabase support with project ref `tadcyglvsjycpgsjkywj`, all six affected slugs, and the request to inspect/clear the project's stuck Edge Function deployment queue or registry state.
5. After support clears the state, redeploy once and verify an authenticated Tutor request reaches the handler and returns a real application response.

## Scope

No Tutor logic, frontend behavior, database schema, RLS policy, or secrets will be changed unless the function becomes registered and produces a concrete runtime error that points to one of those areas.
