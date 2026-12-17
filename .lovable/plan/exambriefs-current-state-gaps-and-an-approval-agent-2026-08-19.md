# ExamBriefs: current state, gaps, and an approval agent

## What exists today (verified)

Frontend and practice engine are real and working:

- Public hubs: `/exambriefs` home, category pages, exam hub, papers, practice, mock, result, dashboard.
- Workspace features: bookmarks, daily mix, goals, streak/activity, funnel events, article-to-exam links.
- Admin: `/admin/exambriefs` (article links, mock tests, PDF extract + question review, daily mix config, analytics) and `/admin/exambriefs/foundation` (completeness matrix over blueprint slots).

Data layer from the Phase 0/1 migration exists, but is almost entirely empty:

| Table | Rows |
|---|---|
| exam_master | 20 (0 published) |
| exam_blueprint_items | 22 |
| exam_sources | 5 (SSC x3, RRB x2, all `hash`, never checked) |
| exam_content_status | 0 |
| exam_facts / exam_important_dates / exam_resources / exam_hub_sections | 0 |
| exam_review_queue | 0 |
| exam_papers / exam_questions / exam_article_links | 1 / 100 / 6 |

## The blocking gaps

1. **No `exam-source-watcher` function exists.** The cron scheduled for every 6 hours will POST to a non-existent endpoint and fail silently forever. Nothing is watching anything today.
2. **No review UI.** `exam_review_queue` has no screen, so even if the watcher ran, nothing could be approved.
3. **No writer.** Approving a queue row must write into facts/dates/resources/sections; that code does not exist.
4. **Hubs read `exam_hub_sections` and `exam_important_dates` only** — `exam_facts` and `exam_resources` are never rendered, so filling them would change nothing on the page.
5. **Zero content, zero published exams.** Every hub is an empty shell; the publish gate has nothing to pass.

## What to build

### 1. Watcher (makes the cron real)

`exam-source-watcher` edge function: pull active sources by priority, respect `check_interval_minutes`, fetch, normalise and hash the meaningful region, exit on unchanged. On change: run the source's extractor, write a field-level diff row into `exam_review_queue`, stamp `last_hash` / `last_checked_at` / `last_changed_at` / `last_error`. Bounded batch (`limit`), single-flight lock, per-run cap, and a pause flag so a repeated failure parks the job instead of hammering SSC.

### 2. Extractors and the fact writer

Deterministic extractors for the 5 active exams (SSC notice board, RRB notice pages) producing typed JSON for dates, fee, vacancies, eligibility, links. An `approve` path that writes the approved payload into `exam_facts` / `exam_important_dates` / `exam_resources` / `exam_hub_sections`, sets `exam_content_status` to `approved`, stamps provenance (`source_url`, `retrieved_at`, `source_snippet`, `approved_by`), and pings `notify-search-engines` + sitemap only on approval.

### 3. Review console

New admin tab `/admin/exambriefs/review`: queue grouped by exam, field-level old-to-new diff, source snippet with the official URL, and Approve / Edit-and-approve / Reject with a note. Bulk approve for low-risk fields (dates), forced single review for high-risk ones (fee, eligibility, vacancies).

### 4. Render facts and resources on the hub

Extend the exam hub to render `exam_facts` (fee, eligibility, age, vacancies, salary, pattern) and `exam_resources` (notification PDF, apply portal, syllabus), each with a visible "last verified" date and a citation to the official URL. Empty slots stay hidden — never padded.

### 5. Publish gate and freshness

Flip an exam to `published` only when all P0 required slots are `approved`/`published`. A daily freshness pass marks slots `stale` past their verification window, auto-archives closed cycles, and promotes the next cycle.

## The ExamBriefs Curator agent

A server-side AI SDK agent (Lovable AI Gateway, cheap Flash-tier, hard token cap) that behaves like a careful content-operations team, not an AI writer. It never invents facts; it only reasons over extractor JSON and approved human input. Rather than one giant "manage ExamBriefs" prompt, it runs a **prompt suite**: one permanent system prompt plus a narrow task prompt per job.

### Permanent system prompt (the brain)

Encodes, verbatim in the codebase as a versioned constant:

