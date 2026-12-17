# Hackathon discovery launch

## Goal
Publish the supplied hackathon dataset as discoverable public listings and build the first student-facing directory and event pages. This remains a mediator: listings point students to the original official registration portals.

## Scope
1. Map the current JSON fields into the existing `public.hackathons` table. Normalize locations, modes, dates, themes, and stable slugs; safely upsert by slug so a repeated dataset refreshes records rather than duplicating them. Only publish records whose official portal URL and required listing details are usable; keep missing source fields honest instead of inventing them.
2. Add typed read services and `/hackathons` plus `/hackathons/:slug` pages. The directory will support title/organizer/theme search and city, format, and deadline filters. Event pages will show the submitted facts, source, deadline, and a clear external link to the official portal.
3. Add route metadata and Event structured data, and link the pages with sensible navigation from the directory. Do not add a Telegram workflow or a separate upload screen; future batches can be supplied in chat for direct upsert.
4. Verify the imported records through Supabase and the real browser preview, check mobile layout and external CTA behavior, update the roadmap and architecture note, run relevant tests, and commit the changes.

## Technical details
- Reuse the existing public-read policy: only `published` and `is_verified` rows are visible to visitors. The user-provided dataset is the import source; no database access policy is widened.
- Retain the table's existing RLS and validation trigger. Do not create a second dataset table.
- Build React pages and a typed service on the existing Supabase client, using existing shadcn controls and semantic design tokens.
- Treat source-provided descriptions and dates as facts; do not fabricate organizer names, city, prize value, eligibility, or status. Missing locations remain unspecified, and only links on the supplied official event platforms are used for applications.
