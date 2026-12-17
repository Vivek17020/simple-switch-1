# Prompt 04 — Knowledge Extraction, Canonical Questions & Review Pipeline

Extraction layer on top of the working admin corpus pipeline. Nothing is published, no public route or sitemap changes.

Verified now: `knowledge_concepts`, `knowledge_questions`, `knowledge_question_sources` exist and are empty; `knowledge_extraction_runs` does not exist; 2 admin-corpus documents exist with 6 embedded public chunks; `pyq_questions` = 4, `exam_questions` = 100. Existing corpus functions: `corpus-register`, `corpus-ingest`, `corpus-embed` (Lovable AI Gateway, `openai/text-embedding-3-small`, 1536-dim, probe-before-run).

## 1. Migration (additive only)

New table `knowledge_extraction_runs`: `id, document_id (FK user_pdf_documents), status (queued|processing|completed|failed|partial), started_at, completed_at, total_chunks, processed_chunks, concepts_extracted, questions_extracted, duplicates_detected, error_message, created_by, created_at, updated_at`, plus `last_processed_chunk_index` and a `processed_chunk_ids uuid[]` marker for resumability. Grants: `service_role` all, `authenticated` select; RLS on, admin read via `is_admin()`, writes service-role only.

Indexes added only if missing: `knowledge_extraction_runs(document_id)`, `(status)`; `knowledge_questions(normalized_text)`, `(verification_status)`, `(exam_category_id, chapter_id, status)`; `knowledge_concepts(exam_category_id, chapter_id, status)`; `knowledge_question_sources(document_id, page_number)`. Existing Phase 1 indexes are checked first and not duplicated.

No changes to `document_embeddings` RLS, no changes to any exam_* table.

## 2. Edge function `corpus-extract`

Auth: `requireAdmin` (reuses `_shared/corpus-auth.ts`). Then server-side verification that the document is `ownership_type='admin_corpus'`, `tenant_id IS NULL`, and its chunks are `visibility='public'`. Student documents are rejected with 403.

Flow per invocation:
1. Provider probe — one small structured-output call through the existing Lovable AI Gateway (`_shared/ai-gateway.ts`) with `google/gemini-2.5-flash`; JSON must parse or the run is marked `failed` with an actionable `error_message`.
2. Load or create the run row; determine unprocessed chunks from the run marker (resumable).
3. Process chunks in batches of 10–20, each batch persisted immediately. Batch N failing leaves batches 1..N-1 intact and the run `partial`.
4. Per batch: strict-JSON extraction → schema validation → normalization → dedup → inserts.
5. Run row updated with counters; final status `completed` / `partial` / `failed`.

Extraction prompt (server-side only) enforces: source text only, no outside knowledge, no invented questions/answers/formulas, no rewriting of source questions, preserve math notation, every item must carry `page_number` and `source_excerpt`, prefer a low confidence score over guessing.

## 3. Shared modules

- `_shared/knowledge-extraction.ts` — prompt construction, gateway call, strict JSON schema validation of concept and question items. Malformed items are dropped and counted, never inserted.
- `_shared/knowledge-normalization.ts` — deterministic `normalized_text` (lowercase, whitespace collapse, PDF artifact cleanup, numeric and math tokens preserved), slug generation, concept name normalization, quality scoring for questions (text completeness, options completeness, answer availability, solution availability, provenance, math integrity, extraction confidence) and concept validation.
- `_shared/question-dedup.ts` — four stages: exact `normalized_text` match → candidate retrieval scoped to same exam/chapter/subject/question_type → semantic comparison using the chunk embeddings already available through the gateway → conservative decision (high-confidence duplicate → `status='duplicate'` + `duplicate_of_id`; possible duplicate → `needs_review` + `duplicate_of_id`; otherwise new). Same concept ≠ duplicate; only question identity counts.

Concept dedup: normalize name, deterministic slug, look up existing concept in the same exam category + language, reuse when clearly equivalent, otherwise insert. Similar-but-distinct names stay separate.

## 4. Write rules

Every question row: `origin='source'`, `language='en'`, `status='needs_review'`, `verification_status='unverified'`, `is_indexable=false`, `published_at=null`, `canonical_url=null` (no public route exists yet), `slug`/`seo_title`/`seo_description` generated as metadata only. `correct_answer` only when the source states it, otherwise null. `solution_markdown` only from source. Options stored as a variable-length object (A..E+), never padded or guessed.

Every question gets at least one `knowledge_question_sources` row (`document_id`, `page_number`, `chunk_id`, `source_excerpt`, `extraction_confidence`). A repeat occurrence in another document adds a source row to the existing canonical question rather than a second question.

Concepts: `kind` in `topic|concept|formula|definition`, `parent_id` for containment only, `latex` for formulas, provenance fields mandatory, `status='needs_review'`.

`pyq_questions` rows are not migrated or altered; `knowledge_question_id` is populated only on an exact normalized-text match, otherwise left null.

## 5. Admin review UI

- `src/hooks/use-knowledge-review.ts` — lists questions and concepts filtered by document / exam / subject / chapter / status; actions approve, reject, mark duplicate, edit.
- `src/pages/AdminKnowledgeReview.tsx` — question cards (text, options, answer, solution, concept, source document title, page, excerpt, quality score, extraction confidence, duplicate warning) and concept cards (name, kind, description, formula, chapter, source document/page/excerpt).
- Approve sets `status='approved'`, `verification_status='verified'` and nothing else — `is_indexable` and `published_at` stay untouched, and the Phase 1 publish-gate trigger remains the final guard. Edits preserve provenance; source occurrence rows are never deleted.
- Route `/admin/knowledge-review` added in `src/App.tsx`; sidebar entry added in `src/components/admin/admin-sidebar.tsx`. A trigger to run extraction for a completed corpus document is added to the review page (invoking `corpus-extract`), not to any public surface.

## 6. Testing before reporting

Real runs, not deploy-success: the 6-page Rotational Motion document end to end; a math-heavy document for equations, Greek letters, subscripts and MCQ options; re-running the same document (no uncontrolled duplicates, stable canonical identity); the same question in two documents (1 question, 2 source rows); a question with no stated answer (`correct_answer` null, `unverified`, `needs_review`); a forced malformed model response (no rows inserted, run records failure, retry works); a student document rejected by the function. Then confirm `pyq_questions` = 4, `exam_questions` = 100 all approved, and that AI Tutor, PYQ tab, bookmarks, student upload and ExamBriefs still work.

Report will list: functions deployed, routes added, migrations applied, per-document extraction counts, provenance verification, and explicit confirmation that no public page, sitemap, RAG, `ai-tutor-chat`, student-PDF or ExamBriefs behaviour changed.

## Files

New: `supabase/functions/corpus-extract/index.ts`, `supabase/functions/_shared/knowledge-extraction.ts`, `supabase/functions/_shared/knowledge-normalization.ts`, `supabase/functions/_shared/question-dedup.ts`, `src/pages/AdminKnowledgeReview.tsx`, `src/hooks/use-knowledge-review.ts`.
Modified: `src/App.tsx`, `src/components/admin/admin-sidebar.tsx`, `supabase/config.toml`, one new migration.

## Known deployment risk

New edge functions on this project have previously uploaded but failed to register remotely (`ai-tutor-chat` and five other slugs 404 with no boot logs). If `corpus-extract` hits the same state, the code and migration still land, but live extraction testing will be blocked until the deploy queue clears — that will be reported plainly rather than reported as done.
