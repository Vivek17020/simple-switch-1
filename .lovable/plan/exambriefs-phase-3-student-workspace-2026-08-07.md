# ExamBriefs Phase 3 — Student Workspace

Phase 3 turns the practice engine into a personalised preparation account. The goal is retention: a signed-in student opens one page and immediately knows *what to do now* — continue where they left off, hit today's goal, and see the latest notifications for the exams they are preparing for.

Push notifications, email reminders and weekly digests are explicitly **out of scope** and move to Phase 5.

## Current state (verified)

- `exam_attempts`, `exam_attempt_meta`, `exam_user_answers`, `exam_progress`, `exam_bookmarks`, `exam_master`, `exam_papers`, `exam_questions`, `exam_settings` all exist with RLS and grants.
- `exam_attempt_meta.mode` is plain `text` with **no CHECK constraint** — adding `daily_mix` needs no migration.
- `exam_important_dates` exists (`exam_id`, `label`, `event_date`, `date_text`, `status`, `display_order`) — this backs the Exam Timeline widget.
- `exam_article_links` exists (`exam_id`, `article_id`, `content_type`, `display_order`) — this backs the Latest Notifications widget, connecting news content to exam hubs.
- `useSubmitAttempt()` already rolls up into `exam_progress`; `usePracticePool()` already supports `bookmarks` and `mistakes`.
- `user_preferences` exists but is news-oriented (`preferred_categories`, `preferred_tags`) — it has **no exam preference field**, so exam preferences need their own storage.
- There is no student dashboard route and no ExamBriefs analytics view yet.

## The core idea

The dashboard is not a statistics page. It is a workspace, and the news content already on the site is the differentiator: a student never has to leave ExamBriefs to check whether their result or admit card is out.

```text
Good evening, Nikhil
Continue SSC CGL Tier I 2025  ->  resume
Today's goal: 12 / 30 questions
SSC CGL notification updated today
SSC CHSL result released
```

## Widget order (top to bottom)

Built as independent widget components so the page stays composable and each one can be empty-stated on its own.

1. **Continue Learning** — the single most important action: resume an unfinished attempt, or start the next recommended thing.
2. **Today's Goal** — questions today, practice minutes today, target accuracy, with a Continue Practice CTA.
3. **Daily Practice** — start today's generated mix.
4. **Upcoming Exam Timeline** — per preferred exam, the stage ladder from `exam_important_dates`.
5. **Latest Notifications** — news content for the student's exams via `exam_article_links`.
6. **Recommended Articles** — from linked exam content the student has not read.
7. **Resume Attempt** — any other in-progress attempts.
8. **Performance** — accuracy, papers attempted, questions attempted, streak.
9. **Weak Topics** — top 3, each with one-click topic practice.
10. **Recent Attempts** — last 10 completed, each linking to its result.
11. **Bookmarks** — recent bookmarked questions + start bookmarked practice.
12. **My Exams** — per-exam progress rows from `exam_progress`.
13. **Achievements** — simple milestone badges (first attempt, 100 questions, 7-day streak, 80% accuracy).

Guests see the page shell with a sign-in CTA instead of personal widgets.

## 1. Exam preference

On first visit to the workspace, ask "What are you preparing for?" with a multi-select of active `exam_master` rows (SSC CGL, CHSL, GD, IBPS PO, Clerk, RRB NTPC, Group D, CTET, NDA, UPSC, …).

Stored in a new table `exam_user_preferences` (`user_id`, `exam_id`, `priority`, `is_primary`), one row per selected exam, owner-scoped RLS. This drives the timeline, notifications, recommended articles and daily mix. Editable any time from the workspace.

## 2. Today's Goal

New table `exam_daily_goals` holds the per-user target (`questions_target` default 30, `minutes_target` default 60, `accuracy_target` default 80) and `exam_daily_activity` holds the per-day rollup (`user_id`, `activity_date`, `questions_answered`, `minutes_practised`, `correct_answers`).

The activity row is upserted on attempt submit inside the existing `useSubmitAttempt()` flow — no trigger, no cron, no recomputation from raw answers. Streak is derived from consecutive `activity_date` rows.

## 3. Daily Mix — configurable, not fixed

The generator is driven by configuration, not hardcoded ratios, so the logic never has to be rewritten.

Config lives in a new `exam_daily_mix_config` table, admin-editable, with a single active default row:

```text
total_questions        10
weak_topics_weight     5
mistakes_weight        3
bookmarks_weight       2
random_revision_weight 0
```

Generator behaviour:

- Buckets are filled in weight order: weak topics, mistakes, bookmarks, random revision.
- Any bucket that comes up short spills its remainder into the next available bucket.
- If everything is short, random revision from the student's preferred exams fills the gap.
- The result is capped at `total_questions` and returned as a normal question pool — the player needs no special handling.
- Mode is recorded as `daily_mix` in `exam_attempt_meta.mode` (no constraint to widen).

