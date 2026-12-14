# src decisions

- Canonicals and share URLs come from `src/lib/site-url.ts` (fixed www host, never `window.location.origin`), and article pages accept the stored `canonical_url` only when it points at that article — keeps preview/non-www hosts and homepage canonicals out of the head.
- Per-page tags in `index.html` (description, keywords, og:*, twitter:*) carry `data-rh="true"` so Helmet replaces them instead of adding a second copy; `index.html` has no canonical — avoids duplicate or homepage tags on inner pages.
- Crawler first responses for article URLs are built in root `middleware.ts` with `src/lib/crawler-html.ts`: bot user agents receive standalone article HTML from the published row, with no recursive shell fetch; readers keep the SPA and lookup/render failures fail open — avoids shell-fetch loops without adding a Vercel function or blocking pages.
