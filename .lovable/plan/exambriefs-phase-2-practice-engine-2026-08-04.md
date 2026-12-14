# ExamBriefs Phase 2 — Practice Engine

Turns the ExamBriefs hubs from read-only pages into a practice surface: attempt questions online, get a scored result with weak-topic analysis, and always land on a next step. Same rule as Phase 1 — nothing existing is altered, all new work is additive and lazy-loaded.

## What already exists (verified)

- `exam_papers` (year, tier, file_url, questions_count, parsing_status) and `exam_questions` (question_text, option_a-d, correct_option, explanation, subject, topic, difficulty, `status` review gate) are populated tables with admin screens.
- `exam_attempts` (paper_id, score, correct/wrong/skipped, time_spent_seconds, is_completed) and `exam_user_answers` (attempt_id, question_id, selected_option, is_correct, time_spent_seconds) already exist — the attempt model does not need to be invented.
- `/exambriefs/:examSlug/papers` already lists papers; `/exambriefs/:examSlug/mock` is a placeholder.
- UPSC quiz player patterns exist in `src/pages/UPSCQuizPage.tsx` to copy.

## Step 1 — The Practice Engine

Not a "paper player" — one engine that runs every practice source, so nothing has to be redesigned when new sources arrive:

```text
Practice Engine
├── Full Paper
├── Section Test
├── Topic Test
├── Bookmarked Questions
├── Mistake Revision
└── (future) AI-generated tests
```

Routes under the existing ExamBriefs layout:

```text
/exambriefs/:examSlug/papers/:paperId          paper detail — download, stats, start practice
/exambriefs/:examSlug/practice/:attemptId      the practice engine (any mode)
/exambriefs/:examSlug/result/:attemptId        result + solutions screen
```

- Paper detail: PDF download, question count, subject/topic/difficulty breakdown computed from `exam_questions`, mode picker, and "Attempt Online" / "View Solutions".
- Engine: one question at a time, palette (answered / skipped / marked), timer, per-answer auto-save, resume. Only questions with `status = 'approved'` are served.
- Submit writes totals to `exam_attempts` and routes to the result screen.
- Anonymous users can practise in-memory; saving an attempt requires sign-in (prompt, not a wall).

### Attempt states

An attempt is explicitly one of: `created → in_progress → paused → submitted → reviewed`. Resume logic, history and later analytics all key off this instead of a single boolean. The state lives on the new `exam_attempt_meta` row, so `exam_attempts` is untouched.

## Step 2 — Result and solutions screen

The screen never ends at the score — it always leads back into the exam ecosystem:

1. Overall score — marks after negative marking, accuracy, correct/wrong/skipped
2. Time analysis — total time, average per question, slowest questions
3. Question review — every question with chosen option, correct option, and stored `explanation` / `shortcut` / `formula_used`; bookmark any question from here
4. Subject analysis — accuracy bars per subject
5. Weak topics — called out with counts
6. Recommended articles for those weak topics (via `exam_article_links`)
7. Recommended practice — topic test on the weakest topic, mistake revision, next unattempted paper
8. Continue learning — notification, eligibility, syllabus and salary links for this exam
9. Back to the exam hub

## Step 3 — Exam configuration (no hardcoded rules)

Different exams score differently, so nothing is hardcoded. A new `exam_settings` table keyed to `exam_master`:

`marks_per_question`, `negative_marking` (0.25 SSC/IBPS, 0.33 RRB/UPSC, 0 for others), `partial_marking`, `sections` (jsonb), `section_timer`, `shuffle_questions`, `shuffle_options`, `passing_marks`, `default_duration_minutes`.

The engine and result screen read these at load; an exam with no row falls back to safe defaults (1 mark, no negative marking, no shuffle). New table only — `exam_master` is not altered.

## Step 4 — Bookmarks and resume

- `exam_bookmarks` — new table scoped by `auth.uid()` (question or paper), star from the engine and from the question review.
- Resume: returning to a paper with an `in_progress` or `paused` attempt restores answers and elapsed time.
- Auto-save: each answer written to `exam_user_answers` on a debounce.
- Bookmarked questions are practisable as a mode through the same engine.

## Step 5 — Practice modes and progress

All five modes run through the one engine and one result screen; mode plus filters live on `exam_attempt_meta`:

`attempt_id, exam_id, mode, filters (jsonb), state, started_at, submitted_at, device, engine_version`

`engine_version` means scoring logic can change later without invalidating old attempts.

A lightweight `exam_progress` rollup (one row per user per exam) is written on submit so dashboards never recalculate from raw answers:

`user_id, exam_id, papers_attempted, questions_attempted, correct_answers, average_accuracy, weakest_topic, last_practiced_at, updated_at`

## Technical notes

- New hooks in `src/hooks/use-exam-practice.tsx` (papers, questions, settings, attempt lifecycle, answers, bookmarks, progress) alongside the existing `use-exams.tsx`.
- All new tables get GRANTs, RLS scoped by `auth.uid()`, and updated_at triggers. No existing table is altered.
- Engine state kept local with debounced writes so a slow network never blocks answering.
- Practice and result routes are `noindex, follow`; only paper detail pages are indexable and get added to `api/exambriefs-sitemap.xml.js`. Attempt URLs never enter a sitemap.
- All new routes lazy-loaded — the main bundle is unchanged.
- No ad units on practice or result screens in this pass.

## Not in this pass

AI explanations and the AI tutor, leaderboards, percentile ranking, study streaks, gamification, daily challenges, flashcards, the student dashboard, mock tests, and the PDF → OCR ingestion pipeline.

## Execution order

1. Paper detail → engine → submit (exam configuration in place from the start, since scoring depends on it)
2. Result page + solution review
3. Resume, auto-save, bookmarks
4. Weak-topic analysis, recommendations, continue-learning, practice modes, `exam_progress` rollup

## Success criteria

Open an exam hub → open a previous year paper → Attempt Online → answer questions → leave the page → return and resume → submit → view results → review every question with explanations → jump directly to another paper. When that runs end to end, Phase 2 is done.

## Roadmap after this

Phase 2.5 — Student Experience: dashboard over `exam_progress`, continue-learning widgets, recently attempted papers, bookmarked questions, practice history, daily practice. Retention work lands before automation, because by then there are real users attempting papers. Phase 3 (automation) and Phase 4 (AI and monetization) follow.