**No AI is involved.** The mix is computed entirely from `exam_progress`, `exam_attempts`, `exam_user_answers`, `exam_bookmarks` and `exam_questions`.

## 4. Exam Timeline

For each preferred exam, render the stage ladder from `exam_important_dates`:

```text
SSC CGL
  Registration   done
  Admit Card     in 10 days
  Exam           in 32 days
  Answer Key     pending
  Result         pending
```

Relative day counts are computed client-side from `event_date`; `date_text` is used when no exact date exists. Stages with `status = 'closed'` render as done.

## 5. Latest Notifications & Recommended Articles

Queried through `exam_article_links` joined to `articles`, filtered to the student's preferred exams:

- **Latest Notifications** — the newest linked articles grouped by `content_type` (notification, result, answer_key, admit_card, cutoff).
- **Recommended Articles** — linked exam content the student has not opened, using the existing reading-history table.

This is read-only aggregation of already-published content; no article is duplicated and no new article surface is created.

## 6. Recommendations

Three cards on the workspace and on the result page, all computed from existing tables:

1. **Next paper** — earliest published paper of the exam the student has not attempted.
2. **Topic to revise** — weakest topic across attempts for that exam.
3. **Mistake revision** — the paper with the most wrong answers not yet re-attempted.

## 7. Progress share card

On the result page, a client-rendered summary card ("I scored 67% on SSC CGL Tier I 2025") the student can screenshot or download as PNG. No social API integration.

## 8. Admin analytics — including the Article → Practice funnel

A new analytics tab on `AdminExamBriefs`, read-only, no charts library needed.

**Engagement**
- Daily active students, weekly returning users
- Total attempts today / this week / this month
- Average questions solved per user
- Completion rate (completed / started attempts)
- Bookmarked questions count

**Content**
- Most attempted exams, most attempted papers
- Most clicked hub
- Top weak topics across all users (content-gap signal for editors)
- Top articles driving practice
- Highest exit page

**Funnel** — the piece that tells you which news content actually converts readers into students:

```text
Article -> Exam Hub -> Papers -> Practice -> Result -> Dashboard -> Return
```

Tracking this needs event data that does not exist yet, so Phase 3 adds a single lightweight table `exam_funnel_events` (`user_id` nullable, `session_id`, `step`, `exam_id`, `article_id`, `paper_id`, `created_at`). Events are emitted from the existing ExamBriefs pages on view/click only — no third-party tracker, no PII beyond the already-authenticated user id, and anonymous sessions use a random client-side session id. The admin tab renders step-to-step conversion rates and the top converting articles.

## Database work

New tables only — no existing table is altered:

- `exam_user_preferences`
- `exam_daily_goals`
- `exam_daily_activity`
- `exam_daily_mix_config`
- `exam_funnel_events`

Each gets GRANTs, owner-scoped RLS (admin read for the config and funnel tables), and `updated_at` triggers. `exam_attempt_meta.mode` needs no change.

## Build order

1. Migration for the five new tables.
2. `useExamWorkspace()` hook aggregating progress, attempts, goals, activity, bookmarks and weak topics.
3. `ExamWorkspacePage.tsx` at `/exambriefs/dashboard` with the widget shell and empty states.
4. Exam preference picker + storage.
5. Today's Goal widget and activity rollup inside `useSubmitAttempt()`.
6. Configurable daily-mix generator in `usePracticePool()` + `daily_mix` mode.
7. Timeline, Latest Notifications and Recommended Articles widgets.
8. Recommendations on workspace and result page; progress share card.
9. Funnel event emission on ExamBriefs pages.
10. Admin analytics tab, including funnel and daily-mix config editor.
11. Achievements widget.
12. Mobile pass at 375px, typecheck, verify with real attempt data.

## Exit criteria

- `/exambriefs/dashboard` renders for authenticated users with the widget order above.
- Exam preference is captured on first visit and drives timeline, notifications and daily mix.
- Today's Goal tracks questions, minutes and accuracy against configurable targets.
- Daily Mix is fully configurable from admin and fills short buckets correctly.
- Resume works from the workspace for any unfinished attempt.
- Timeline and notifications render real data for at least one exam.
- Admin analytics shows engagement, content and funnel metrics.
- Mobile verified at 375px.
- All new routes are `noindex, nofollow` and ad-free.

## Safety notes

- No existing table is altered; Phase 3 is new tables plus new files.
- All new pages are `lazy()`-loaded; the main bundle is unchanged.
- Workspace, practice and result pages stay `noindex, nofollow` and carry no ad units.
- Funnel events store no PII beyond the authenticated user id and a random session id.
- Rollback is dropping the five new tables and removing the route.

## After Phase 3

- **Phase 4** — AI/automation layer: source watchers for exam notifications, structured extraction, review queue, AI-written summaries over verified JSON.
- **Phase 5** — Notifications: OneSignal push, email reminders, weekly digest. Deferred until there is a meaningful active-user base.
