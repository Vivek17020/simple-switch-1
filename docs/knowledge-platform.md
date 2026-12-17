# Knowledge Platform — developer guide

Verified corpus → deterministic extraction → AI generation → deterministic QA →
admin review → explicit publication → SEO/indexing.

Nothing becomes public automatically. There is exactly one publication path and
it always passes through a human.

## Architecture

```text
admin upload (/admin/corpus)
  → admin-corpus storage bucket (private)
  → corpus-register     registers the document row
  → corpus-ingest       page-aware text + OCR fallback, deterministic chunking
  → corpus-embed        1536-dim embeddings (probe verifies dimensions)
  → corpus-extract      concepts + source questions + provenance (needs_review)
  → knowledge-question-generate / knowledge-article-generate  (candidates)
  → deterministic QA    grounding, quality, answer + math integrity, dedup
  → /admin/knowledge-review  human edit / approve / reject / mark duplicate
  → knowledge-publish   explicit publish, re-checks eligibility server-side
  → public /knowledge routes + knowledge sitemap
```

## State machines

Document (`user_pdf_documents.processing_stage`)

```text
registered → extracting → chunking → awaiting_embedding → embedding → completed
                     ↘ failed (error text kept; retry resumes)
```

Extraction run (`knowledge_extraction_runs.status`)

```text
queued → processing → completed
                  ↘ partial → processing (resume)
                  ↘ failed  → processing (retry)
```

Generation run (`knowledge_generation_runs.status`) — same transitions, plus a
partial unique index on `request_fingerprint` while `status IN ('queued','processing')`.

Candidate lifecycle

```text
needs_review → approved → published
            ↘ rejected
            ↘ duplicate (duplicate_of_id set)
```

## Functions

Supabase Edge Functions (deployed by Lovable from `supabase/functions/<name>`):

| Function | Purpose |
| --- | --- |
| `corpus-register` | Register an uploaded admin-corpus PDF |
| `corpus-ingest` | Normalize + chunk page text (idempotent upsert) |
| `corpus-embed` | Embed chunks; dimension probe before any write |
| `corpus-extract` | Extract concepts/questions with provenance |
| `knowledge-publish` | Publish / unpublish / preview eligibility |

Deno Deploy applications (source of truth stays in this repo):

| App | Source | URL |
| --- | --- | --- |
| `knowledge-question-generate` | `supabase/functions/knowledge-question-generate` via `deno-deploy/knowledge-question-generate.ts` | `https://knowledge-question-generate.ekdumlast7.deno.net` |
| `knowledge-article-generate` | `supabase/functions/knowledge-article-generate` via `deno-deploy/knowledge-article-generate.ts` | `https://knowledge-article-generate.ekdumlast7.deno.net` |

They moved off Supabase because the project reached its Edge Function limit.
Do not move them back for consistency alone. Redeploy with:

```bash
bash deno-deploy/build.sh
cd /tmp/ddb/question && deno deploy --prod --org <org> --app knowledge-question-generate
cd /tmp/ddb/article  && deno deploy --prod --org <org> --app knowledge-article-generate
```

The frontend calls whichever host is configured: `VITE_KNOWLEDGE_QUESTION_FN_URL`
and `VITE_KNOWLEDGE_ARTICLE_FN_URL`; unset, it falls back to `supabase.functions.invoke`.

## Environment variables (names only — never commit values)

Frontend: `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`,
`VITE_SUPABASE_PROJECT_ID`, `VITE_KNOWLEDGE_QUESTION_FN_URL`,
`VITE_KNOWLEDGE_ARTICLE_FN_URL`.