- **Core principle**: facts come only from structured extractor output or explicitly approved human input. Never invent, infer, estimate, or hallucinate exam facts.
- **Source of truth**: the nine exam tables, listed explicitly.
- **Source priority**: official authority > official notification/PDF > official portal > approved ExamBriefs data > human-provided > AI text. AI text is never a factual source.
- **Fact rule**: fact absent from extractor JSON → do not create it. Ambiguous → human review. Two official sources conflict → never resolve silently, raise a material review item explaining the conflict.
- **Content rule**: structured information over prose; no motivational filler, no keyword variants, no duplicate or thin pages. Every decision must be explainable from the blueprint, the source data, the queue diff, or an explicit human instruction.
- **High-risk fields**: eligibility, age limit, qualification, vacancies, application fee — always human-approved regardless of mode.
- **Auto-approval allowlist**: Autonomous mode may auto-approve only explicitly allowlisted low-risk fields. Initial allowlist: whitespace/formatting normalisation, duplicate removal, verified equivalent official URL normalisation, non-semantic metadata. Exam dates are NOT auto-approved during the initial rollout — they may be classified routine, but approval stays human-controlled until the extractor proves itself through a validation period. All factual exam fields remain human-approved by default.
- **Source freshness**: before approving, check source URL, `retrieved_at`, publication/notification date where available, whether the source is still accessible, and whether the content belongs to the current exam cycle. Outdated, archived, superseded or previous-cycle sources → human_review. Never overwrite current-cycle data with older-cycle information just because it came from an official domain.
- **Exam cycle rule**: every factual update is bound to a cycle. Identify the target cycle, compare with the active cycle, never overwrite a current-cycle fact with a previous-cycle value, create/update a new cycle rather than mutating historical data, preserve previous-cycle values, and send to human review when the cycle cannot be determined confidently. Historical exam data is immutable unless an administrator edits it explicitly.
- **DO-NOTHING rule**: doing nothing is a valid successful outcome. Unchanged source → nothing. Unverifiable change → nothing plus human review. No authoritative source → no content. Duplicate or thin result → nothing. Never act merely because the queue has an item.
- **Content quality gate**: before any new public resource, it must answer what unique student problem it solves, why it is a separate page, which authoritative source backs its claims, what it connects to, and what utility it adds. Unanswerable → do not create the page.

### Task prompts

1. **Triage** — returns `classification` (trivial | routine | material), `confidence` 0.00–1.00, `risk`, `recommended_action` (auto_approve | human_review | reject) and a reason of at most three sentences. Confidence below the threshold, non-authoritative source, a stale/superseded/previous-cycle source, an undeterminable cycle, a field outside the auto-approval allowlist, or values that cannot be compared unambiguously all force `human_review`. Routine never implies auto-approve — only allowlisted fields can auto-approve. Small numeric deltas never make something routine. Threshold starts conservative at 0.95.
2. **Knowledge draft** — takes exam, slot, approved facts, official sources, existing resources and blueprint requirements; must first list facts available, facts missing, related resources and claims needing verification. Only supplied facts for exam-specific claims; no invented cutoffs, difficulty levels, timelines or success rates; no repetition of the structured fact tables; links only to existing approved resources; never mentions AI authorship. Output stays in `draft`.
3. **Internal links** — AI suggests, deterministic code inserts. Returns `source_page`, `destination_page`, `anchor_text`, `reason`, `confidence` for published, same-exam, genuinely related destinations only; max three contextual links per 500 words, no repeated destinations, never to drafts. Insertion is handled by the existing `auto-insert-internal-links`.
4. **Gap analysis** — reads the foundation matrix and ranks the highest-value missing slots (P0 > P1 > P2; then student usefulness, factual stability, source availability, utility potential, internal-link value). Returns exam, slot, priority, kind, reason, required_source, estimated_effort, dependencies, recommended_action. Never recommends a slot just because the blueprint lists it; recommends structured data or a utility over an article whenever either can fulfil the slot; leaves slots pending when no authoritative source exists.
5. **Change summary** — max 100 words from approved old/new values only: what changed, previous value, new value, what candidates should check. No speculation, no advice, returns null for trivial changes.

### Operating modes

- **Foundation mode** (now): build the minimum useful foundation per exam, P0 first, never optimise for article count. Per slot: can structured data fulfil it → populate; knowledge required → draft; utility appropriate → build/reuse the utility; verify provenance; send for approval; update completeness only after approval. A draft never marks a slot complete.
- **Maintenance mode** (after the first 5 exams are live): freshness and improvement — official changes, stale facts, broken resources, missing internal links, real content gaps, utility improvements. No continuous article generation.

### Autonomy and guardrails

Per-exam autonomy dial: **Off** (queue only), **Assisted** (agent triages, human approves — the default), **Autonomous** (agent approves low-risk above threshold; material always human). Guardrails: batch caps, single-flight lock, pause-and-probe on gateway 402/403, halt-and-notify on repeated failures, and a full audit trail of every decision (input diff, verdict, confidence, action, prompt version) — every auto-approval reversible from the review console.

## Build order

1. `exam-source-watcher` + hash checks for the 5 sources (no AI) — makes the existing cron do work.
2. Extractors + approval writer + review console with diffs.
3. Render facts/resources on the hub, with verified dates and citations.
4. Publish gate flips the 5 target exams live.
5. Curator agent prompt suite (system prompt + triage) in Assisted mode, with audit log and autonomy dial.
5b. Remaining task prompts: gap analysis, knowledge draft, link suggestions, change summary.
6. Freshness automation, then expand to the remaining 15 exams.

## Technical notes

- New tables: `exam_agent_runs` (audit log with prompt version, lease/lock, pause state) and per-exam `automation_mode` + `operating_mode` + `confidence_threshold` in a settings row; each with GRANTs and admin-only RLS.
- Prompts live as versioned constants in a single `_shared/curator-prompts.ts` so wording changes are reviewable and every run records the version it used.
- Watcher and agent are bounded, idempotent, single-flight; the cron entry point reads the pause row first.
- No existing table is altered; rollback is disabling the cron and dropping the new tables.
