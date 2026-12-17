# AI Exam Hub — All-in-One AI Exam & Tech Prep Platform

A new section at `/ai-exam-hub` on thebulletinbriefs.in, separate from the existing `/exambriefs` (govt exams) and `/upscbriefs` sections. Covers JEE Main/Advanced, NEET, MHT CET, UPSC CSAT, SSC CGL, and DSA/Placement prep.

## Keyword strategy (Semrush, India database)

Verified data pulled just now:

| Keyword | Volume/mo | Difficulty |
|---|---|---|
| physics formulas | 90,500 | — |
| jee main previous year question paper | 14,800 | low comp |
| jee question paper | 12,100 | low comp |
| jee mains 2025 question paper | 9,900 | low comp |
| physics formula sheet | 5,400 | 26 (easy) |
| formula sheet for physics class 12 | 3,600 | low comp |
| jee main pyq | 2,900 | 35 (possible) |

Read: "AI doubt solver" style terms have no measurable volume in India — nobody searches for the product category. The traffic sits in **formula sheets** and **PYQ / previous year question paper** terms, which are also low difficulty. So the hub is marketed as an AI tool but *ranked* on content pages.

Ranking approach, mirroring how the site already ranks:
- Primary hub title targets "JEE Main PYQ & Formula Sheets" rather than "AI Exam Hub".
- Every chapter gets its own indexable URL: `/ai-exam-hub/:examSlug/:subject/:chapterSlug` — chapter pages carry the notes/formula content (targets "physics formula sheet class 12", "<chapter> formula sheet").
- Every chapter also gets a PYQ URL: `.../:chapterSlug/pyq` — targets "<exam> previous year question paper" long-tails.
- JSON-LD: `Quiz`/`Question` schema on PYQ pages, `Article` on notes pages, `BreadcrumbList` everywhere, FAQ schema where question keywords exist.
- Sitemap: a new `ai-exam-hub-sitemap.xml` alongside the existing sitemaps, wired into the sitemap index.

## Frontend

Route group `/ai-exam-hub` with its own layout, dark/light theme, indigo `#4F46E5` primary and gold `#F59E0B` badge accent added as design tokens (not hardcoded classes).

**Header** — brand "The Bulletin Briefs — AI Exam Hub", exam dropdown switcher (JEE Main, NEET, MHT CET, UPSC CSAT, SSC CGL, DSA/Placement), global search over chapters/formula sheets/PYQs, Sign In/Sign Up (existing Supabase auth), and a live usage pill "⚡ 5/5 Free AI Queries Today".

**Left sidebar** — subject → chapter tree driven by the active exam, quick links (Formula Sheets, PYQs & Mocks, AI Tutor, Upload PDF), and the user's bookmarked questions.

**Main workspace, 4 tabs**
1. *Formula Sheets & Notes* — markdown reader with KaTeX rendering for math and chemistry, plus an "Ask AI about this topic" button that jumps to the tutor tab pre-seeded with context.
2. *PYQ & Practice* — MCQ list with exam year, difficulty badge, LaTeX question stem, A/B/C/D buttons. Click grades instantly (green/red) and expands a step-by-step solution accordion. Bookmarking per question.
3. *AI Tutor (RAG)* — chat viewport, quick prompt pills ("Explain in simple terms", "Show step-by-step proof", "Give a practice problem"), and a source tag under each answer ("Sourced from JEE Main Physics Notes"). Retrieval over chapter embeddings, answer streamed from an edge function.
4. *Private PDF Upload* — drag-and-drop into a private Supabase storage bucket, file list with a "Private User Access" badge, chunked + embedded so the tutor can answer from the student's own notes.

**Paywall modal** — opens when the 6th daily query is attempted or on "Upgrade". Two offers: UPI micro-pack "50 extra AI solves for ₹29" and "Pro Pass ₹299/month unlimited + high-reasoning". Wired to the existing Razorpay order edge function.

## Backend

**Migration** (all tables get GRANTs + RLS):
- `profiles` already exists — add `selected_exam` (default 'JEE Main'), `daily_free_queries_used` (default 0), `free_queries_reset_on` (date), `is_premium` (default false). No new profiles table.
- `exam_categories`, `chapters_and_topics`, `pyq_questions` — public read (anon + authenticated), admin write.
- `document_embeddings` with `vector(1536)` — requires enabling the `pgvector` extension, which is not currently installed on this project. Service-role only.
- `semantic_cache` — service-role only.
- `ai_query_log`, `user_pdf_documents`, `pyq_bookmarks` — owner-scoped RLS.
- `match_chapter_chunks()` similarity search function (security definer).
- Private storage bucket `student-notes` with per-user folder policies.

**Edge functions**
- `ai-tutor-chat` — enforces the daily free-query cap server-side (client counter is display only), retrieves top chunks, checks semantic cache, streams the answer via Lovable AI Gateway, returns source labels.
- `embed-chapter-content` / `ingest-user-pdf` — chunk + embed notes and uploaded PDFs.
- Reuses `create-razorpay-order` for the ₹29 pack; adds premium activation on payment verify.

**Seed data** — JEE Main Physics → Rotational Motion and MHT CET Mathematics → Integration, each with a LaTeX formula sheet and 2 interactive MCQs with correct keys and worked solutions, so the UI is functional immediately.

## Build order

1. Migration + pgvector + seed data.
2. Layout, header, sidebar, routing, design tokens.
3. Tabs 1 and 2 (content + PYQ engine) — these are the SEO surface.
4. Edge functions + tabs 3 and 4.
5. Paywall + quota enforcement.
6. SEO: chapter/PYQ URLs, JSON-LD, sitemap.

## Notes

- Free-query limits are enforced in the edge function against the database; the browser badge is cosmetic.
- Existing `/exambriefs` and `/upscbriefs` are untouched.
- Razorpay in this build is the real existing integration for the ₹29 pack, not a mockup, unless you'd prefer UI-only first.
