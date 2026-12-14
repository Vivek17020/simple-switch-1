# Prompt 08 — AI Question & Article Generation (gap completion)

Most of this layer already exists from earlier work. Verified current state:

- Tables `knowledge_generated_questions`, `knowledge_generated_question_sources`, `knowledge_articles`, `knowledge_generation_runs` all exist (0 generated questions, 1 article, 2 runs).
- Edge functions `knowledge-question-generate` and `knowledge-article-generate` exist, both admin-gated, writing `needs_review` / `unverified` with server-derived provenance.
- Shared modules exist: `question-generation.ts`, `article-generation.ts`, `generation-validation.ts`, `knowledge-context.ts`, `question-dedup.ts` (already table-set aware).
- 22 approved+verified concepts; `pyq_questions` = 4, `exam_questions` = 100.
- Generation UI currently lives as tabs inside `AdminKnowledgeReview.tsx`; there is no standalone generation page and no sidebar entry.

So Prompt 08 is a gap-completion job, not a rebuild. Nothing below changes the Prompt 07 publication gate.

## 1. Additive migration (no existing table altered in behaviour)

`knowledge_generated_questions`: add `source_document_id`, `source_chunk_ids uuid[]`, `explanation_markdown`, `grounding_score`, `generation_confidence`, `slug`, `seo_title`, `seo_description`, `is_indexable boolean not null default false`, `is_published boolean not null default false`, `published_at`, `canonical_url`.

`knowledge_articles`: add `source_document_ids uuid[]`, `source_chunk_ids uuid[]`, `grounding_score`, `generation_confidence`, `is_indexable`, `is_published`, `published_at`, `canonical_url` (all defaulting to the non-public state).

`knowledge_generated_question_sources`: add `grounding_confidence`.

`knowledge_generation_runs`: add `document_id`, `prompt_version`, `processed_source_ids uuid[]`, `duplicate_count` if absent.

Plus: unique index on (`normalized_text`, `language`, `exam_category_id`) for generated questions to make exact duplicates impossible at the DB level; existing admin-only RLS pattern applied to the new columns' tables (unchanged policies, no weakening).

## 2. Server changes

- New `_shared/knowledge-generation.ts` as the single generation entry point: prompt versioning (`question-generation-2026-08-30.1`, `article-generation-2026-08-30.1`), batch loop, strict-JSON parsing with per-record discard, retry/token handling. The existing `question-generation.ts` / `article-generation.ts` prompt builders are reused, not duplicated; the AI gateway stays `_shared/ai-gateway.ts` with `openai/gpt-5.6-sol`.
- Add `assertion_reason` and `conceptual` question types with their own deterministic validation rules; keep existing `mcq_single`, `mcq_multiple`, `true_false`, `numerical`.
- Deterministic scoring extended to emit `grounding_score` (share of claims traceable to cited chunks, provenance completeness, notation preservation) and `generation_confidence` (model-reported confidence, clamped) alongside the existing `quality_score`.
- Resumability: each run records `processed_source_ids` after every successful batch; a retry of a `partial`/`failed` run reuses the run and skips already-processed source ids instead of regenerating them. The DB run is the source of truth; the client only passes a `run_id`.
- Dedup: extend the caller to also compare against `pyq_questions` (read-only) so cross-table duplicates are detected. PYQ rows are never written or modified.
- Both functions registered in `supabase/config.toml`, then redeployed and probed remotely with an admin request to prove they are not 404.

## 3. Admin UI

- New `src/pages/AdminKnowledgeGeneration.tsx` with Generate Questions (exam / chapter / concept / difficulty / type / count) and Generate Article (exam / chapter / concept / target length) sections, live run status (queued / processing / completed / partial / failed), counters (requested / generated / accepted / rejected / duplicates), and retry for partial/failed runs.
- `src/hooks/use-knowledge-generation.ts` extended with run polling, retry, and regenerate.
- Route in `src/App.tsx` and an entry in `admin-sidebar.tsx`.
- `AdminKnowledgeReview.tsx`: an Origin filter (Source / Generated) and generated-item cards showing quality, grounding, confidence, duplicate warning, source document/page/excerpt, with Approve / Reject / Edit / Mark Duplicate going through the existing QA state machine. Article review gains Regenerate, which creates a new candidate and never overwrites an approved record.
- No protected field (status, verification, origin, is_published, is_indexable) is user-settable in the generation UI.

## 4. Naming note

The project already uses `origin = 'ai_derived'` for generated rows and `generation_type = 'questions' | 'article'`. I will keep those existing values rather than renaming to `generated` / `question`, since the review UI, dedup and Prompt 07 gate already key off them. Say the word if you want the literal Prompt 08 vocabulary instead — that becomes a data + code rename.

## 5. Testing before reporting done

Real end-to-end runs, not just build/deploy: MCQ source, theory-only source (Rotational Motion), math-notation preservation (ω, τ, v = rω, H₂SO₄), repeat generation for duplicate control, cross-table duplicate against `knowledge_questions` / `pyq_questions`, unanswerable source, forced malformed model output, student-owned document (expect 403 and zero rows), article generation, and a final publication-safety query proving every generated row is still `needs_review` / `unverified` / not indexable / not published.

Regression checks: `pyq_questions` = 4, `exam_questions` = 100 and all approved, student upload, PYQ tab, AI Tutor, ExamBriefs, existing knowledge pages, Prompt 07 gate, `document_embeddings` RLS, sitemaps and public routes unchanged. Then typecheck and production build.
