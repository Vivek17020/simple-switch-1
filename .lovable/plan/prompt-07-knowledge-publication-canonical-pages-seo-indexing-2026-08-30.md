# Prompt 07 — Knowledge Publication, Canonical Pages & SEO Indexing

Publication-only layer. No changes to ingestion, extraction, embeddings, generation, RAG, AI Tutor, ExamBriefs, or PYQ.

## Verified current state

- `knowledge_questions`: 0 rows (no extracted questions yet).
- `knowledge_concepts`: 22 rows, all `approved` + `verified`, `language='en'`, `tenant_id` null, all `is_published=false`. Mix of formula (8), concept (7), definition (6), topic (1); all have descriptions, most have LaTeX and a chapter link.
- `chapters_and_topics`: 2 rows; `exam_categories`: 7 rows. Both already publicly readable.
- Public RLS already exists and is correct: concepts/questions readable by `anon` only when `status='published'` + `verified` + non-student + `en` + `tenant_id IS NULL` (concepts also `is_published=true`).
- Publish gate trigger `enforce_knowledge_publish_gate` is live on both tables: it force-clears `is_indexable` / `is_published` / `published_at` unless `status='published' AND verification_status='verified' AND origin<>'student'`.
- Math stack already present: `react-markdown` + `remark-math` + `rehype-katex` + `katex`. SEO via `react-helmet-async`, with existing `breadcrumb-schema` component.
- Sitemaps are Vercel-style files in `api/`, referenced by `api/sitemap-index.xml.js`.

No migration is planned: every field the phase needs already exists.

## What gets built

### Shared gate
`src/lib/knowledge-publication.ts` — single source of truth:
- `isPublishableQuestion`, `isPublishableConcept`, `isPublishableChapter`
- `getQuestionCanonicalUrl`, `getConceptCanonicalUrl`, `getChapterCanonicalUrl`, `getExamCanonicalUrl`
- `QUESTION_PUBLIC_FILTER` / `CONCEPT_PUBLIC_FILTER` helpers applied to every Supabase query so filtering happens server-side, never in React.
- Deterministic slug helper reusing existing `slugify`; a stored slug/canonical_url is never regenerated once set.

### Public data hook
`src/hooks/use-public-knowledge.ts` — batched queries (no N+1) for: exams with published content, chapter trees, concept + children + questions, question + related questions (same concept → chapter → exam, capped at 6).

### Public pages (new routes in `src/App.tsx`)
- `/knowledge` → `KnowledgeHome.tsx` — only exams that actually have published knowledge.
- `/knowledge/:exam` → `KnowledgeExam.tsx`
- `/knowledge/:exam/:chapter` → `KnowledgeChapter.tsx`
- `/knowledge/:exam/:chapter/:concept` → `KnowledgeConcept.tsx` (LaTeX rendered via existing KaTeX stack)
- `/knowledge/questions/:questionSlug` → `KnowledgeQuestion.tsx` (renders only stored fields; no invented answers/options)

Each page: Helmet `<title>`, meta description, absolute `rel=canonical`, BreadcrumbList JSON-LD, deterministic breadcrumbs linking only to published pages, content in initial HTML, and `noindex` + empty state when nothing publishable exists.

Public pages never expose `quality_score`, `extraction_confidence`, `source_excerpt`, `storage_path`, document/chunk/run IDs, or signed URLs. Only a safe document title may show as "Source:".

### Admin publication controls
`src/pages/AdminKnowledgeReview.tsx` gains a Publication section per record showing QA status / eligibility / published state, with Publish, Unpublish and Bulk Publish (preview counts of eligible vs blocked, then published/skipped/failed report).

Publishing goes through a new edge function `knowledge-publish` (admin-auth + service role) that re-reads the row, re-checks eligibility, refuses stale or blocked records (including `duplicate_of_id IS NOT NULL`), and writes `status='published'`, `is_indexable=true`, `published_at`, `canonical_url` atomically. Unpublish reverts `status` to `approved`, `is_indexable=false`, `published_at=null`, deleting nothing. Failures surface as failures.

### Sitemap
New `api/knowledge-sitemap.xml.js` (same pattern as existing api sitemaps), added as one new entry in `api/sitemap-index.xml.js`. No other sitemap file is touched. Only fully eligible entities are included; each URL equals its canonical URL, using real `updated_at`/`published_at` for `lastmod`.

## Testing (agreed)

- Seed one temporary synthetic approved+verified question, run the full publish → public page → canonical → sitemap → unpublish cycle, then delete it.
- Temporarily publish 1–2 real concepts for end-to-end verification, then unpublish them so nothing stays live.
- Negative tests with `anon` credentials for needs_review / unverified / rejected / duplicate / student-origin / tenant-scoped records.
- Playwright check of rendered pages, canonical tags and breadcrumb links; live HTTP fetch and XML validation of the knowledge sitemap.
- Regression check: `pyq_questions=4`, `exam_questions=100` all approved; `document_embeddings` RLS unchanged; AI Tutor, PYQ, bookmarks, uploads, ExamBriefs, articles untouched.
- Final audit query proving no row is `is_indexable=true` while unverified / student / tenant / duplicate / rejected / needs_review.
- Typecheck + production build.

A factual PASS/FAIL/BLOCKED report follows the required format at the end.
