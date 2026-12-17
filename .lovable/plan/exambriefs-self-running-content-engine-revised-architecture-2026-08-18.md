# ExamBriefs: self-running content engine (revised architecture)

Database is the source of truth, AI is the last 5%. This revision folds in the five structural changes so the schema doesn't need a painful migration once automation starts.

## Verified current state

- `exam_master` has 20 exams (SSC CGL, CHSL, GD, MTS, CPO, JE, Steno; RRB NTPC/Group D/ALP; IBPS PO/Clerk/SO; SBI PO/Clerk; CTET, UGC NET, NDA, CDS, CAPF AC) — all `status = active`, 0 published.
- `exam_hub_sections`: 0 rows. `exam_important_dates`: 0 rows — every hub renders an empty shell today.
- `exam_article_links`: 6 rows. `exam_papers`: 1. `exam_questions`: 100.
- No `exam_sources`, `exam_facts`, or review-queue table exists yet.
- Reusable functions already deployed: `parse-exam-paper`, `ocr-exam-pages`, `auto-insert-internal-links`, `suggest-internal-links`, `notify-search-engines`, `regenerate-sitemap`.

Foundation first: watchers have nothing to maintain until the hubs are actually filled.

## Data model (the five changes)

**1. Facts get their own table — dates stay date-only.**

- `exam_important_dates` — dates only (notification, apply window, admit card, exam, result).
- `exam_facts` — one row per fact: `exam_id`, `slot_key`, `fact_key`, `value_text`, `value_json`, `unit`, `cycle_year`. Covers fee, eligibility, age, qualification, vacancies, salary, selection process, pattern.
- `exam_resources` — actual pages/downloads/links (official notification PDF, syllabus PDF, apply portal, previous papers).

**2. The blueprint is data, not a fixed 22.**

`exam_blueprint_items`: `exam_category`, `exam_type`, `slot_key`, `label`, `kind` (structured | knowledge | utility), `required`, `priority`, `display_order`. SSC seeds 22 slots; UPSC can later be 30 and Banking 24 with no schema change.

**3. Priority tiers drive the build order.**

- P0: syllabus, eligibility, exam pattern, important dates, PYQs
- P1: preparation strategy, cutoff, salary, selection process
- P2: books, FAQs, supplementary resources

The completeness matrix and the publish gate both read P0 first, so effort goes to the highest-value slots instead of blindly filling boxes.

**4. Provenance on everything factual.**

Every fact/date/resource row carries `source_url`, `retrieved_at`, `source_snippet`, `verification_status`, `approved_at`, `approved_by`. When a watcher reports "vacancies 8,000 → 9,500", the reason is one click away.

**5. Explicit lifecycle, not a boolean.**

`exam_content_status` per exam × slot uses `state`: `missing → researching → draft → review → approved → published`, plus `stale` and `archived`. Also stores `source` (manual | extracted | ai_drafted), `last_verified_at`, `quality_flag`. This separates "never created" from "AI drafted, not reviewed".

## Phase 0 — Foundation engine (no AI for facts)

Admin screen `/admin/exambriefs/foundation`: completeness matrix (exams down, slots across), colour-coded by lifecycle state, filtered by priority tier. Click a cell to fill or review it.

Filling rules by slot kind — the cost control:

- **Structured** (dates, fee, vacancies, pattern, salary, cutoff, links): typed into `exam_facts` / `exam_important_dates` / `exam_resources` by extractors or by hand. No AI.
- **Knowledge** (preparation strategy, subject-wise approach, selection-process explainer): AI drafts once into `exam_hub_sections` at `draft`, human edits to `approved`, stored permanently. Never regenerated on view.
- **Utility** (syllabus tracker, PYQ bank, quiz, planner, countdown, eligibility checker): code, reusing the existing components in `src/pages/exambriefs`.

**Publish gate:** an exam flips to `published` and enters the sitemap only when all P0 required slots are in `approved`/`published`. Half-empty hubs never go live — that is the thin-content defence.

**Controlled rollout:** all 20 exams stay in the database, but only 5 are active build targets — SSC CGL, SSC CHSL, SSC GD, RRB NTPC, RRB Group D. Expand to the other 15 once the pipeline is proven end to end.

## Phase 1 — Update engine (watchers, still no AI)

- `exam_sources`: `exam_id`, official URL, strategy, selectors/regex, `last_hash`, `last_checked_at`, `priority`.
- One cron function `exam-source-watcher` over a priority queue (active targets hourly, tail daily): fetch → hash the meaningful DOM region → exit if unchanged. Most runs cost a fetch.
- On change: run the source's extractor → structured JSON + field-level diff + raw snippet into `exam_review_queue`.
- Extractors written for the 5 active targets first, then the next tier.

## Phase 2 — Review and deterministic publish

- Admin review screen: field-level diff (old → new), source snippet, approve / reject / edit.
- Approval writes into `exam_facts` / `exam_important_dates` / `exam_resources` / `exam_hub_sections`; hubs re-render from data — no page-generation step.
- On approval only: bump `last_verified_at`, regenerate the ExamBriefs sitemap entry, ping IndexNow/GSC via `notify-search-engines`.
- Internal links stay a read-time query over `exam_article_links` plus rules (same exam, newer, different content_type) — links never rot and cost nothing.

## Phase 3 — AI, capped and cached

Three touchpoints, each stored once:

1. Change summary — 100–150 words per approved update, per-exam toggle, skipped for trivial diffs.
2. FAQ block — 5 Q&As per exam, generated once, hand-edited after.
3. PYQ/OCR cleanup — existing `parse-exam-paper` / `ocr-exam-pages`, once per PDF.

Cheapest Flash-tier model, hard `max_tokens`, never on page render, never the source of a fact.

## Google-safety rules baked into the schema

- Facts come from extractors verified against the official URL; the model only phrases JSON it is given.
- Nothing is publicly reachable or sitemapped before a review row is approved.
- Incomplete exams stay unpublished; empty sections are hidden, never padded.
- Every hub cites its official notification URL and shows a visible "last verified" date.
- One hub per real exam, never per keyword permutation.
- Batch rollout (5 exams first) so the section grows like an edited site.

## Technical notes

- New tables only: `exam_blueprint_items`, `exam_content_status`, `exam_facts`, `exam_resources`, `exam_sources`, `exam_review_queue`. Each gets GRANTs, RLS (public read only on published rows, admin write), and `updated_at` triggers. No existing table is altered.
- `supabase/functions/_shared/ai-provider.ts` so provider/model is config, not code.
- A single cron function iterating a queue — adding exams never adds cron jobs.
- Rollback is dropping the new tables; existing schema and routes untouched.

## Build order

1. Blueprint + content-status + facts/resources tables; seed the SSC/RRB blueprint with priority tiers.
2. Admin completeness matrix with lifecycle states and priority filter (no AI).
3. Fill P0 slots for the 5 active target exams by hand/extractor; publish gate flips them live.
4. `exam_sources` + hash watcher + `exam_review_queue`, no AI — proves the pipeline.
5. Review screen with diff, approve, publish + sitemap ping.
6. AI summary and FAQ behind per-exam toggles with token caps.
7. Freshness automation: last-verified stamps, auto-`stale` marking, auto-archive of closed cycles, auto-promotion of the next cycle; then expand to the remaining 15 exams.
