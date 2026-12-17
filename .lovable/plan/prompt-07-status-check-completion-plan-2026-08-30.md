# Prompt 07 — Status Check & Completion Plan

## Already implemented (verified in the codebase)

- `src/lib/knowledge-publication.ts` — publishability gates, canonical URL builders, public query filters, stable slug helper, public field lists. Complete.
- Edge function `supabase/functions/knowledge-publish/index.ts` — admin auth + service role, `publish` / `unpublish` / `preview` actions, per-row re-read, eligibility re-check, stale-record guard, trigger-veto detection, no deletes. Complete.
- Database side: public RLS, publish-gate trigger, all required columns. No migration needed.
- Data readiness: 22 concepts, all with `slug` and `exam_category_id`; 17 also have a `chapter_id` (5 will be blocked from publication for lack of a chapter path — expected).

## Remaining work

### 1. Public data hook — `src/hooks/use-public-knowledge.ts`
Batched, server-filtered queries (no N+1) using the existing filter helpers:
- exams that actually have published concepts/questions
- chapter tree for one exam
- concept + child concepts + its published questions
- question + up to 6 related questions (concept → chapter → exam fallback)

### 2. Public pages + routes in `src/App.tsx`
- `/knowledge` → `KnowledgeHome.tsx`
- `/knowledge/:exam` → `KnowledgeExam.tsx`
- `/knowledge/:exam/:chapter` → `KnowledgeChapter.tsx`
- `/knowledge/:exam/:chapter/:concept` → `KnowledgeConcept.tsx` (KaTeX via existing markdown stack)
- `/knowledge/questions/:questionSlug` → `KnowledgeQuestion.tsx`

Each page: Helmet title + meta description, absolute `rel=canonical`, BreadcrumbList JSON-LD via the existing `breadcrumb-schema` component, breadcrumbs linking only to published pages, and `noindex` + empty state when nothing publishable exists. No QA/provenance fields (`quality_score`, `extraction_confidence`, `source_excerpt`, `storage_path`, run/chunk/document IDs, signed URLs) are ever rendered.

### 3. Admin publication controls — `src/pages/AdminKnowledgeReview.tsx`
Per-record Publication section (QA status, eligibility, published state) plus Publish / Unpublish / Bulk Publish, wired to the existing edge function: `preview` first to show eligible vs blocked counts, then the publish run reported as published / skipped / failed with reasons. Single-record publish sends `expected_updated_at` for stale protection.

### 4. Sitemap
- New `api/knowledge-sitemap.xml.js`, same pattern as the existing api sitemaps, listing only fully eligible concepts, questions, chapters and exam pages, with `lastmod` from real `published_at` / `updated_at`.
- One new entry added to `api/sitemap-index.xml.js`. No other sitemap file touched.

## Verification

Temporarily publish 1–2 real concepts, walk publish → public page → canonical → sitemap → unpublish, then revert so nothing stays live; anon-credential negative tests for unverified / rejected / duplicate / student-origin / tenant-scoped rows; Playwright check of rendered pages and canonical/breadcrumb links; sitemap XML validation; regression check that ingestion, extraction, RAG, AI Tutor, ExamBriefs, PYQ and articles are untouched; final audit query proving nothing is indexable while ineligible; typecheck + production build.
