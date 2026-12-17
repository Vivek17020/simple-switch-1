# Right rail: "Continue Your Preparation" replaces Upcoming Web3 Tracks

On article pages, the right sidebar currently shows an "Upcoming Web3 Tracks" card. That card is replaced by an action-oriented ExamBriefs card that adapts to the exam the article is about (SSC CGL, SSC CHSL, RRB, UPSC, etc.) — never a hardcoded exam.

## How the exam is detected (per article, automatic)

1. Explicit editorial link first: `exam_article_links` for this article (same source the in-body "Continue your preparation" block already uses).
2. Fallback when no link exists: match the article's tags, then its title, against active `exam_master` rows (exam name, slug, and common short forms). First confident match wins.
3. No match at all: the card does not render, and the Jobs card simply moves up. No empty state, no filler.

## Card content

Header: `Continue {Exam Name} Preparation`

Rows, each a single tap target:

- **Latest Update** — most recent published article linked to that exam (`exam_article_links`, excluding the current article). Falls back to the exam hub notification section if none.
- **Practice Now** — `{Exam} Previous Year Papers` -> `Start Practice ->` (`/exambriefs/{slug}/papers`)
- **Mock Tests** — `{Exam} Mock Test` -> `Take Mock ->` (`/exambriefs/{slug}/mock`)

### Guest (signed out)

```text
Start preparing for SSC CGL
Practice previous-year questions, take mock tests
and track your preparation.
Explore SSC CGL ->
```

Shown in place of the progress block; the Latest Update / Practice / Mock rows stay visible so guests still have entry points.

### Signed-in student

Replaces the guest block with **Your Progress** for that exam:

- Questions attempted
- Accuracy %
- Weak topic (only when known)
- `Continue Practice ->` linking to the exam hub / practice

A signed-in student with zero activity on that exam sees the guest-style invite instead of zeros.

## AdSense safety

- No new ad slots, no layout shift: the card occupies the same rail slot with a reserved skeleton while data loads.
- All content is internal, real, and linked — no thin or auto-generated filler.

## Technical notes

- New component `src/components/exambriefs/ContinuePreparationRail.tsx`, rendered in `src/components/public/article-companion-rail.tsx` where `<UpcomingCoursesCard />` sits today. `UpcomingCoursesCard` and its query are removed.
- New hook `src/hooks/use-article-exam-rail.ts`:
  - resolves the exam (links, then tag/title match against `exam_master` where `status = 'active'`),
  - fetches the latest linked article for that exam,
  - for a signed-in user reads `exam_progress` (attempted, accuracy, `weakest_topic`) for that `exam_id`, falling back to aggregating `exam_attempts` when no progress row exists.
- Auth via existing `useAuth`; queries gated with `enabled` so guests make no progress calls.
- Styling uses existing Card primitives and semantic tokens, matching the Jobs card so the rail stays visually consistent.
- No database changes, no writes, no changes to article content or the in-body `ContinueYourPreparation` block.
