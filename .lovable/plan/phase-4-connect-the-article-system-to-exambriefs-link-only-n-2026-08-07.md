# Phase 4 — Connect the article system to ExamBriefs (link-only, no duplication)

Goal: every government/exam article you already publish can surface inside the right ExamBriefs hub section, while the article itself stays at its original URL. ExamBriefs stores only the link + metadata.

## 1. Tag at publish time

In the admin article editor, add an "ExamBriefs" block in the sidebar (next to category):

- Exam selector (optional, multi-select over active exams from `exam_master`)
- Content Type selector per selected exam: Notification, Result, Admit Card, Answer Key, Cut Off, Syllabus & Pattern, Latest Update (the labels already defined in `exam-categories.ts`)
- An explicit "Remove from ExamBriefs" control per row, plus a clear-all, so a wrong association is one click to undo
- Nothing is required — leaving it empty keeps current behaviour exactly as today
- Inline guidance: only tag an exam the article materially concerns. A comparison piece covering two exams is fine; a generic "Government Jobs 2026" roundup tagged to six exams is not, and the UI warns once more than three exams are selected

Sync rule: the selection is stored with the article on every save, but `exam_article_links` rows are created/updated **only when the article is published** (and removed when it is unpublished or the exam is untagged). Drafts never create link rows, so they can't leak into hub queries or analytics.

## 2. Hub rendering and empty states

The hub already groups linked articles by content type. Improvements:

- Fixed section order (Notifications → Admit Cards → Results → Answer Keys → Cut Offs → Syllabus → Latest Updates) instead of insertion order, so hubs look consistent
- Within a section, order by `published_at DESC`. `display_order` is an editorial override for pinning only, not the primary sort
- Per-section empty state only for the sections an exam is expected to have, plus one honest hub-level empty state ("No notifications published yet for SSC CGL — see previous year papers")
- Cap each section (e.g. 8 items) with a "View all" that filters the same list, so hubs stay light


## 3. Backlink on the article

`ContinueYourPreparation` already reads `useArticleExams`. Extend it into a small "Part of the {Exam} hub" card on the article page: exam name, link to `/exambriefs/{slug}`, and the practice/papers links. Rendered only when links exist.

## 4. Admin mapping screen for historical articles

New "Article links" tab in Admin → ExamBriefs:

- Search existing articles by title/slug, filter by category and date
- Suggested-match helper: for each active exam, list unlinked published articles whose title contains the exam name or its short code. These are **suggestions only** — nothing is ever linked automatically, because tokens like SSC, PO, Clerk, Group D and NET appear in unrelated articles. Flow: title match → suggestion → admin confirms exam + content type → link created
- Table of already-linked articles with inline content-type change and unlink
- All writes go through the admin-only RLS policy that already exists

## Traffic, site and AdSense safety

These constraints are baked into the above, not added later:

- **No duplicate content.** ExamBriefs never renders article body text — only title, excerpt, date and a link to the canonical article URL. No new URLs are created for existing articles, no canonical changes, no redirects.
- **Crawl safety.** Hub pages keep their existing self-canonical. Links to articles are plain internal `<a>` links, so link equity flows to the real article. Section caps keep hub pages from turning into thousand-link doorway pages.
- **AdSense policy.** Hubs remain editorially useful pages (syllabus, dates, papers, practice) with linked news, not thin link lists. If an exam hub has no sections and no linked articles, it renders the "content coming" state and stays low-value-but-honest rather than being padded with ad units; no ad slots are added to empty hubs.
- **Indexing.** No sitemap change is needed — hubs are already in `exambriefs-sitemap.xml.js`. Existing per-page `lastmod` behaviour is left as is in this phase apart from removing generated-today fallbacks if they cause GSC noise (tracked separately, not part of Phase 4).
- **Performance.** Linking is a single extra query per hub, already cached with React Query; the admin mapping screen is admin-only and lazy-loaded.

## Explicitly out of scope for Phase 4

Official-source monitoring, scrapers, AI auto-drafting of exam news. Those come only once the mapping flow proves the hub sections fill up correctly.

## Technical notes

- Data model unchanged: `exam_article_links (exam_id, article_id, content_type, display_order)` with its unique constraint already supports multi-exam, multi-type links. No migration needed for Phase 4. An optional `is_featured` boolean can be added later if hub pinning beyond `display_order` is actually wanted — deliberately deferred
- New hook `useSyncExamArticleLinks(articleId)` handles diff-based insert/delete on publish and invalidates `exam-articles`, `article-exams` and the specific `exam-hub`/hub-detail query keys for every affected exam, so a freshly published article shows in the hub immediately instead of after cache expiry
- Article form changes are confined to a new `ExamLinksField` component plus one call inside the existing `handleSubmit` path (publish branch), keeping the 3k-line form untouched elsewhere
