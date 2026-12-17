# Global Events Country and City Hubs

## Goal
Complete the partially built location pages so students can browse upcoming events by country and city, while keeping existing event detail links working.

## Work
1. Connect the existing location page to `/events/:countrySlug` and `/events/:countrySlug/:citySlug`. Since country paths share the same one-part pattern as event detail URLs, resolve known country slugs first and send all other slugs to the existing detail page.
2. Link active countries from the `/events` directory; retain the city links already shown on country pages.
3. Give each location page its own title, description, canonical URL, and `BreadcrumbList` structured data.
4. Add eligible location URLs to the existing dynamic sitemap, limited to locations with upcoming published and verified events. Add regression tests for sitemap eligibility.
5. Update project architecture notes and the roadmap, then verify the country and city flows in the preview.

## Technical approach
Reuse the current Global Events page, typed read service, and sitemap handler; do not add a new backend endpoint or change event publication rules. Keep detail URLs unchanged and add route-level country lookup to disambiguate country pages from event slugs.