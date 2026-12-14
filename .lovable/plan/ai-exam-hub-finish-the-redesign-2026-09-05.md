# AI Exam Hub — finish the redesign

The theme, top bar, sidebar, hero, skeletons and notes page are already restyled. The remaining screens still use the old generic look, and the new hero is not shown anywhere yet — that is why the page looks half-updated. This finishes the same visual pass across the rest.

## What changes on screen

1. **Main page wiring** — the new hero appears when no chapter is open, and the emoji tab strip becomes an icon + label segmented control in the hub's indigo theme, sticky while scrolling and full-width on phones. The page gets the hub background so the theme applies everywhere.

2. **Past-year questions** — each question becomes a card in the new style: year and difficulty chips, a bookmark button in the corner, larger tappable option rows with clear correct/incorrect states, and a solution panel that reveals below the options. Empty and loading states use the new skeletons instead of blank space.

3. **AI Tutor** — a proper chat surface: tutor avatar and message bubbles, suggested starter prompts when the conversation is empty, a sticky composer at the bottom, and the daily free-solves warning shown inline above it.

4. **My PDFs** — a drag-and-drop upload area with hover/drag states, upload progress, and uploaded files listed as cards with their status and a remove action.

5. **Loading and empty states** — every tab uses the shared skeletons while data loads and a friendly "what to do next" message when there is nothing yet.

## Technical notes

- Files edited: `src/pages/aiexamhub/AIExamHubWorkspace.tsx`, `PYQTab.tsx`, `TutorTab.tsx`, `UploadTab.tsx`; hero and skeleton components are reused as-is.
- Styling only uses the existing `aihub-*` tokens and `gradient-aihub` / `shadow-aihub` already in `src/index.css`; no hardcoded colors, no new tokens needed. Hardcoded emerald/amber/rose difficulty chips in the PYQ tab are replaced with token-based variants.
- No changes to data hooks (`use-ai-exam-hub.ts`), routes, quota logic, SEO tags or structured data.
