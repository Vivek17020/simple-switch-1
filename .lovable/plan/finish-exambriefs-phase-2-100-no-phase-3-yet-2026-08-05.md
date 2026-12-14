# Finish ExamBriefs Phase 2 — 100%, no Phase 3 yet

Phase 3 does not start in this pass. Phase 2 closes completely, against explicit exit criteria, and Phase 3 is redefined as the Student Dashboard (progress, history, recommendations, daily practice) for later.

## Where things actually stand (verified)

- Engine files exist: `src/lib/exam-scoring.ts`, `src/hooks/use-exam-practice.tsx`, `src/lib/exam-guest-attempt.tsx`, `ExamPaperDetailPage.tsx`, `ExamPracticePage.tsx`. Paper-detail and practice routes are registered.
- **The result screen does not exist.** The player navigates to `/exambriefs/:examSlug/result/:attemptId`, which has no page and no route — submitting an attempt dead-ends.
- **The papers list never links to a paper.** `ExamPapersPage` renders only a PDF download link, so there is no path from a hub into the engine.
- Practice modes other than full paper have hooks (`usePracticePool`) but no UI entry point.
- Database counts today: `exam_master` 0, `exam_papers` 0, `exam_questions` 0, `exam_settings` 0, `exam_attempts` 0. `exam_list` has 15 exams. Every ExamBriefs page renders empty.
- `exam_papers` has an admin screen (`AdminExamPapers`); `exam_master` and `exam_settings` have none.

## Complete the navigation chain

```text
Hub -> Papers -> Paper Detail -> Attempt Online -> Practice Engine
    -> Result -> Continue Learning -> back to Hub
```

Every link in that chain must work before Phase 2 is called done.

## Work items, in build order

1. **Result page** — `ExamResultPage.tsx` plus the `:examSlug/result/:attemptId` route and the `result/guest` case the player already navigates to. Score after negative marking, accuracy, correct/wrong/skipped, time analysis, per-question review with the stored explanation / shortcut / formula, bookmark toggle per question, subject accuracy bars, weak topics, and a "continue learning" block (topic test on the weakest topic, mistake revision, next paper, exam hub). `noindex, nofollow`.
2. **Papers list** — each row gets View Paper, Attempt Online, Download PDF, plus question count, difficulty mix, and an "attempted" marker for signed-in users.
3. **Practice modes in the UI** — a modes strip on the exam hub and paper detail: Full Paper, Topic Practice, Section Practice, Mistake Revision, Bookmarked Questions, all started through the existing `useStartAttempt` + `usePracticePool` hooks. Section Practice appears only where `exam_settings.sections` is populated.
4. **Mock page** — `/exambriefs/:examSlug/mock` lists reviewed papers as timed mocks through the same engine; stays `noindex` until real mocks exist.
5. **Admin CRUD for `exam_master` and `exam_settings`** — the biggest current omission. A full admin screen: create/edit/delete exams (name, slug, category, organization, level, logo, description, status, priority, SEO fields) and per-exam scoring settings (marks per question, negative marking, sections, timers, shuffle, passing marks, duration).
6. **Seed exams** — data insert only, no schema change: 15–20 exams into `exam_master` (SSC CGL, CHSL, GD, MTS, JE, CPO; IBPS PO, Clerk, SO; SBI PO, Clerk; RRB NTPC, Group D, ALP; CTET, UGC NET, NDA, CDS, CAPF), mapped to the existing `exam_list` rows via `legacy_exam_list_id` where names match, plus one `exam_settings` row each with correct negative marking (0.25 SSC/IBPS/SBI, 0.33 RRB/NDA/CDS, 0 for CTET/UGC NET).
7. **Improved admin paper upload flow** — Upload PDF → choose exam → choose year → choose tier → save → parsing status → question count → Open Paper. Replaces the current bare insert form.
8. **Papers and questions content** — the admin flow makes uploading possible, but real PDFs and parsed questions have to come from you or your content team; papers and questions cannot be invented. To unblock testing end to end, one sample paper with a small set of reviewed questions is seeded so the full chain can be verified, and clearly marked as sample data that can be deleted.
9. **Empty states everywhere** — hubs, papers, mock, practice modes and result recommendations get intentional empty states ("No previous papers yet", "Coming soon", "Request this paper") instead of blank pages.
10. **Sitemap** — paper detail URLs added to `api/exambriefs-sitemap.xml.js`. Practice, result and admin URLs are never sitemapped.
11. **Mobile pass** — the engine, palette, timer and result screen verified at mobile widths.

## Phase 2 exit criteria

Phase 3 does not begin until all of these are true:

- Result page complete
- Navigation chain complete end to end
- All five practice modes reachable and working
- Admin CRUD for `exam_master` and `exam_settings` complete
- 15+ exams seeded
- 10+ papers uploaded (content-dependent — needs your PDFs)
- At least one complete attempt run end to end, including resume and submit

## Launch checklist

```text
[ ] 15 exams
[ ] 10 previous papers
[ ] 1000 reviewed questions
[ ] Result page
[ ] Practice engine
[ ] Resume
[ ] Bookmarks
[ ] Weak topic analysis
[ ] Admin CRUD
[ ] Responsive mobile UI
[ ] Empty states
[ ] SEO checked
[ ] AdSense checked
```

Items 2 and 3 depend on your content upload; everything else ships in this pass.

## Technical notes

- No existing table is altered. Seeding is insert-only into the new `exam_master` / `exam_settings` tables.
- New pages stay `lazy()`-loaded; the main bundle is unchanged.
- Practice, result and admin routes are `noindex`; only hubs, papers lists and paper detail pages are indexable.
- No ad units on practice or result screens in this pass.
- Rollback is deleting the seeded rows and removing the new routes.

## After Phase 2

Phase 3 becomes the Student Dashboard: progress over `exam_progress`, attempt history, bookmarks, recommendations and daily practice. Automation (source watchers, extraction, review queue) and AI features move behind that.
