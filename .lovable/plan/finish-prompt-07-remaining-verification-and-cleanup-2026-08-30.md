# Finish Prompt 07 — remaining verification and cleanup

Confirmed current state: the two test concepts (Torque, Newton's Second Law for Rotational Motion) are still live (`status='published'`, `is_published=true`). `knowledge_questions` has 0 rows, so no question is indexable.

## Steps

1. **Unpublish the two test concepts** via a migration that reverts them to `status='approved'`, `is_published=false`, `published_at=null`. Nothing is deleted.

2. **Synthetic question publish cycle** — insert one temporary approved + verified question, run publish through the `knowledge-publish` edge function, check the public question page renders with the right canonical, unpublish it, then delete the row. This proves the question path end to end even though no real questions exist yet.

3. **Final indexability audit** — a read-only query proving no row is `is_indexable=true` / `is_published=true` while unverified, student-origin, tenant-scoped, duplicate, rejected or needs_review. Expected result after step 1: zero published knowledge rows.

4. **Production build** — run the build to confirm the new pages, shell and hooks compile cleanly.

5. **Sitemap** — `api/knowledge-sitemap.xml.js` cannot be executed here (no service-role key in the sandbox). Instead of leaving it untested, review its query against the same public filter used by the pages and confirm the entry exists in `api/sitemap-index.xml.js`; note that a live fetch of `/knowledge-sitemap.xml` is only possible after publish.

## Result

A short PASS/FAIL/BLOCKED report per step, with the sitemap listed as BLOCKED-until-deploy rather than claimed as verified.
