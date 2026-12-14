# Prompt 03 — Admin Corpus Upload + Page-Aware Ingestion

Source corpus only. No question/concept/formula extraction, no public pages, no sitemap, no RAG or `ai-tutor-chat` changes.

## What the codebase already gives us (verified)

- `src/lib/exam-pdf-extract.ts` — already page-aware: returns `{page, text, density}` per page, flags `scannedPages` (density < 120), and can rasterise only those pages to JPEG. Runs in the browser with pdf.js. **Reused as-is, not duplicated.**
- `supabase/functions/ocr-exam-pages` — Tier 3 OCR, takes up to 20 page images and returns `{page, text}`. **Reused as-is.**
- Buckets: `student-notes` (private) is the only private PDF bucket; `exam-papers` is public. Admin corpus PDFs must not sit in a public bucket, so a new **private** bucket `admin-corpus` is created (reusing `student-notes` would blur the student/admin RLS boundary its folder-per-user policy enforces).
- `document_embeddings.embedding` is `vector(1536)` — unchanged.
- No embedding generation exists anywhere in the project today.
- `is_admin()` exists and is reused unchanged.
- Admin pages are routed under `/admin` via `AdminLayout` in `src/App.tsx`.

## Architecture

```text
Admin browser (pdf.js, page-aware)        Edge functions (service role)
  upload PDF -> admin-corpus bucket
  register document ------------------->  corpus-register   (admin check, hash dedupe)
  extract page text (Tier 1)
  low-density pages -> ocr-exam-pages     (existing, Tier 3)
  post pages --------------------------->  corpus-ingest     (normalize, chunk, insert)
  poll status                              corpus-embed      (batch embeddings, retryable)
```

Extraction stays in the browser because pdf.js rendering needs a canvas; the edge side owns every write, so nothing trusts the client for `ownership_type`, `uploaded_by_admin`, `tenant_id`, or `visibility`.

## Database (one additive migration)

`user_pdf_documents` gains only what Phase 1 doesn't already cover:
`document_hash` (sha-256 of the file bytes), `processing_stage`, `processing_started_at`, `processing_completed_at`, `chunks_count`, `embedded_chunks_count`, `pages_with_text`, `total_characters`, `source_label`, `academic_year`, `description`, `document_type`, `chapter_id` (FK → `chapters_and_topics`).
Already present from Phase 1 and reused: `status`, `page_count`, `extraction_tier`, `processing_error`, `exam_category_id`, `subject`, `title`, `language`, `ownership_type`, `tenant_id`, `uploaded_by_admin`, `updated_at`.

Partial unique index on `(document_hash)` where `ownership_type='admin_corpus'` — the idempotency guard.
Unique index on `document_embeddings(document_id, page_number, chunk_index)` where `document_id is not null` — the chunk identity guard, so retries upsert instead of duplicating.

Storage: new private bucket `admin-corpus` + `storage.objects` policies (admins read/write, nobody else). `student-notes` policies untouched.

RLS: unchanged everywhere else. `document_embeddings` stays service-role only — no anon/authenticated policy is added.

## Processing state machine

`status` (existing column) carries the coarse state, `processing_stage` the fine one:

```text
uploaded -> processing -> completed | failed
stages:  registering -> extracting -> ocr -> normalizing -> chunking -> awaiting_embedding -> embedding -> done
```

Failure at any stage writes an actionable `processing_error` (e.g. "Native extraction returned no usable text on 128 of 132 pages; OCR failed on pages 47-52") and leaves everything already produced intact. Retry resumes from the earliest incomplete stage; the PDF is never re-uploaded.

## Extraction and tiering

Tier 1 native text for every page. A page with density < 120 chars is a scan candidate. If scan candidates exist, Tier 3 OCR runs on **only** those pages, in batches of 20, through the existing `ocr-exam-pages`. `extraction_tier` records the highest tier used. Zero usable text after OCR = `failed`, never a silent success. Page numbers come from pdf.js and are never invented.

## Normalization (deterministic, no LLM)

