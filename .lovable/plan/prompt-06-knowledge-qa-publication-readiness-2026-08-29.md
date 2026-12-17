# Prompt 06 — Knowledge QA & Publication Readiness

Adds a dedicated admin QA layer on top of the existing generation system. Nothing becomes public: no routes, sitemaps, canonical URLs, or `published` state are touched.

## What exists today (verified)

- `knowledge_generated_questions` already has: `origin`, `status`, `verification_status`, `quality_score`, `duplicate_of_id`, `duplicate_of_source_id`, `duplicate_warning`, `generation_run_id`, `generated_by`, concept/chapter/exam mapping.
- `knowledge_articles` already has: `origin`, `status`, `verification_status`, `quality_score`, `original_generated_content`, `generation_run_id`, `created_by`/`updated_by`, SEO fields.
- Provenance tables exist: `knowledge_generated_question_sources`, `knowledge_article_sources` (document, chunk, page, excerpt, relevance).
- `knowledge_generation_runs` already records model, scope, counts, `error_message`, `created_by`.
- No `publication_status` column and no content-revision/audit table exist yet.
- `quality_score` today is numeric on a 0–1 scale, so the new 0–100 QA score will use a separate column rather than overwriting it.

## Database migration (single migration)

1. New table `knowledge_content_revisions`: `id`, `content_type` ('generated_question' | 'article'), `content_id`, `revision_number`, `previous_content` jsonb, `new_content` jsonb, `changed_by`, `change_reason`, `created_at`. Admin-only RLS via `is_admin()`, plus grants for `authenticated` and `service_role`.
2. New table `knowledge_qa_reviews`: one row per reviewed item — `content_type`, `content_id`, `checklist` jsonb (the per-item checkbox state), `reviewer_notes`, `reviewed_by`, `reviewed_at`. Admin-only.
3. Add to both `knowledge_generated_questions` and `knowledge_articles`:
   - `publication_status` text default `not_ready`, constrained to `not_ready | ready | published` (the `published` value is reserved; no code in this phase sets it)
   - `qa_score` integer 0–100 (deterministic QA confidence, distinct from the existing model `quality_score`)
   - `qa_issues` jsonb (deterministic check warnings/errors)
   - `publication_ready_at`, `publication_ready_by`
4. A trigger/guard so `publication_status = 'ready'` can only be set when `status = 'approved'` and `verification_status = 'verified'`.

## Deterministic QA checks

Shared module `src/lib/knowledge-qa.ts` computing, per item, a list of pass/warn/error checks and a 0–100 score:

- Questions: question text, valid options, valid correct answer, explanation, concept mapping, provenance rows with excerpts, unresolved duplicate warning, valid status values.
- Articles: title, excerpt, content length, concept mapping, provenance coverage, `generation_run_id`, `original_generated_content`, valid status values.

Results are shown in the UI and stored on write. Items failing required checks (notably missing provenance / insufficient source support) cannot be marked publication-ready, and the UI shows an explicit "Insufficient source support" warning.

## UI

New components under `src/components/admin/knowledge/`:

- `KnowledgeQADashboard.tsx` — metric cards (pending review, approved, rejected, duplicates, publication ready, low quality, verification required, questions/articles generated, runs, average quality) all queried from the database.
- `KnowledgeReviewQueue.tsx` — unified queue of AI questions + article drafts with filters (content type, status, verification status, exam, subject, chapter, concept, difficulty, language, generation run, quality score, created date), selection checkboxes and bulk actions (approve / reject / mark duplicate / mark publication ready) behind a confirmation dialog that states items become verified but NOT published.
- `GeneratedQuestionReview.tsx` / `GeneratedArticleReview.tsx` — full detail views with AI DERIVED (and DRAFT) badges, inline editing, approve / reject / edit / mark duplicate / request review.
- `ProvenanceViewer.tsx` — expandable document / page / chunk / excerpt / relevance list.
- `QuestionQAChecklist.tsx`, `ArticleQAChecklist.tsx` — the checklists from the brief, persisted to `knowledge_qa_reviews`; reviewer assistance only, never auto-approving.
- `GenerationRunDetails.tsx` — run metadata plus its generated questions, articles, duplicates, validation failures and `error_message`.
- `RevisionHistory.tsx` — original AI output vs each edit, with editor and timestamp.
- `PublicationReadinessBadge.tsx` — NOT READY / PUBLICATION READY with the blocking reasons.

A new **Knowledge QA** tab is added to `src/pages/AdminKnowledgeReview.tsx`; the existing Sources / Concepts / Source Questions / Generate Questions / Generate Article / AI Questions / Article Drafts tabs stay exactly as they are.

## Hooks

New `src/hooks/use-knowledge-qa.ts` for queue queries, filters, metrics, decisions, bulk actions, publication readiness and revision writes. Every content edit writes a `knowledge_content_revisions` row with the prior value, preserving `generation_run_id`, provenance, `origin = ai_derived` and `original_generated_content`.

## Security

All QA reads/writes are admin-only, enforced by RLS using the existing `is_admin()` function — the client never supplies `created_by`, provenance, or run IDs that the server can derive. Source-extracted (`origin = source`) and student-origin content are never merged into or converted by this workflow.

## Verification after build

- Typecheck.
- SQL checks: an AI question flows needs_review → approved/verified → publication_status = ready; editing preserves origin, run ID, provenance and creates a revision row; the same for an article draft; duplicate handling untouched; approval/readiness blocked for items with missing provenance.
- Security: non-admin/unauthenticated writes rejected.
- Regression counts: `pyq_questions = 4`, `exam_questions = 100`, all `exam_questions.status = approved`; no changes to ExamBriefs, student PDF flow, AI Tutor, extraction, or Prompt 05 generation.
- Public exposure: no new routes, no sitemap/robots edits, nothing indexable, nothing set to `published`.
