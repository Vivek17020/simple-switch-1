# ExamBriefs — a preparation ecosystem at /exambriefs

Built the same way UPSCBriefs and Web3forIndia already are: a dedicated route with its own layout, navbar, footer and design theme, mounted inside the existing app. News stays the primary content on TheBulletinBriefs; nothing about existing article URLs, the news homepage layout or the news sitemaps changes.

## What already exists (verified)

- `/upscbriefs` and `/web3forindia` each mount a layout route with nested child routes (`src/layouts/UPSCLayout.tsx`, `Web3Layout.tsx`) — ExamBriefs copies this pattern exactly.
- `exam_list` already holds exams (name, category, slug, logo, description). `exam_papers` holds year-wise PDFs with parsing status; `exam_questions` holds parsed MCQs with subject/topic/difficulty/explanation and a `status` review field. Admin screens exist for all three.
- `admit_cards` exists as its own table with slug/exam_name/download_link.
- `articles` has no exam link and no content-type field yet — that is the key gap.

So this is less "build from scratch" and more "add a central exam identity, connect existing content to it, and put a hub in front of it."

## Phase 1 — Foundation (zero-risk, fully additive)

Hard rule for this phase: **no existing table is altered, renamed, or backfilled. No existing column, policy, trigger, route, or sitemap is touched.** Everything ExamBriefs needs lives in new tables that reference existing ones by id only.

**Database — all new tables, no ALTERs**

- `exam_master` — a new standalone table (does not replace or modify `exam_list`): `slug, exam_name, category, organization, exam_level, official_url, frequency, mode, duration_minutes, negative_marking, total_marks, subjects (text[]), logo_url, short_description, theme_color, priority, status, seo_title, seo_description`. `exam_list` keeps working exactly as today; an optional nullable `legacy_exam_list_id` column on `exam_master` records the pairing without changing `exam_list` itself. Seeding `exam_master` is an insert-only step and can start with a handful of exams.
- `exam_article_links` — the join table that replaces the idea of adding `exam_id`/`content_type` to `articles`: `exam_id (FK exam_master), article_id (uuid, references articles by id), content_type (notification | result | answer_key | cutoff | admit_card | syllabus | news), display_order`. `articles` is never altered, so unlinked articles are provably unaffected and the link can be dropped by deleting rows in one table.
- `exam_hub_sections` — per-exam editorial blocks (eligibility, syllabus, exam pattern, salary, cutoff, books, FAQs) with `section_key`, rich content, display order, published flag.
- `exam_important_dates` — label, date, status (upcoming/live/closed).
- `exam_analytics` — daily per-exam counters: views, mock attempts, avg score, most-failed topic.
- Papers and admit cards are read through their existing tables; if a mapping is needed it goes in a small `exam_paper_links` / `exam_admit_card_links` join table, never a new column on the existing table.

Every new table gets GRANTs, RLS (public read on published rows, admin write) and updated_at triggers. Rollback is a `DROP TABLE` of the new tables — the existing schema is byte-identical either way.


**Routes** (all lazy-loaded, nested under an `ExamBriefsLayout`)

```text
/exambriefs                     hub index — exam categories + featured exams
/exambriefs/category/:slug      SSC, Banking, Railway, Teaching, Defence, State PSC
/exambriefs/:examSlug           the exam hub page
/exambriefs/:examSlug/papers    previous year papers
/exambriefs/:examSlug/mock      mock test list
```

**Exam hub page** — status banner, important dates timeline, tabbed/sectioned content (eligibility, syllabus, pattern, salary, cutoff, books, FAQs), and auto-pulled article lists grouped by `content_type` (notification / result / answer key / admit card / news). Articles are linked, never duplicated; the hub carries no copied article body.

**Internal linking engine** — a `<ContinueYourPreparation />` block that renders on an article page only when a row exists in `exam_article_links` for that article id, linking to the hub, papers, mock tests, syllabus and salary. The existing article page keeps its current markup; the block is a single additive component that renders nothing (no layout shift, no extra query cost beyond one lookup) when no link exists. Hub-side article lists are queried live through the join table, so linking is automatic in both directions.

**Homepage** — one new "Explore ExamBriefs" strip below the existing sections with the seven category tiles. No redesign of the news homepage; existing sections and order stay.

**SEO** — `/exambriefs/*` gets its own sitemap (`api/exambriefs-sitemap.xml.js`) registered in the sitemap index, self-referencing canonicals, and BreadcrumbList + FAQPage schema on hub pages. News/UPSC/Web3 sitemaps are not touched.

## Phase 2 — Engagement

- Previous-year papers page per exam: Download PDF / Attempt Online / Solutions / AI explanation, with difficulty and topic breakdown — built on the existing `exam_papers` + `exam_questions` tables.
- PDF upload → OCR → question detection → duplicate detection → AI cleanup → **review queue** → publish. `exam_questions.status` already models the review gate; nothing auto-publishes.
- Mock test player and result screen, reusing the UPSC quiz-player patterns.
- Student account surface: dashboard, bookmarks, attempt history, exam preferences, daily practice, achievements — mirrors the existing UPSC progress/bookmark/streak tables, new `exam_*` equivalents scoped by `auth.uid()`.
- Post-result flow: weak topics → recommended articles → recommended PYQs → recommended mock.

## Phase 3 — Automation

- `exam_sources` registry (official URL, selector/strategy, last hash).
- 30-minute cron → watcher edge function → change detection → structured extractor producing **JSON first** (dates, fees, vacancies, eligibility) → AI writes only the prose summary over that JSON → row lands in `exam_review_queue` → human approves → publish + sitemap ping.
- Facts never come from the model; the model never sees a publish path without review.

**AI provider abstraction** — a single `supabase/functions/_shared/ai-provider.ts` exposing `generateText()`, `vision()`, `ocr()`, `embeddings()`, `chat()`. Provider (Lovable Gateway, OpenRouter, Gemini, OpenAI, Claude, Groq, Ollama) and model are read from an `ai_provider_config` table plus secrets, so switching is configuration, not code. Existing edge functions keep working; new ExamBriefs functions use only this interface.

## Phase 4 — Monetization

AI study assistant, performance dashboard, personalised recommendations, email digests, weekly study plans, premium tier with usage limits on the existing subscription/payment plumbing, and an admin analytics dashboard over `exam_analytics`.

## AdSense and authority safety

- No existing table is altered and no existing row is updated in Phase 1 — the change set is new tables plus new files only.
- No existing URL changes, no redirects, no canonical changes on current articles.
- Article ↔ exam association lives in a separate join table, so an article with no link behaves exactly as it does today, and unlinking is a row delete.
- Hubs are aggregation pages with unique editorial sections, not scraped or duplicated article text.
- No new ad units in this work; ExamBriefs pages ship unmonetized until the section has real traffic and reviewed content.
- Everything auto-generated passes a review queue before it is publicly reachable or sitemapped.
- All routes lazy-loaded, so the main bundle and Core Web Vitals are unaffected.
- Rollback path: drop the new tables and remove the new routes — the pre-existing app and schema return to their current state with nothing to undo.

## Suggested execution order

Phase 1 ships as one reviewable unit (migration of new tables → layout/navbar/footer → hub pages → linking engine → homepage strip → sitemap). Phases 2–4 follow as separate passes so each can be verified in production before the next lands.

## On backfilling

No bulk backfill in Phase 1. Article ↔ exam links start empty and are added deliberately (admin-side or a reviewable proposed-mapping script run later), so nothing is mass-written against existing content.
