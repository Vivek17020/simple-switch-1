# Global Student & Tech Events — phased plan

## Goal
Build TheBulletinBriefs into a trusted, international discovery destination for student and early-career events: hackathons, competitions, workshops, conferences, campus festivals, research events, and career opportunities. Visitors discover relevant nearby or online events and continue to the organizer's official page. Preserve existing articles, AdSense Auto Ads, hackathon URLs, public listings, Telegram moderation, and search stability. Do not promise Google rankings or event-carousel placement; earn visibility through accurate data, useful pages, and structured metadata.

## Phase 1 — Safe global event foundation (start here)
- Audit current live hackathon records, schema, RLS/grants, public query patterns, URL and sitemap behavior before changing data.
- Keep `hackathons` and every existing `/hackathons/...` URL working. Add a separate, extensible event model rather than a destructive table conversion.
- Support event type, ISO country code, country/region/city names and slugs, IANA timezone, online/in-person/hybrid mode, eligibility and international availability, local currency/price, official source, dates, source identity, verification, publication status, and update timestamps.
- Allow public reads only for verified/published listings; keep all new intake pending and write access limited to trusted server-side review. Add explicit Data API grants, RLS, indexes, and validation triggers in the same migration.
- Add tests for concrete validation, publication gating, duplicate identity, and stable existing hackathon URLs.

## Phase 2 — Global discovery and nearby browsing
- Create `/events` with search and practical filters for country, region/city, category, dates/deadline, format, cost, eligibility, and online availability.
- Add a country selector and optional browser location prompt; always allow manual location choice and do not require location permission.
- Add country and city pages only where verified events exist; empty/thin locations stay out of indexing. Online events appear globally only when eligibility allows.
- Link the existing Hackathon Radar into the broader discovery experience without removing its current pages or filters.

## Phase 3 — Trustworthy event pages and official redirection
- Build event detail pages with organizer, verified status, dates in event and visitor timezones, local currency, location/mode, eligibility, official source, and a clear outbound registration button.
- Add accurate `schema.org/Event` JSON-LD only from visible, verified listing facts; never fabricate dates, venues, prices, or event counts.
- Preserve existing event slugs and canonical URLs. Keep expired/cancelled events clearly labeled and remove them from active discovery as appropriate.

## Phase 4 — Curated intake and approval
- Extend the existing TheBulletinBriefs Telegram workflow with a global `/event` JSON intake while retaining `/hackathon` compatibility.
- Normalize countries, timezones and currencies; validate source URLs, dates and required location fields; detect duplicates; stage every new listing as pending.
- Use the existing allow-listed Telegram approval flow before publication. Keep the public submission form pending-only and avoid exposing submitter details.

## Phase 5 — International supply and freshness
- Seed coverage through approved organizer feeds, partner submissions, and vetted manual/Telegram imports; do not scrape sites against their terms or present stale listings as current.
- Track source identity and last verification, deduplicate repeated/recurring events, and expire or flag past deadlines/events. Provide coverage reporting by country and category.
- Expand languages and regions based on actual event supply and Search Console/user demand; do not claim global coverage where listings are absent.

## Phase 6 — Indexing, visibility, and measured growth
- Add dynamic event sitemaps containing only canonical, public, verified event URLs and qualifying populated location pages; omit unreliable `lastmod` values.
- Review existing sitemap behavior before adding entries; preserve the current dynamic sitemap architecture and avoid static sitemap shadowing.
- Check Search Console for indexing and query performance, then improve pages based on evidence. Structured data eligibility is not a guarantee of ranking or a Google Events result.
- Keep Auto Ads configuration untouched and maintain useful, original context around listings rather than mass-producing thin location pages.

## Phase 7 — Organizer and participant tools (later, only if justified)
- Consider organizer accounts, direct event editing, RSVP/dashboard, QR check-in, team formation, judging, and analytics only after discovery and trusted supply work reliably.
- Keep ticket payments disabled until a legitimate payment provider, tax handling, refunds, and compliance are implemented. The initial product redirects users to official registration sources.

## Success checks
- Existing `/hackathons` pages, submissions, approval actions, and URLs continue working.
- Public users can find verified events by their chosen country/city or online availability and reach the official source.
- No pending/unverified records are publicly queryable or indexed; empty locations do not create indexable pages.
- Date/time/currency and schema facts match the published listing; event sitemaps include only eligible URLs.
- Coverage grows only with verified sources, and search growth is measured rather than guaranteed.

## Technical approach
- Use the existing React/Vite, Supabase, Telegram approval, service, and dynamic sitemap patterns.
- Make additive schema changes, preserve existing hackathon records/routes, and follow current RLS, explicit grants, role separation, and trigger-based validation rules.
- Keep private credentials server-side. Do not add a separate backend or modify AdSense settings.
