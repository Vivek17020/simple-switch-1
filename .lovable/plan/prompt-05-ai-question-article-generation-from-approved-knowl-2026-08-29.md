# Prompt 05 — AI Question & Article Generation from Approved Knowledge

A generation layer on top of the working Knowledge Engine. Nothing generated here becomes public, indexable, or published — the Phase 1 publish gate stays the final barrier.

## Current state (verified just now)

- `knowledge_concepts`: 22 rows, all `needs_review` / `unverified`.
- `knowledge_questions`: 0 rows — the MCQ PDF has not produced source questions yet.

Consequence: generation reads only **approved + verified** knowledge, so with today's data every generation request would legitimately return "insufficient approved source material". Approving concepts in the review UI (and finishing the MCQ extraction run) is a prerequisite for the end-to-end tests, not part of the build itself.

## What gets built

### 1. Database (one migration)

- `knowledge_generated_questions` — exam/chapter/concept/subject, question text, type (`mcq_single`, `mcq_multiple`, `true_false`, `numerical`), options, correct answer, solution, difficulty, language, `status` (generated / needs_review / approved / rejected / duplicate / archived), `verification_status`, `quality_score`, `normalized_text` (for dedup), `duplicate_of_id`, `duplicate_of_source_id`, `generation_run_id`, `generated_by`, timestamps. Inserted as `needs_review` / `unverified`.
- `knowledge_generated_question_sources` — generated_question_id, document_id, chunk_id, page_number, source_excerpt, relevance_score.
- `knowledge_articles` — title, slug, excerpt, `content_markdown`, `original_generated_content`, seo_title, seo_description, language, status, verification_status, quality_score, generation_run_id, created_by/updated_by. No published/indexable columns set.
- `knowledge_article_sources` — article_id, document_id, chunk_id, page_number, source_excerpt.
- `knowledge_generation_runs` — generation_type (`questions` | `article`), scope filters, requested/generated/accepted/duplicate/rejected counts, status (queued / processing / completed / partial / failed), model, token usage, error_message, timings, created_by.
- Each table: GRANTs (authenticated + service_role), RLS enabled, admin-only policies via the existing `is_admin()`, plus `updated_at` triggers.

### 2. Shared server modules

- `_shared/question-generation.ts` — retrieves approved+verified context (concept → chapter → most relevant approved chunks, size-capped), builds the grounded prompt, calls the Lovable AI Gateway (`google/gemini-2.5-flash`) through the existing abstraction, parses strict JSON.
- `_shared/article-generation.ts` — same retrieval, article prompt with the fixed section skeleton (sections only when the source supports them), returns markdown + SEO metadata + used chunk ids.
- `_shared/generation-validation.ts` — deterministic gate before any insert: non-empty and long-enough text, ≥2 MCQ options (A–E allowed, not fixed at 4), correct answer matches an option, no duplicate labels, explanation present where required, provenance present with a real excerpt, referenced concept exists. Failures increment `rejected_count`; they never get written.

### 3. Edge functions

- `knowledge-question-generate` — admin-only via the existing `requireAdmin`, service-role writes. Input: exam, subject, chapter, concept, difficulty, question_type, language, count (server cap 50). Creates a run, generates in batches, validates, dedups, inserts with provenance, updates run counters, returns a summary. Batch-marker resumability: a failed run keeps accepted items and can be retried without regenerating them; a repeated identical request is caught by dedup rather than creating a flood of near-copies.
- `knowledge-article-generate` — admin-only, one article per request (cap 10 per request if batched), writes the draft plus `knowledge_article_sources`, stores `original_generated_content` for the audit trail.
- Both registered in `supabase/config.toml`.

### 4. Deduplication

Extend `_shared/question-dedup.ts` to accept a table set so generated questions are compared against both `knowledge_questions` and `knowledge_generated_questions`, keeping the existing 4-stage flow (exact normalized → scoped candidates → lexical → semantic). Clear duplicate ⇒ `status = duplicate` + reference id; borderline ⇒ `needs_review` with a duplicate warning. Source questions are never modified or merged.

### 5. Frontend

- `src/hooks/use-knowledge-generation.ts` — invoke both functions with the same error-body unwrapping used in `use-knowledge-review.ts`, plus fetchers for generated questions, articles, and runs.
- `src/pages/AdminKnowledgeReview.tsx` — two new tabs: **Generate Questions** (exam / subject / chapter / concept / difficulty / type / count) and **Generate Article** (exam / subject / chapter / concept / length), each showing progress, counts, duplicates, rejects and errors; plus review lists for generated questions and article drafts with per-item source pages and excerpts.
- Generated items render an `AI DERIVED` badge, source-extracted ones `SOURCE EXTRACTED`; they never share a list.
- Approve sets only `status = approved` + `verification_status = verified`.
- Sidebar entry in `src/components/admin/admin-sidebar.tsx` if a new route is warranted; otherwise tabs only.

### 6. Safety and cost

Admin auth on every call, `is_admin()` verified server-side, provenance derived server-side (never trusted from the browser), student-origin and unverified knowledge excluded from context, context size capped, model + token usage recorded on the run.

## Not touched

`UploadTab.tsx`, `ai-tutor-chat`, ExamBriefs functions, `exam_questions`, `exam_papers`, `exam_master`, sitemaps, public routes, corpus ingestion and extraction behaviour.

## Testing before I report done

Tests A–F from the brief (theory-only PDF, MCQ PDF separation, duplicate generation, insufficient-source behaviour, article grounding, security rejections) plus the regression checks. Tests A/B/E need approved knowledge first — I will approve a small set of the 22 pending Rotational Motion concepts through the review UI to unblock them, and will flag if MCQ source extraction is still failing.

## Deliverable

A final report listing migrations applied, functions deployed, runs performed, counts (source vs AI-derived vs duplicates vs articles), provenance and review-workflow verification, security and regression results, and explicit confirmation that nothing was published, indexed, or exposed publicly.
