# AI Exam Hub — audit findings and fixes

I checked the new section end to end: pages, addresses, sitemap, crawler rules and the content behind them.

## What is already correct

- All four address patterns exist and load: the hub, per-exam, per-chapter, and the PYQ page.
- The hub page returns a normal 200 on the live site, with title, description, canonical, social tags and breadcrumb/quiz structured data.
- The sitemap file, its routing rule and its listing in the master sitemap index and robots file are all present in the code.
- The "gone" rules used for old broken links do not touch anything under the new section.

## Problems found

1. **The sitemap is not live yet.** Requesting `ai-exam-hub-sitemap.xml` on the published site returns the normal website page instead of the sitemap. The same is true for the knowledge sitemap, while the older ones work — so these two simply have not been published since they were added. Nothing is wrong with the code; the site needs publishing.

2. **Five of the seven exams are empty.** JEE Advanced, NEET, SSC CGL, UPSC CSAT and DSA/Placement have no chapters at all, yet the sitemap submits their pages to Google. Only JEE Main and MHT CET have one chapter each (4 practice questions in total). Submitting empty pages invites "crawled, currently not indexed" — the same problem the site already fought through earlier.

3. **The dates in the sitemap can be invented.** When a chapter or exam has no real change date, the sitemap fills in today's date. That is a generated value, not a real page-change date, and it should be left out instead.

4. **The hub page itself carries a date-free "daily" change hint with top priority** while it has almost no content behind it — worth toning down until the section has depth.

## Fix plan

1. Change the sitemap so an exam page is only listed when it actually has at least one chapter, and the hub is always listed.
2. Remove the fabricated "today" fallback date — list a date only when the record has a real one.
3. Soften the change-frequency and priority hints so they match how often this content really changes.
4. Publish the site so the sitemap address starts serving the sitemap (this also fixes the knowledge sitemap).
5. After publishing, confirm the sitemap loads as XML, then submit it in Search Console and report back the status.
6. Note for you, not a code change: the section needs more chapters and questions before the empty exams are worth listing. I can leave them out until you add content.

## Technical notes

- Files touched: `api/ai-exam-hub-sitemap.xml.js` only.
- No change to any address, canonical tag, page content, layout, robots rules, ads or other sitemaps.
- Verification after publish: fetch `/ai-exam-hub-sitemap.xml`, check every listed address returns 200, then submit through the Search Console connection already linked to this project.
