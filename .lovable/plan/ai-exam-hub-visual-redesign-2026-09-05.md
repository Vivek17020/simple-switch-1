# AI Exam Hub — visual redesign

Give the AI Exam Hub the same finished feel as UPSC Briefs and ExamBriefs, while keeping its own identity. ExamBriefs owns deep green, UPSC owns navy/amber — AI Exam Hub gets a deep indigo/violet "AI workspace" look. No functional changes: same tabs, chapters, PYQs, tutor and PDF upload.

## What changes on screen

1. **Top bar** — dark indigo bar matching the polish of the other hubs: product mark, exam switcher, full-width search, and the free-AI-queries counter turned into a clear pill with a progress ring. Sign in / sign out stays where it is.

2. **New hero band (exam landing view)** — when no chapter is open, a hero with the exam name, a one-line promise ("PYQs, formula sheets and an AI tutor for JEE Main"), quick stats (chapters, questions, free queries left) and four large action cards: Notes, PYQs, AI Tutor, My PDFs. Today the page drops straight into empty tabs, which is what makes it feel unfinished.

3. **Sidebar** — grouped subjects with counts, cleaner active state, sticky search-aware filtering, saved questions block restyled as compact cards, and a scroll area that no longer runs edge-to-edge.

4. **Tabs** — replaced emoji tabs with icon + label segmented control that fits the new header; sticky on scroll so switching is easy while reading.

5. **Notes tab** — article-style reading layout: breadcrumb, chapter title, subject chip, estimated read, a right-side "Ask AI about this" sticky card, and better typography/spacing for formulas.

6. **PYQ tab** — question cards with year/difficulty chips, clearer option buttons with correct/incorrect states, solution reveal panel, and a bookmark button in the card corner.

7. **AI Tutor tab** — proper chat surface: bubbles, avatar for the tutor, suggested-prompt chips when empty, sticky composer, and quota warning inline.

8. **My PDFs tab** — drag-and-drop dropzone styling, upload progress, and uploaded files as cards with status.

9. **Empty and loading states** — skeletons instead of blank space on every tab, and friendly empty states with a next action.

10. **Mobile** — full-width tabs, slide-in sidebar polish, and comfortable tap targets throughout.

## Technical notes

- Add AI Exam Hub tokens (indigo/violet surface, accent, gradient, soft shadow) to `src/index.css` and `tailwind.config.ts`; components use semantic tokens only, no hardcoded colors.
- Files touched: `src/pages/aiexamhub/AIExamHubWorkspace.tsx`, `AIExamHubNavbar.tsx`, `ExamSidebar.tsx`, `NotesTab.tsx`, `PYQTab.tsx`, `TutorTab.tsx`, `UploadTab.tsx`, `PaywallModal.tsx`, plus new `AIExamHubHero.tsx` and `AIExamHubSkeletons.tsx`.
- Data hooks (`use-ai-exam-hub.ts`), routes, SEO tags and structured data stay exactly as they are.
