# Wiring AI Exam Hub into the rest of the site (with AdSense safety)

Goal: make AI Exam Hub discoverable from the main news site, ExamBriefs, UPSC Briefs and Web3 for India — with links that make sense to a reader and to Google — while keeping ads off the pages that could put the AdSense account at risk.

## Current state

- Four sections already run as separate areas with their own header/footer: `/` (news), `/exambriefs`, `/upscbriefs`, `/web3forindia`.
- `/ai-exam-hub` exists and works (notes, previous-year questions, AI tutor, private PDF upload) but nothing anywhere links to it. The main menu links to ExamBriefs only; the Web3 header links back to the main site; UPSC and ExamBriefs headers stay inside their own area.
- Ads are handled by Google Auto Ads sitewide, with a small exclusion list that currently only covers the two video-downloader tools.

## Part 1 — Cross-section wiring

**Main site**
- Add "AI Exam Hub" to the top menu (desktop and mobile) next to ExamBriefs, described as JEE / NEET / MHT CET formula sheets and previous-year questions.
- Add an AI Exam Hub card to the quick-access cards on the homepage, alongside UPSC Preparation and Tech Skills Academy.
- Add it to the main footer's section list.

**ExamBriefs**
- Header link "AI Exam Hub" plus a footer link.
- On exam hub / practice pages for engineering and medical exams, a short "Preparing for JEE or NEET? Formula sheets and solved PYQs →" strip pointing at the matching AI Exam Hub exam.

**UPSC Briefs**
- Header and footer link, framed for CSAT: "CSAT maths & reasoning practice".

**Web3 for India**
- Header and footer link framed for placements: "DSA & placement prep".

**AI Exam Hub (back-links)**
- Its own header gets a "← Main Site" link, matching the Web3 pattern, plus footer links back to ExamBriefs, UPSC Briefs and Web3 so the four sections form a loop rather than dead ends.

**Search/SEO hygiene**
- Every new link is a real anchor with descriptive text (no JavaScript-only navigation), so link equity flows to the hub.
- Breadcrumb data on hub pages already exists; no sitemap or URL changes — existing URLs stay exactly as they are.

## Part 2 — AdSense safety

The risk with wiring a new AI section into an ad-monetised site is exposing Google's crawler to pages that look auto-generated, thin, or private. Rules applied:

1. **No ads on the AI Tutor conversation view** — chat answers are machine-generated and change per user; Auto Ads are paused on that route the same way they already are on the downloader tools.
2. **No ads on the private PDF upload area** — it is signed-in-only, user-owned content, never a place for ads.
3. **Ads allowed on notes / formula-sheet and previous-year-question pages**, which are editorial-quality, reviewed content — these are the pages meant to rank.
4. **Thin-page guard**: chapter pages with no real notes content are marked "do not index" so Google never sees an empty page carrying ads.
5. **Paywall and ads never overlap**: the upgrade modal is not shown on top of an ad slot, and the modal blocks the page rather than sitting over an ad.
6. **No ads in the sign-in flow** and none placed above the fold in a way that pushes content down.
7. Recheck that the new links don't drop a reader onto a page that is mostly ads — each destination must have visible content first.

## Technical notes

- Link additions live in: `src/components/public/navbar.tsx`, `src/components/public/quick-access-cards.tsx`, `src/components/public/footer.tsx`, `src/components/exambriefs/ExamBriefsNavbar.tsx` + `ExamBriefsFooter.tsx`, `src/components/upsc/UPSCNavbar.tsx` + `UPSCFooter.tsx`, `src/components/web3/Web3Navbar.tsx` + `Web3Footer.tsx`, `src/components/aiexamhub/AIExamHubNavbar.tsx`.
- Ad exclusions: extend `AD_EXCLUDED_PATHS` in `src/components/ads/adsense-spa-handler.tsx` to cover the tutor and upload tabs of `/ai-exam-hub`; because those tabs are query/segment based, the handler check is widened to also inspect the active tab.
- Indexability guard: `AIExamHubWorkspace.tsx` sets `noindex` when a chapter has no notes body and no questions.
- No database, routing or sitemap changes.

## Build order

1. Ad safety first (exclusions + noindex guard), so no new traffic path can reach an unsafe monetised page.
2. Main-site links (menu, quick-access card, footer).
3. ExamBriefs, UPSC, Web3 links and the contextual strips.
4. Back-links from AI Exam Hub, then a click-through pass over every new link.
