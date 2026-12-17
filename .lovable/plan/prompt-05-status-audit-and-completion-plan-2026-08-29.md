# Prompt 05 — Status Audit and Completion Plan

## What is already implemented (verified)

- **All five database tables exist**: `knowledge_generated_questions` (27 cols), `knowledge_generated_question_sources` (9), `knowledge_articles` (23), `knowledge_article_sources` (8), `knowledge_generation_runs` (25). No migration needed unless a field turns out to be missing.
- **`_shared/generation-validation.ts`** — deterministic validation + quality scoring for generated questions and articles, already matching the brief (A–E options, provenance required, explanation required, no invented answers).
- **`_shared/knowledge-context.ts`** — approved+verified-only retrieval: admin-corpus documents only, `origin = source`, `tenant_id is null`, public chunks, concept-page ranking, 24k char cap, and a clear "insufficient approved knowledge" error.
- **`_shared/question-dedup.ts`** — the 4-stage identity resolution (exact normalized → scoped candidates → lexical → semantic).
- **`_shared/corpus-auth.ts`** — `requireAdmin` + `is_admin()` verification and service-role client.

## What is missing

- `_shared/question-generation.ts` and `_shared/article-generation.ts` (prompt building + gateway call + strict JSON parsing).
- Edge functions `knowledge-question-generate` and `knowledge-article-generate`, and their entries in `supabase/config.toml`.
- Dedup does not yet look at `knowledge_generated_questions` — it only queries `knowledge_questions`.
- `src/hooks/use-knowledge-generation.ts` — does not exist.
- No generation or generated-item UI anywhere: `AdminKnowledgeReview.tsx` has only the Questions and Concepts tabs.

## Data state (blocks end-to-end testing)

- `knowledge_concepts`: 22 rows, **0 approved + verified**.
- `knowledge_questions`: 0 rows. `knowledge_generated_questions`, `knowledge_articles`, `knowledge_generation_runs`: 0 rows.

With today's data every generation call correctly returns "insufficient approved source material". Approving a set of the 22 Rotational Motion concepts in the review UI is a prerequisite for Tests A/B/C/E, not part of the build.

## Build plan

1. **`_shared/question-generation.ts`** — grounded prompt (source-only, no invented facts/formulas, notation preserved, provenance per question, deterministic numerical answers, prefer fewer questions), batched generation via the existing `ai-gateway.ts` provider with `google/gemini-2.5-flash`, strict JSON parse into `CandidateQuestion`.
2. **`_shared/article-generation.ts`** — same retrieval, article prompt with the section skeleton (sections only where the source supports them), returns markdown + excerpt + SEO metadata + used chunk ids.
3. **Extend `question-dedup.ts`** — accept a table list so candidates come from both `knowledge_questions` and `knowledge_generated_questions`; `same` ⇒ `status = duplicate` + reference id, `possible` ⇒ `needs_review` with a duplicate warning. Source questions are never modified.
4. **`knowledge-question-generate`** — admin-only, service-role writes, server cap 50, creates a run (`queued → processing → completed/partial/failed`), validates every candidate, dedups, inserts with provenance rows, records model/token usage and counters. Retry keeps accepted items via batch markers.
5. **`knowledge-article-generate`** — admin-only, cap 10 per request, writes the draft as `needs_review`/`unverified` with `original_generated_content` and `knowledge_article_sources`.
6. **`supabase/config.toml`** — register both functions.
7. **`src/hooks/use-knowledge-generation.ts`** — invoke both functions with the same error-body unwrapping used in `use-knowledge-review.ts`, plus fetchers for generated questions, articles and runs, and approve/reject/edit/mark-duplicate mutations.
8. **`AdminKnowledgeReview.tsx`** — four new tabs: Generate Questions, Generate Article, Generated Questions review, Article Drafts review. Progress, counts, duplicates, rejects, errors; per-item source pages and excerpts. `AI DERIVED` vs `SOURCE EXTRACTED` badges, never in the same list. Approve sets only `status = approved` + `verification_status = verified`.
9. **`admin-sidebar.tsx`** — only if a new route is warranted; otherwise tabs only.

## Safety guarantees kept

Admin auth on every call, provenance derived server-side, student/tenant and unverified knowledge excluded, context capped, nothing published/indexed, no sitemap or public routes touched. `UploadTab.tsx`, `ai-tutor-chat`, ExamBriefs functions, `exam_questions`, `exam_papers`, `exam_master` untouched.

## Testing before reporting done

Approve a small set of Rotational Motion concepts, then run Tests A–F (theory-only generation, source vs generated separation, duplicate re-run, insufficient-source behaviour, article grounding, security rejections) plus the regression checks (`pyq_questions`, `exam_questions` counts and statuses, bookmarks, student upload, tutor, ExamBriefs). Final report will list migrations, deployments, runs, counts, provenance and security results, and confirm nothing was published or indexed.