Server (Edge Functions and the Deno Deploy apps): `SUPABASE_URL`,
`SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `LOVABLE_API_KEY`.

Never log API keys, JWTs, service-role keys or raw `Authorization` headers.
Structured generation logs carry run id, type, model, prompt version, counters
and latency only.

## Request limits (deterministic, HTTP 400 on breach — never silently clamped)

| Limit | Value | Enforced in |
| --- | --- | --- |
| Questions per request | 50 | `question-generation.ts` / `generation-request.ts` |
| Question batch size | 5 per model call | `question-generation.ts` |
| Articles per request | 5 | `article-generation.ts` |
| Context chunks | 24 | `knowledge-context.ts` |
| Context characters | 24,000 | `knowledge-context.ts` |
| Chunk candidate pool | 600 rows | `knowledge-context.ts` |
| Concepts per context | 60 | `knowledge-context.ts` |
| Scope | required (`exam_category_id`, `chapter_id` or `concept_id`) | `generation-request.ts` |
| Concurrent identical runs | 1 (fingerprint index) | `knowledge-generation.ts` |
| OCR pages per request | 20 | `ocr-exam-pages` |

## Retry behaviour

- Provider 429/5xx/timeout: bounded retry with backoff inside `callGateway`.
  Deterministic validation failures are never retried.
- Extraction: rerunning a completed document is a no-op; a partial/failed run
  resumes from `processed_chunk_ids`. `force: true` is the only way to
  re-extract everything.
- Generation: an identical in-flight request returns the existing run. A
  deliberate retry creates a new run linked by `retry_of_run_id`; the original
  run row is never mutated.
- Embedding: retries are chunk-idempotent via the unique index on
  `(document_id, page_number, chunk_index)`.

## Publication rules

A record may be published only when all of these hold, re-checked server-side by
`knowledge-publish` and enforced again by the `enforce_knowledge_publish_gate`
trigger:

```text
status = published/approved → published
verification_status = verified
origin <> 'student'
tenant_id IS NULL
language = 'en'
duplicate_of_id IS NULL (questions)
non-empty body (no thin content)
```

Unpublish clears `is_published` / `is_indexable` and `published_at`; nothing is
deleted. Generated candidates (`knowledge_generated_questions`) can never be
published directly — they must be promoted through review first.

## Sitemap behaviour

`api/knowledge-sitemap.xml.js` emits only fully eligible published concepts and
questions, with `<loc>` equal to the record's canonical URL and `lastmod` from
`published_at`/`updated_at`. It is referenced by `api/sitemap-index.xml.js`.
Both are served through the `vercel.json` rewrites; a Vercel redeploy is
required after changing either.

## Runbooks

**Add a corpus document** — `/admin/corpus` → upload PDF → the wizard runs
register → ingest → embed. Watch per-stage progress; failures show the error and
a Retry button.

**Retry failed extraction** — rerun `corpus-extract` for the document. It
resumes automatically. Only pass `force: true` when you intend to re-extract
every chunk.

**Retry generation** — open the run in `/admin/knowledge-generation`, use Retry.
This creates a linked retry run; the original stays for audit.

**Publish / unpublish** — `/admin/knowledge-review`, approve first, then use the
explicit publish action. Unpublish from the same place; the public page becomes
`noindex, follow` and drops out of the sitemap on the next fetch.

**Diagnose a failed run** — check `status` + `error_message` on
`knowledge_extraction_runs` / `knowledge_generation_runs`, then the operations
panel counters, then the function logs (Supabase dashboard for corpus/publish,
Deno Deploy console for the two generators).

## Automation (scheduled)

`knowledge-automation` is the only scheduled worker in the pipeline. It moves admin
corpus documents forward to the review desk and stops there — it can **never**
approve, verify, publish or index anything (`AutomationAction` has no such member,
and every function it calls writes `needs_review` / `unverified` rows).

- **Schedule:** pg_cron job `knowledge-automation`, every 30 minutes (`*/30 * * * *`),
  calling the function over `pg_net`.
- **Auth:** the cron job sends `x-automation-secret` read from Supabase Vault
  (`knowledge_automation_secret`); the function verifies it through the
  `public.verify_automation_secret(text)` security-definer RPC, or accepts the
  service-role key / `KNOWLEDGE_AUTOMATION_SECRET` env value. Unauthenticated
  callers get `401`; `OPTIONS` returns `200` for CORS.
- **Single flight:** guarded by the `exam_job_state` lease (`JOB_KEY =
  knowledge-automation`, 600 s). Overlapping ticks exit with
  `{"skipped":"another pass holds the lease"}`.
- **Bounded work per pass:** `AUTOMATION_CAPS` — 8 documents scanned, 3 embed,
  2 extract, 1 generate action, max 3 attempts per stage, 30-minute minimum retry
  interval. Documents past the attempt cap are abandoned to a human.
- **Idempotency:** extraction re-runs go through `selectPendingChunks()`, so a
  completed document is a no-op unless `force: true`, and an interrupted run
  resumes only its unprocessed chunks without multiplying provenance rows.
- **Dry run:** `POST {"dry_run": true}` returns the planned actions without
  executing them — the fastest way to inspect the planner in production.

### Operating it

```sql
-- inspect schedule and recent invocations
select jobname, schedule from cron.job where jobname = 'knowledge-automation';
select status_code, left(content, 400), created from net._http_response order by id desc limit 5;

-- pause / resume
select cron.unschedule('knowledge-automation');
```

Runs are also logged to `exam_job_state` and surfaced in the admin Knowledge Ops
panel (`/admin/knowledge-review` → Operations), which reads live counts only.
