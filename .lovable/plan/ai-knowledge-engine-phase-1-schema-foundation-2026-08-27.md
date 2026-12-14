# AI Knowledge Engine — Phase 1: Schema Foundation

One additive migration. No ingestion, OCR, extraction, embeddings, RAG changes, public pages, or sitemap changes. Nothing is renamed, removed, or repointed.

Verified now: `knowledge_concepts`, `knowledge_questions`, `knowledge_question_sources` do not yet exist; `chapters_and_topics`, `pyq_questions`, `user_pdf_documents`, `document_embeddings` do.

## What gets built

### New tables

**`knowledge_concepts`** — topics, concepts, formulas and definitions below chapter level.
`exam_category_id, chapter_id, parent_id (self FK), subject, name, slug, kind ('topic'|'concept'|'formula'|'definition'), description_markdown, latex, language, origin, status, verification_status, is_published, source_document_id, source_page, source_excerpt, tenant_id`. Unique `(exam_category_id, slug, language)`.
`parent_id` is containment only (topic → concept → subconcept), never a prerequisite edge. A typed relation table is deferred.
Formulas are `kind='formula'` with `latex` populated — no separate formula table.

**`knowledge_questions`** — canonical question identity.
`exam_category_id, chapter_id, concept_id, subject, question_text, normalized_text, question_type, options_json, correct_answer, solution_markdown, difficulty, exam_year, origin, status, quality_score, verification_status, language, slug, canonical_url, seo_title, seo_description, is_indexable (default false), published_at, duplicate_of_id (self FK), tenant_id, created_by`.
`origin` is `text` + CHECK (`source, ai_derived, student, manual`, default `source`) so widening it later is a one-line constraint swap.

**`knowledge_question_sources`** — one row per appearance of a question in a document.
`question_id, document_id, page_number, chunk_id, source_excerpt, extraction_confidence, extracted_at`. Surrogate PK only, so many documents, many pages, and repeat occurrences on one page are all allowed. A partial unique index on `(question_id, document_id, page_number, chunk_id)` where `chunk_id is not null` guards exact re-ingestion.

### Extended tables (additive columns only)

- `chapters_and_topics`: `language`, `is_published` (default true), `seo_title`, `seo_description`, `source_document_id`.
- `pyq_questions`: `knowledge_question_id` (nullable FK), `origin` (default `source`), `language`. Existing reads and `pyq_bookmarks` keep working untouched.
- `user_pdf_documents`: `ownership_type` (`student` default | `admin_corpus`), `exam_category_id`, `subject`, `title`, `language`, `page_count`, `extraction_tier`, `processing_error`, `tenant_id`, `uploaded_by_admin`, `updated_at`. One document table, partitioned rather than duplicated; `exam_papers` stays the govt-exam PDF table.
- `document_embeddings`: `document_id` (FK), `exam_category_id`, `page_number`, `chunk_index`, `token_count`, `content_type` (default `source`), `language`, `visibility` (default `private`), `tenant_id`. Existing columns untouched.

### Lifecycle and safety

No new review queue. `status` lives on `knowledge_questions` and `knowledge_concepts`, constrained by a validation trigger to: `uploaded, processing, extracted, normalized, needs_review, approved, published, rejected, duplicate, archived`.
A second trigger enforces the publish gate: `is_indexable` / `published_at` may only be set when `status='published' AND verification_status='verified' AND origin <> 'student'`.
`updated_at` columns + triggers reuse the existing `update_updated_at_column()`.

### Indexes

`document_embeddings(document_id)`, `(exam_category_id, visibility)`, `(user_id)`; `knowledge_questions(status, is_indexable)`, `(chapter_id)`, `(concept_id)`, unique `(exam_category_id, slug, language)`; `knowledge_question_sources(question_id)`, `(document_id, page_number)`; `knowledge_concepts` unique `(exam_category_id, slug, language)`.

### Access rules

- `knowledge_questions`, `knowledge_concepts`: public read only where published, verified, non-student, `language='en'`, `tenant_id is null`; admin write via `is_admin()`; full access for backend.
- `knowledge_question_sources`: admin + backend only — excerpts and page references stay internal.
- `user_pdf_documents`: existing owner-scoped policy kept; add an admin policy scoped to `ownership_type='admin_corpus'`. Students still cannot see each other's rows.
- `document_embeddings`: stays backend-only — no anon/authenticated policy added. Retrieval will go browser → RAG edge function → security-definer function, built in a later phase.
- `pyq_questions`, `exam_questions`, `exam_review_queue`, `exam_facts`: untouched.

## Not touched at all

`exam_master`, `exam_papers`, `exam_questions`, `exam_sources`, `exam_facts`, `exam_review_queue`, `match_chapter_chunks()`, all sitemap files, all public routes, all ingestion code.

## Verification after the migration

1. Migration SQL names none of the protected ExamBriefs tables in any `ALTER`/`DROP`/`CREATE POLICY`/`UPDATE`.
2. Zero `INSERT`/`UPDATE` statements — defaults only, no backfill.
3. `pyq_questions` and `pyq_bookmarks` still return 4 rows and the bookmark join resolves.
4. `exam_questions` still returns 100 rows, all approved.
5. `ai-tutor-chat`, `use-ai-exam-hub.ts`, `UploadTab.tsx`, `api/ai-exam-hub-sitemap.xml.js` compile; their explicit column lists still exist.
6. `document_embeddings` has no anon/authenticated policy.
7. Build clean; no sitemap, route, or ingestion file changed.

## Flagged, not changed

`is_admin()` reads `profiles.role`. Roles on the profile row are a privilege-escalation risk, but relocating them to a `user_roles` table would rewrite policies across ~100 tables — separate, deliberate work.

## Next phase (not in this one)

Admin corpus upload UI writing `ownership_type='admin_corpus'`, then ingestion: page/text extraction, chunking with page numbers, embeddings, and extraction into `knowledge_*` at `status='needs_review'`. Public pages, internal linking, sitemap and RAG retrieval wait until review-gated approved content exists.
