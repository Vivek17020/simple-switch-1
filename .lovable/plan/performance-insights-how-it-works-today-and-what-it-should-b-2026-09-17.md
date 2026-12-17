# Performance Insights: how it works today, and what it should become

## What I checked

- The "Generate AI Recommendations" button loads the full article catalogue (up to 5,000 rows, with Search Console numbers), then sends it with trending / low-CTR / page-2 query lists to the AI.
- The last stored result (12 Sep) contains 5 new article ideas, 3 update suggestions and 1 title rewrite, each with a suggested publish time in IST and a reason. So the generator is working, not broken.
- Two rough edges found in that stored result: only 1 of the 3 requested title rewrites survived (the "already implemented" filter drops items silently), and one suggested publish date was in the past relative to when it was viewed.

## How it works today

1. Pick a window (24h / 48h / 7d / 28d).
2. Search Console data loads: overview, trending queries, top pages, low CTR, positions 8-20, indexing sample.
3. On button click: one big AI call returns three lists — new ideas, articles to update, title rewrites — each with timing.
4. Anything you tick as "implemented" is excluded from future runs.
5. Results are cached, but the button always forces a fresh (paid) run.

## How it should work

The AI should never be the source of numbers. The app should compute the diagnosis, and the AI should only sequence it and write the copy. Concretely:

### 1. One verdict at the top
Site mode (indexing / discovery / ranking / CTR / decay / growth) already exists in the diagnostics layer and in the banner. The recommendation call should receive that verdict and only produce actions matching it — no "write 5 new articles" while 300 pages sit unindexed.

### 2. A 14-day plan instead of three flat lists
Day-by-day items, each with: action, reason, the evidence rows it came from, expected impact, effort, priority, and a check-back date. Days may be update / internal-link / indexing / technical / measurement days — not forced daily publishing.

### 3. Evidence attached to every claim
Each item carries the actual metric rows behind it, so nothing in the output is an unverifiable number.

### 4. Did it work?
When you tick "implemented", snapshot the page's current clicks / impressions / CTR / position. A daily job re-reads the same page 14 and 28 days later and labels it Worked / No change / Declined / Too little data. A "What we tried" card shows the record.

### 5. Topic clusters
Group pages into clusters from the category tree and slug prefixes, so internal-link suggestions stay inside a cluster and cluster-level wins/losses feed back into scoring.

### 6. Smaller fixes
- Show how many suggestions were dropped as already-implemented instead of silently shrinking the list.
- Never emit a publish time in the past; re-slot on read.
- Allow a cheap "show last result" alongside the paid regenerate.
- Show a "last updated" timestamp on every card.

## Build order

1. Fixes in section 6 (small, immediate).
2. Mode-specific prompt + 14-day plan card with evidence.
3. Topic clusters card and cluster-scoped internal-link suggestions.
4. Measurement loop + "What we tried" card.

## Technical notes

- Extend `gsc-ai-recommendations` with a `plan` task: mode verdict + pre-computed evidence bundle in, strict JSON 14-day plan out; keep the existing `strategy` and `per-article` tasks working.
- Mode verdict and evidence come from `src/lib/seo-diagnostics.ts` (already written) via `gsc-performance`.
- Measurement uses the before/after columns already added to `gsc_implemented_recommendations`; new daily-cron function `gsc-measure-outcomes`.
- Clusters use the existing `seo_topic_clusters` table.
- New UI under `src/components/admin/insights/`; no public pages, URLs, sitemaps or article content change.