Collapse repeated whitespace, normalize line breaks, join hyphen-broken words, drop form-feed artifacts. Headers/footers are removed only when the identical line appears at the same page position on ≥60% of pages and is short; below that confidence the line is kept. Math, Greek letters, sub/superscripts, chemical notation, numbering and bullets are preserved verbatim. No summarizing, paraphrasing, or LLM rewriting anywhere in this pipeline.

## Chunking (deterministic)

Per page, in order: split on detected headings → paragraph groups → sentence boundaries. Accumulate up to ~1,200 characters per chunk with ~120 characters of overlap, never crossing a page boundary. `chunk_index` restarts per page, so `(document_id, page_number, chunk_index)` is a stable identity across retries. `content_type` is `heading` when the chunk starts at a detected heading, otherwise `source` — no speculative classification. Chunks carry `document_id, exam_category_id, chapter_id, user_id, page_number, chunk_index, content_chunk, token_count, content_type, language='en', visibility='public', tenant_id=null`. Student uploads keep `visibility='private'` and are not touched.

## Embeddings (independently retryable, dimension-verified)

No embedding provider is configured in this project today, so `corpus-embed` never assumes one. Before any production embedding it runs a gated probe: inspect the configured Lovable AI Gateway, confirm which embedding model is actually available, send one controlled test embedding, and programmatically assert `vector.length === 1536`. Only if that assertion passes does batch embedding run (batches of 64, per-batch failure isolation, `embedded_chunks_count` tracking).

No model is chosen by name alone, no provider is silently substituted, no vector is truncated or padded, and the `vector(1536)` column is never altered. If no verified 1536-dimension model exists, embeddings stay `NULL`, the document and its chunks stay intact at `processing_stage = 'awaiting_embedding'`, embeddings are not marked complete, and the report says plainly that embeddings are pending provider configuration. The stage can be retried on its own at any later point without re-uploading or re-chunking.


## Files

**New**
- `supabase/functions/corpus-register/index.ts` — admin check, hash dedupe, document row.
- `supabase/functions/corpus-ingest/index.ts` — normalize + chunk + upsert chunks, stage transitions.
- `supabase/functions/corpus-embed/index.ts` — batched embeddings, resumable.
- `supabase/functions/_shared/corpus-text.ts` — normalization + chunking (deterministic, unit-testable).
- `src/pages/AdminCorpus.tsx` — upload wizard (exam → subject → chapter → title → PDF → start) + document library with real per-stage progress, retry, and error display.
- `src/hooks/use-admin-corpus.ts` — document list, upload/process orchestration, status polling.

**Modified**
- `src/App.tsx` — one admin route `/admin/corpus`.
- `src/pages/AdminLayout.tsx` — nav entry.
- `supabase/config.toml` — new function entries.

`UploadTab.tsx` and the student flow are **not** modified — the admin corpus is a separate admin-only surface writing the same table, which keeps student behaviour byte-for-byte identical.

## Security

Every write path re-derives `ownership_type='admin_corpus'`, `uploaded_by_admin=true`, `tenant_id=null`, `visibility='public'`, and `user_id` from the verified admin JWT server-side. A non-admin call is rejected with 403 before any storage or database access. Students cannot read the `admin-corpus` bucket, cannot see other students' documents, and cannot reach `document_embeddings` from the browser at all.

## Verification before reporting

Upload a native-text PDF, a math-heavy PDF, and a numbered-question PDF; confirm page counts, chunk counts, per-page chunk indexes, preserved notation and question numbering. Re-upload one file to confirm the duplicate is rejected without a second row. Force a mid-pipeline failure and retry to confirm resumption without duplicate chunks. Confirm a non-admin upload is rejected server-side. Confirm `pyq_questions` still has 4 rows, `exam_questions` 100 approved, `document_embeddings` still has no anon/authenticated policy, and no sitemap, public route, ExamBriefs, or `ai-tutor-chat` file changed.

## Not in this phase

No `knowledge_questions`, `knowledge_concepts`, or `knowledge_question_sources` rows. Those, plus duplicate detection and quality validation into `needs_review`, are Prompt 04.
