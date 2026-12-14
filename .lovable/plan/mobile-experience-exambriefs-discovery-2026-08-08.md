# Mobile experience + ExamBriefs discovery

Two goals: make the ExamBriefs section genuinely comfortable on a phone, and make sure a student landing on the news site from mobile actually finds out ExamBriefs exists.

## 1. Discovery on mobile

Today ExamBriefs is only reachable from one strip partway down the news homepage. On a phone that is far below the fold, and the main navbar has no link to it at all.

- Add an "Exam Prep" entry to the main site navbar — visible in the mobile menu and in the desktop nav — linking to `/exambriefs`.
- Add an ExamBriefs link to the site footer's navigation column.
- Move/promote the ExamBriefs strip higher on the mobile homepage so it appears within the first couple of scrolls, and give it a stronger mobile treatment: short headline, one-line value text, and a horizontally swipeable row of exam chips instead of the current 2-column grid of plain cards.
- Add a compact "Preparing for a government exam?" call-to-action card that appears on mobile only, placed after the top news block, linking straight to `/exambriefs`.
- Inside ExamBriefs, add a bottom-sticky quick bar on mobile (Exams · Papers · Practice · Workspace) so students can move between sections without opening the hamburger menu.

## 2. Mobile responsiveness pass

Section by section, on a 360–430px viewport:

- **ExamBriefs navbar**: mobile menu currently shows a 2-column grid of category links; convert to a full-width tap-target list with clear spacing, plus keep "My Workspace" and "Back to News" visually separated.
- **ExamBriefs home**: hero heading and spacing tuned down for small screens; category and card grids already stack, but padding, card height and text sizes get a mobile pass.
- **Exam hub page**: the 3-column desktop layout stacks; make sure the sidebar content (quick facts, related links) lands in a sensible order below the main content rather than after a long scroll, and make the key-facts list readable at 2 columns.
- **Papers / paper detail**: any wide content (tables, paper metadata rows) gets horizontal-scroll containers or a stacked label/value layout so nothing overflows the screen.
- **Practice page**: this is the highest-risk screen on mobile. The question palette grid, answer options, timer and navigation buttons need to be reworked so options are full-width tap targets, the palette collapses into a toggleable sheet, and the next/prev/submit controls sit in a fixed bottom bar.
- **Result page**: stat grids stack cleanly; charts/score blocks fit within the viewport width.
- **Dashboard / workspace**: cards stack; any side rail moves below the main content.
- Global: minimum 44px tap targets on all interactive elements, no horizontal page scroll anywhere, and readable base font sizes.

## 3. Verification

Check every ExamBriefs route plus the news homepage at mobile width in the preview, confirming no horizontal overflow and that the ExamBriefs entry points are reachable within the first screen or two.

## Technical notes

- Changes are presentation-only: Tailwind responsive utilities, component structure for the mobile nav/CTA/bottom bar. No schema, query, or business-logic changes.
- New/edited files: `src/components/public/navbar.tsx`, `src/components/public/footer.tsx`, `src/pages/NewsHomepage.tsx`, `src/components/exambriefs/ExamBriefsStrip.tsx`, `ExamBriefsNavbar.tsx`, a new mobile bottom bar component under `src/components/exambriefs/`, and the pages in `src/pages/exambriefs/`.
- Existing design tokens and the emerald ExamBriefs accent are reused; no new colours introduced.
