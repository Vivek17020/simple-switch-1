# Finish Prompt 09 — remaining items

Verified state: both generate functions are wired to the evaluation module and registered in `supabase/config.toml`. The evaluator emits tiers `high | review | low`, while the test file asserts `["high","medium","low"]` — the wrong tier vocabulary. Admin QA UI already has a review queue with bulk actions and a `GenerationRunDetails` component, but nothing in `use-knowledge-qa.ts` selects or displays `quality_tier`, grounding or confidence, and the dashboard metrics stop at average quality.

## 1. Test correctness

- Fix the tier assertion to the real vocabulary (`high | review | low`) and re-run the suite until all evaluation tests pass.

## 2. Surface QA signals in the admin UI

- Extend the QA data layer to read `quality_tier`, `grounding_score` and `generation_confidence` for generated questions and articles.
- Review queue rows: add tier, grounding and confidence badges next to the existing status badges.
- Run details: per-run item list showing tier, quality/grounding/confidence, QA issues and warnings, and source document/page/excerpt.
- Dashboard metrics: add tier distribution (high/review/low counts) and average grounding.
- Bulk QA actions keep going through the existing QA state machine; no protected field (status, verification, origin, is_published, is_indexable, tier, scores) becomes directly settable from the UI.

## 3. Deploy and verify

- Deploy `knowledge-question-generate` and `knowledge-article-generate`, then probe remotely: `OPTIONS` -> 200 with CORS, no token -> 401, non-admin token -> 403. A 404 means the deploy did not land and is reported as blocked, not done.
- Run the Deno evaluation tests, an app typecheck and a production build.
- Regression queries: `pyq_questions` = 4, `exam_questions` = 100, publication gate intact, no generated row published or indexable.

The authenticated end-to-end acceptance suite stays blocked until an admin session exists for this Supabase project; it will be reported as blocked rather than passed.

## Guardrails

No RLS loosening, no change to publication or indexing behaviour, no sitemap or public route touched, PYQ and exam question tables read-only.
