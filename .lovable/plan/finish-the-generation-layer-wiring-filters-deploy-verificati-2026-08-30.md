# Finish the generation layer — wiring, filters, deploy, verification

Verified state: `src/pages/AdminKnowledgeGeneration.tsx` exists but is not routed (`src/App.tsx` line 350 only registers `knowledge-review`, and `admin-sidebar.tsx` line 55 has only the "Knowledge Review" entry). `AdminKnowledgeReview.tsx` has the eight generation/review tabs and shows `question.origin` as a badge, but no Origin filter and no Regenerate wiring. Both functions are registered in `supabase/config.toml`.

## 1. Make the page reachable

- `src/App.tsx`: lazy import `AdminKnowledgeGeneration` alongside the other admin pages and add `<Route path="knowledge-generation" element={<AdminKnowledgeGeneration />} />` next to `knowledge-review`.
- `admin-sidebar.tsx`: add `{ title: "Knowledge Generation", url: "/admin/knowledge-generation", icon: Sparkles }` immediately after "Knowledge Review".

## 2. Review page: Origin filter and Regenerate

- Add a Source / Generated / All selector above the question lists in `AdminKnowledgeReview.tsx`, filtering the canonical and AI question lists client-side on the existing `origin` value (`ai_derived` = Generated). Default: All.
- Pass `onRegenerate` (from `useKnowledgeGeneration.regenerateArticle`) into the article draft cards so Regenerate creates a new candidate; an approved article is never overwritten.
- No protected field (status, verification, origin, is_published, is_indexable) becomes settable in the UI.

## 3. Deploy and probe

Deploy `knowledge-question-generate` and `knowledge-article-generate`, then probe remotely: unauthenticated `OPTIONS` -> 200 with CORS, no token -> 401, non-admin token -> 403. A 404 means the deploy did not land and is reported as blocked, not done.

## 4. Verification before reporting done

Real runs, not just build output: question generation on a theory-only chapter, notation preservation (ω, τ, v = rω), a repeat run for duplicate control, a cross-table duplicate against `knowledge_questions` / `pyq_questions`, a forced malformed model response, a student-owned document (expect 403 and zero rows), article generation, and a retry of a partial run proving processed sources are skipped.

Safety query afterwards: every generated row is `needs_review` / `unverified` / not published / not indexable.

Regression: `pyq_questions` = 4, `exam_questions` = 100, student upload, PYQ tab, AI Tutor, ExamBriefs, existing knowledge pages, the Prompt 07 publication gate, sitemaps and public routes unchanged. Then typecheck and production build.

## Guardrails

No schema changes, no RLS loosening, nothing published, indexed, added to a sitemap or exposed on a public route. Existing generation tabs stay in the review page so nothing breaks.
