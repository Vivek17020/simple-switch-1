# Fix the desktop top bar on the news homepage

## What's wrong right now

Checked the live page at 1280px wide. The bar is trying to fit 15 links in one row, so:

- The site name is cut off mid-word — it reads "TheBulletinBri" and the tagline is chopped to "India's Student News Porta".
- "Web3 for India" and "AI Exam Hub" wrap onto three stacked lines each, making those two links look broken next to the flat single-line ones.
- The row is crammed edge to edge with no breathing space, and the whole bar is squeezed to 65px tall.
- Every category is dumped in the row regardless of how many there are, so adding one more category makes it worse.

## The fix

Keep the same links, same destinations, same wording — only the arrangement changes.

**Brand block**: give the logo and site name room so the name never truncates, and let the tagline hide on narrower desktop widths instead of being sliced.

**Link row**: cap it at a fixed set of top-level items that comfortably fit — Home, the main news categories, Jobs, Tools, Exam Prep, AI Exam Hub. Anything beyond that goes into a "More" menu at the end of the row, using the same hover-dropdown style the Jobs and Tools menus already use. Nothing gets removed from the site; overflow items are one hover away and still real, crawlable links.

**No wrapping**: links stay on one line each, with consistent spacing, so the row reads as one clean line at every desktop width from 1024px up.

**Right side**: theme toggle and account menu stay where they are, with proper spacing from the last link.

Verified at 1024, 1280, 1440 and 1920 with screenshots before and after.

## AdSense safety

- The bar stays a fixed 64px tall and does not grow. A header that changes height on load shifts the page under it, and layout shift next to an ad is what gets flagged as an accidental click.
- It stays sticky but keeps its solid background and top layer, so it never floats over an ad unit — an ad partly hidden under a header counts as an obstructed impression.
- No new links, no changes to what any link says or where it goes. Labels stay descriptive of the real page, so nothing reads as a misleading or bait link.
- No ad slot is added to, moved into, or placed adjacent to the bar. No ad may sit inside the "More" dropdown.
- The dropdown opens on hover above page content only, never over an ad rendered in the page body, since it is anchored inside the header layer.
- Total link count in the visible row goes down, which reduces the chance a reader aiming for a nav link lands on a top banner ad instead.

## Technical notes

Single file: `src/components/public/navbar.tsx`, desktop branch only (`hidden md:flex`).

- Brand `Link`: add `shrink-0`; tagline gets `hidden lg:block`.
- Nav container: `flex-1 min-w-0`, `flex-nowrap`, `whitespace-nowrap` on each item, tightened `space-x` (6 -> 4 at md, 6 at xl).
- Split the filtered `categories` array into `visible` (first N) and `overflow`, render `overflow` inside a "More" dropdown reusing the existing `activeDropdown` / `handleMouseEnter` / `handleMouseLeave` pattern and the same popover classes.
- Header keeps `h-16`; add `min-h-16` on the inner container so content can't compress it.
- Mobile branch, mobile menu, footer, routes and all ad components are untouched.
