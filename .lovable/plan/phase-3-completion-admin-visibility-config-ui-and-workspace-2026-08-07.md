# Phase 3 Completion — Admin Visibility, Config UI and Workspace Polish

Finishes the remaining 5–10% of Phase 3: admin can see what students are doing, tune the Daily Mix without SQL, and the student workspace handles empty data and mobile properly.

## 1. Admin: ExamBriefs Analytics tab

New tab in the existing ExamBriefs admin page ("Exams", "Question review", + "Analytics").

Today's KPI row:
- Students active, practice sessions, questions solved, average accuracy
- Most practised exam, most practised topic

Date range switcher: Today / 7 days / 30 days.

### Content Performance section

Instead of a single "most read article", a table-driven section answering "which content creates practising students":
- Top articles by views
- Top articles driving practice (article → practice start)
- Top exam hubs
- Top previous papers
- Highest practice conversion
- Highest returning users

### Revenue Readiness panel

A compact metrics block: registered users, returning users (7 days), practice sessions per user, average session length, article → practice %, practice → return %, returning student %.

## 2. Admin: Daily Mix config UI

New "Daily Mix" tab that edits the stored config: weak topics, mistakes, bookmarks, random revision weights (shown as percentages of their sum), plus questions per session. Save writes back to the config row — no SQL ever needed.

Structural fix you flagged: the config table currently has no exam scoping. A small additive migration adds a nullable `exam_id` so per-exam overrides (SSC vs Banking vs Railway) are possible later; the Daily Mix builder resolves exam-specific config first and falls back to the global row. Admin UI ships with the global row plus an optional "add override for exam" control.

## 3. Interactive funnel

Inside the Analytics tab: a vertical funnel — News article → Exam hub → Papers → Practice start → Practice submit → Result → Dashboard → Returned next day — with counts and step-to-step conversion percentages, over the selected range.

Every stage is clickable and opens a breakdown for that stage: top exams, top articles, top hubs, top papers and conversion source for the users who reached it.

"Returned tomorrow" is derived from users with events on day N and day N+1.

## 4. Prioritised "Next up" queue (student dashboard)

Replaces the three independent recommendation cards at the top with one score-ranked queue. Each candidate is produced by a small generator with a priority score, then everything is sorted by score:

```text
Incomplete paper      100
Exam tomorrow          95
New notification       90
Weak topic             80
Daily mix              70
Bookmarks              60
Latest paper           50
```

Adding AI recommendations, flashcards, mock tests or premium courses later means registering a new generator — the ranking engine is unchanged.

Each row links straight to the action. Daily Mix and Goal cards stay where they are below it.



## 5. Personalised updates card

Header changes from generic to "Because you're preparing for SSC CGL", grouped by your primary exam, falling back to general exam updates when no preference is set.

## 6. Goal completion celebration

When the daily questions target is reached, the goal card shows a "Daily goal completed · +1 day streak" state with a brief confetti/scale animation, shown once per day.

## 7. Empty states

Friendly, action-oriented empty states for: no attempts, no bookmarks, no weak topics, no timeline entries, no updates — each with the single next action as a button.

## 8. Mobile pass at 375px

Verify and fix dashboard cards, goal rings, timeline, sidebar stacking and practice cards with a browser check at 375px.

## 9. Performance: one parallel workspace hook

Replace the current per-card sequential queries with a single `useWorkspaceData` hook that fires preferences, goals, activity, attempts, timeline, updates and bookmarks in parallel and feeds every card from that one cached result.

## 10. CSV export (included, small)

Export button in the Analytics tab producing a CSV of daily active users, sessions, questions solved, accuracy and funnel conversions for the selected range.

## Technical notes

- Migration: `ALTER TABLE public.exam_daily_mix_config ADD COLUMN exam_id uuid REFERENCES public.exam_master(id) ON DELETE CASCADE` (nullable = global) plus a partial unique index for one active global row; admin write policy via existing `is_admin()`. Additive only.
- Admin analytics read `exam_funnel_events`, `exam_daily_activity`, `exam_attempts`, `exam_user_answers`; aggregation done in SQL-side filters + client rollup, all queries run in parallel via React Query.
- Admin analytics require admin-only read policies on `exam_daily_activity` and `exam_funnel_events`; added in the same migration if not already present.
- New files: `src/components/admin/exambriefs/AnalyticsTab.tsx`, `DailyMixConfigTab.tsx`, `FunnelChart.tsx`; `src/components/exambriefs/workspace/NextUpQueue.tsx`, `EmptyState.tsx`; `src/hooks/use-exam-admin-analytics.ts`, extension of `use-exam-workspace.ts`.
- No changes to practice, scoring or existing article/SEO code paths.
