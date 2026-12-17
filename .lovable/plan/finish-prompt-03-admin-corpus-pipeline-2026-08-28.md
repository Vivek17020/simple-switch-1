# Finish Prompt 03: Admin Corpus pipeline

Code for all three corpus functions is present locally (`corpus-register`, `corpus-ingest`, `corpus-embed`, plus `_shared/corpus-text.ts` and `_shared/corpus-auth.ts`), and `supabase/config.toml` is back to a bare `project_id`. What's missing is deployment of two functions and the full verification pass.

## Step 1 — Deploy

- Deploy `corpus-ingest` and `corpus-embed` (redeploy `corpus-register` too if it answers anything other than 200).
- Confirm each answers an unauthenticated `OPTIONS` request with 200 and CORS headers. If a deploy returns 404 again, retry once, then check function logs before changing any code.

## Step 2 — Verification pass (no source changes unless a test fails)

1. **Non-admin rejection** — call each function with no token and with a non-admin token: expect 401 then 403, before any storage or database access.
2. **Register** — upload a small PDF to the private `admin-corpus` bucket, call `corpus-register`; confirm the row lands in `user_pdf_documents` with server-derived ownership fields and `processing_stage` set for ingest.
3. **Duplicate rejection** — register the same file again; the partial unique index on `document_hash` should cause a clean rejection, not a duplicate row or a 500.
4. **Ingest** — run `corpus-ingest`; confirm chunks in `document_embeddings` with per-page `chunk_index` restarting, `chunks_count`, `pages_with_text`, `total_characters` populated, and no truncation of page text.
5. **Retry safety** — run `corpus-ingest` a second time on the same document; the unique index on `(document_id, page_number, chunk_index)` should make it upsert, leaving counts unchanged.
6. **Mid-pipeline failure** — register a corrupt/text-less PDF; confirm the stage stops with actionable error text and that a retry from the UI recovers or fails cleanly.
7. **Embedding probe** — run `corpus-embed`; the probe must confirm exactly 1536 dimensions before writing. If the provider returns anything else, verify chunks are kept, `embedding` stays NULL, and the document stays at `awaiting_embedding` (no padding, no substitution). On success, check `embedded_chunks_count`.
8. **UI** — walk `/admin/corpus` end to end: upload wizard, per-stage progress, retry button, error display in the library.

## Guardrails

- No RLS is loosened; `document_embeddings` stays service-role only.
- Student-notes paths (`academic_year`, `chapter_id`, `source_label`, `document_type` usage there) stay untouched.
- Ingest/chunking stays deterministic — no LLM in `corpus-text.ts`.

## Reporting

Each check gets a pass/fail with the observed response or row data. Anything failing is fixed and re-run before the pipeline is called verified.
