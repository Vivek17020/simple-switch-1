# Prompt 06 — Finish the Knowledge QA layer

The database migration and the deterministic QA library (`src/lib/knowledge-qa.ts`) are already in place. This finishes the remaining hook, UI and verification work. Nothing becomes public.

## 1. QA hook — `src/hooks/use-knowledge-qa.ts`

One admin-only hook covering:

- **Queue**: unified fetch of `knowledge_generated_questions` and `knowledge_articles` with their provenance rows (`knowledge_generated_question_sources`, `knowledge_article_sources`).
- **Filters**: content type, status, verification status, publication status, exam/subject/chapter/concept, difficulty, language, generation run, quality score range, created date.
- **Metrics**: pending review, approved, rejected, duplicates, publication-ready, low quality, verification required, totals per content type, run count, average quality — all counted in the database.
- **Decisions**: approve / reject / mark duplicate / request review, per item.
- **Bulk actions**: the same decisions plus "mark publication ready" over a selection.
- **Readiness**: writes `publication_status`, `qa_score`, `qa_issues`, `publication_ready_at`, `publication_ready_by`, relying on the DB trigger as the final guard.
- **Revisions**: every content edit writes a `knowledge_content_revisions` row with the previous and new values, preserving `origin`, `generation_run_id`, provenance and `original_generated_content`.
- **QA reviews**: read/write of `knowledge_qa_reviews` (checklist state + reviewer notes).

## 2. Components — `src/components/admin/knowledge/`

- `PublicationReadinessBadge.tsx` — NOT READY / PUBLICATION READY with blocking reasons from `readinessBlockers`.
- `ProvenanceViewer.tsx` — document, page, chunk, excerpt, relevance list.
- `QuestionQAChecklist.tsx` / `ArticleQAChecklist.tsx` — the checklists from `knowledge-qa.ts`, persisted per item; reviewer aid only, never auto-approving.
- `GeneratedQuestionReview.tsx` / `GeneratedArticleReview.tsx` — full detail view with AI DERIVED / DRAFT badges, deterministic check list, inline editing, approve / reject / duplicate / request review / mark ready.
- `RevisionHistory.tsx` — original AI output vs each subsequent edit with editor and timestamp.
- `GenerationRunDetails.tsx` — run metadata, its questions/articles, duplicates, validation failures, `error_message`.
- `KnowledgeReviewQueue.tsx` — filterable list with selection checkboxes and bulk actions behind a confirmation dialog stating items become verified but NOT published.
- `KnowledgeQADashboard.tsx` — metric cards plus the queue and run list.

All use existing shadcn primitives and semantic tokens; no hardcoded colors.

## 3. Wiring

Add a single **Knowledge QA** tab to `src/pages/AdminKnowledgeReview.tsx` rendering `KnowledgeQADashboard`. The existing Questions / Concepts / Generate Questions / Generate Article / AI Questions / Article Drafts tabs stay byte-identical in behaviour.

## 4. Verification

- Typecheck (`tsgo -p tsconfig.app.json`).
- SQL checks: a generated question moves needs_review → approved/verified → `publication_status = 'ready'`; readiness is rejected when the item is not approved/verified or has no source excerpt; an edit creates a revision row and preserves origin, run ID and provenance; the same for an article draft; duplicates keep their `duplicate_of_*` links; source-origin and student content untouched.
- Security: confirm QA tables are admin-only under `is_admin()` RLS and that no anon grant exists.
- Regression counts: `pyq_questions = 4`, `exam_questions = 100`, all `exam_questions.status = approved`; no changes to ExamBriefs, student PDF flow, AI Tutor, extraction or Prompt 05 generation.
- Public exposure: no new routes, no sitemap/robots edits, nothing indexable, nothing set to `published`.

## Technical notes

- `qa_score` (0–100, deterministic) stays separate from the model's 0–1 `quality_score`.
- The client never supplies `created_by`, provenance or run IDs the server can derive.
- Browser-driven end-to-end sign-in is unavailable (external Supabase project), so authenticated flows are verified with SQL plus a typecheck rather than a live admin session.
