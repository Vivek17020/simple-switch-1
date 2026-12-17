# Finish Prompt 05: models, registration, tabs, tests

Verified state: both edge functions (`knowledge-question-generate`, `knowledge-article-generate`), the shared generation modules, `use-knowledge-generation.ts` and `knowledge-generation-panel.tsx` all exist. `supabase/config.toml` holds only `project_id`. `AdminKnowledgeReview.tsx` still has just the Questions and Concepts tabs. Both generation modules still point at `google/gemini-2.5-flash`.

## Step 1 — Switch generation to the default model

- `_shared/question-generation.ts`: `GENERATION_MODEL = "openai/gpt-5.6-sol"`.
- `_shared/article-generation.ts`: `ARTICLE_MODEL = "openai/gpt-5.6-sol"`.
- `_shared/knowledge-extraction.ts` -> `callGateway`: this path is `/v1/chat/completions`, so GPT-5.6 calls must send `"reasoning_effort": "none"` (they otherwise run with reasoning on). Add it only for `openai/gpt-5*` models so the existing Gemini extraction calls are unchanged. Also keep output caps out of `max_tokens` (none is set today, so nothing to change).
- Extraction (`EXTRACTION_MODELS`) stays on Gemini — out of scope for this change.

## Step 2 — Register the functions

Append to `supabase/config.toml`:

```toml
[functions.knowledge-question-generate]
verify_jwt = false

[functions.knowledge-article-generate]
verify_jwt = false
```

Both already do admin verification in code via `requireAdmin`.

## Step 3 — Wire the panels into the review page

In `src/pages/AdminKnowledgeReview.tsx`, import `useKnowledgeGeneration` plus the panel components and add four tabs after the existing two:

- Generate Questions -> `GenerateQuestionsPanel`
- Generate Article -> `GenerateArticlePanel`
- AI Questions -> list of `GeneratedQuestionCard` (AI DERIVED badge), plus the runs list
- Article Drafts -> list of `GeneratedArticleCard`

Source-extracted and AI-derived items stay in separate tabs and are never merged into one list.

## Step 4 — Verify

1. Typecheck/build.
2. Deploy both functions; confirm each answers an unauthenticated `OPTIONS` with 200 + CORS, no token -> 401, non-admin -> 403.
3. Approve a small set of the 22 pending Rotational Motion concepts through the review UI (currently 0 approved+verified, so generation correctly refuses).
4. Run one real question-generation request and one article request; read the responses. A 400 from the gateway means the body still does not match GPT-5.6 — fix from the error, do not retry unchanged.
5. Check the rows: generated questions at `status='needs_review'`, `verification_status='unverified'`, provenance rows present, run counters and token usage recorded; article draft with `original_generated_content` and `knowledge_article_sources` rows.
6. Re-run the same request to confirm dedup marks repeats rather than duplicating.
7. Regression: `pyq_questions` and `exam_questions` counts unchanged; AI Tutor, PYQ tab, student upload, ExamBriefs untouched.

## Guardrails

No schema changes, no RLS loosening, nothing published, indexed, added to a sitemap, or exposed on a public route.
