# Finish Prompt 09 + move the two generation functions to Deno Deploy

Remaining work from Prompt 09, plus hosting the two knowledge generation functions on Deno Deploy because the Supabase edge function limit is reached.

## 1. Dashboard metrics

`KnowledgeQADashboard` still shows only the old metric strip. The QA data layer already computes tier distribution and average grounding, so add:

- Tier distribution tiles: high / review / low counts.
- Average grounding tile, next to average model quality.
- Same read-only presentation as the existing tiles; no new queries, no state changes.

## 2. Deploy `knowledge-question-generate` and `knowledge-article-generate` to Deno Deploy

Both functions are plain `Deno.serve` handlers importing from `supabase/functions/_shared/`, so they port with no logic changes.

- Create `deno-deploy/` at the project root with one entry file per function that imports the existing handler code (shared modules copied or imported by relative path so each deployment is self-contained).
- Replace Supabase-injected env with explicit env vars set in Deno Deploy: `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_ANON_KEY`, `LOVABLE_API_KEY`. Reading them stays `Deno.env.get`, so the handler code is unchanged.
- Deploy with `deployctl` from the sandbox using a `DENO_DEPLOY_TOKEN` you provide (stored as a secret, never printed). One project per function.
- Auth behaviour is unchanged: the functions keep validating the caller's Supabase JWT and admin role in code (401 without a token, 403 for non-admins). CORS headers stay as they are.
- Frontend: the two call sites currently use `supabase.functions.invoke`. They switch to `fetch` against the Deno Deploy URLs, passing the same `Authorization: Bearer <session token>` header. URLs come from `VITE_KNOWLEDGE_QUESTION_FN_URL` / `VITE_KNOWLEDGE_ARTICLE_FN_URL` with the Supabase invoke path kept as fallback if the vars are unset.
- Remove the two `[functions.*]` entries from `supabase/config.toml` once the Deno Deploy endpoints answer, so Supabase stops trying to register them.

## 3. Remote probes

Against each Deno Deploy URL:

- `OPTIONS` -> 200 with CORS headers.
- No token -> 401.
- Non-admin token -> 403.

Anything else is reported as failing, not as done.

## 4. Regression queries and build

- `pyq_questions` = 4, `exam_questions` = 100.
- No generated row is published or indexable (`is_published=false`, `is_indexable=false`, `published_at=null`, `status=needs_review`, `verification_status=unverified`).
- Deno evaluation tests, `tsgo` typecheck, production build.

## Still blocked

The authenticated end-to-end acceptance suite needs a real admin session for your Supabase project; it will be reported as blocked, never as passed.

## Guardrails

No RLS changes, no publication or indexing behaviour changes, no sitemap or public route touched, PYQ and exam question tables read-only, prompts and evaluation logic unchanged.

## What I need from you

A Deno Deploy access token (dash.deno.com -> Account Settings -> Access Tokens). I'll request it through the secure secret form after you approve this plan.
