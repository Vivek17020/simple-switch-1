# Finish the sitemap merge — drop function count from 14 to 12

## Current state (verified)

- `api/exam-sections-sitemap.xml.js` router exists and imports the three generators from `api/_sitemaps/` (logic unchanged).
- The three old standalone functions still exist in `api/`, so Vercel still counts 14 functions + middleware — over the Hobby limit of 12.
- `vercel.json` still rewrites the three public sitemap URLs to the old per-sitemap files and lists all three in the `functions` block.

## Plan

1. **Delete the three old sitemap functions**
   - Remove `api/exambriefs-sitemap.xml.js`
   - Remove `api/ai-exam-hub-sitemap.xml.js`
   - Remove `api/knowledge-sitemap.xml.js`

2. **Update `vercel.json`**
   - Rewrites: point the three unchanged public URLs at the new router —
     - `/exambriefs-sitemap.xml` → `/api/exam-sections-sitemap.xml?s=exambriefs`
     - `/ai-exam-hub-sitemap.xml` → `/api/exam-sections-sitemap.xml?s=ai-exam-hub`
     - `/knowledge-sitemap.xml` → `/api/exam-sections-sitemap.xml?s=knowledge`
   - `functions` block: remove the three old entries, add one entry for `api/exam-sections-sitemap.xml.js` (maxDuration 10).
   - Everything else in `vercel.json` (redirects, other rewrites, headers) stays untouched.

3. **Verify**
   - Count serverless functions in `api/` — expect 12 total (11 sitemap/rss/amp functions + `sitemap.js` router already there), under the Hobby limit even with `middleware.ts`.
   - Confirm no other file references the three deleted function paths (search the codebase).
   - After redeploy on Vercel, fetch `/exambriefs-sitemap.xml`, `/ai-exam-hub-sitemap.xml`, `/knowledge-sitemap.xml` and confirm each returns valid XML with the correct content.

## Notes

- All public sitemap URLs stay exactly the same — nothing to change in Search Console or robots.txt.
- The Vercel redeploy itself is done by you (push/deploy from your Vercel dashboard); this plan covers the code/config changes and local verification.
