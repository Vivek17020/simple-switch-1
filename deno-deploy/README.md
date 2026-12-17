# Deno Deploy hosting for the knowledge generation functions

The Supabase edge function limit for this project is reached, so
`knowledge-question-generate` and `knowledge-article-generate` run on Deno
Deploy instead. The handler code is untouched: these entrypoints just import
`supabase/functions/<name>/index.ts`.

## Environment variables (set in the Deno Deploy project settings)

| Name | Value |
| --- | --- |
| `SUPABASE_URL` | `https://tadcyglvsjycpgsjkywj.supabase.co` |
| `SUPABASE_ANON_KEY` | the project's publishable/anon key |
| `SUPABASE_SERVICE_ROLE_KEY` | the project's service role key (server only) |
| `LOVABLE_API_KEY` | the Lovable AI Gateway key |

## Deploy

```bash
deno run -A jsr:@deno/deployctl deploy \
  --project=<deno-deploy-project> \
  --entrypoint=deno-deploy/knowledge-question-generate.ts \
  --include=deno-deploy,supabase/functions \
  --prod
```

Repeat with `knowledge-article-generate.ts` and its own Deno Deploy project.

## Frontend wiring

`VITE_KNOWLEDGE_QUESTION_FN_URL` and `VITE_KNOWLEDGE_ARTICLE_FN_URL` in `.env`
point the app at the deployed URLs. When unset, the app falls back to
`supabase.functions.invoke`.

## AI Tutor

`ai-tutor-chat` cannot register on Supabase for this project (the endpoint
returns a registry-level 404 with no boot logs), so it is hosted on Deno Deploy
too:

```bash
deno run -A jsr:@deno/deployctl deploy \
  --project=<deno-deploy-project> \
  --entrypoint=deno-deploy/ai-tutor-chat.ts \
  --include=deno-deploy,supabase/functions \
  --prod
```

Then set `VITE_AI_TUTOR_FN_URL` in `.env` to the deployed URL. The Tutor tab
uses that URL when present and falls back to `supabase.functions.invoke`.
