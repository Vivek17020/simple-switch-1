# Remove the dead sitemap file and do a production readiness check

## Verified current state

- `api/` holds 12 deployable functions today: `amp-story.js`, `exam-sections-sitemap.xml.js`, `news-sitemap.xml.js`, `rss.xml.js`, `sitemap-index.xml.js`, `sitemap-tools.xml.js`, `sitemap.js`, `sitemap.xml.js`, `upsc-sitemap.xml.js`, `videos-sitemap.xml.js`, `web-stories-sitemap.xml.js`, `web3-sitemap.xml.js`. (`api/_sitemaps/` is a helper folder and is not counted.)
- `api/sitemap.js` is a leftover Express app. No rewrite points at it (`/sitemap.xml` goes to `/api/sitemap.xml`, i.e. `sitemap.xml.js`), it is not in the `functions` block, and the only mentions anywhere are three old markdown docs. It is safe to delete.
- Every other `rewrites` destination in `vercel.json` maps to a file that exists, and the three merged sitemap URLs correctly point at the router with `?s=`.

## Plan

1. **Delete `api/sitemap.js`** — function count 12 → 11, one below the Hobby cap.
2. **Leave `sitemap-server.js`** (project root, outside `api/`, never deployed) untouched.
3. **Production readiness sweep**
   - Run the production build and confirm it completes cleanly.
   - Confirm no source file or config references the deleted path.
   - Re-check that every `rewrites` destination and every `functions` entry in `vercel.json` resolves to an existing file.
   - Invoke each sitemap handler locally (including all three router `?s=` values) and confirm valid XML comes back.
   - Check `index.html` title/description/social tags are real, and that `robots.txt` points at live sitemap URLs.
   - Confirm no secret values are hardcoded in client code.
4. **Report** a short pass/fail list so you know exactly what is green before redeploying on Vercel.

## Notes

- All public URLs stay identical — nothing to change in Search Console.
- The chunk-size warning in the Vercel log is advisory and never fails a build; splitting the large bundles (Web3 dashboard, article editor) is optional and not included here.
