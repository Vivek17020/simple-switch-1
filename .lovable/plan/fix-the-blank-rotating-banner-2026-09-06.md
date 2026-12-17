# Fix the blank rotating banner

The big rotating banner sometimes shows up empty because it is built from a sliding-carousel library that occasionally fails to lay itself out on first load. The fix: turn each slide into a fixed picture that looks exactly like the slide does today, and make the whole picture clickable.

## What changes

- Each of the three slides (Student News Hub, UPSC Preparation, Job Notifications) becomes a single flat image matching its current look: same colours, badge, headline, description, button and the three stats underneath.
- The whole slide is one big link:
  - Slide 1 -> latest news section on the home page
  - Slide 2 -> UPSC Briefs
  - Slide 3 -> Jobs
- Arrows and dots still work, and it still rotates every 5 seconds.
- The first slide's image loads immediately (no lazy loading), so something is always visible the moment the page opens.

## How the pictures are made

Each slide is captured from the current live design at 1600x450, so the picture is a faithful snapshot rather than new artwork. The images are stored with the project and served through the asset CDN.

## Technical notes

- Rewrite `src/components/public/hero-carousel.tsx` to drop `embla-carousel-react` and its reInit/IntersectionObserver workarounds; replace with a simple index state plus a CSS translate track. This removes the layout-measurement step that caused the blank frame.
- Each slide renders `<Link to={...}>` wrapping an `<img>` with `width`/`height` set and `alt` text carrying the slide headline, so SEO and screen readers keep the same meaning as today's text.
- Slide 1 image: `loading="eager"` + `fetchpriority="high"`; slides 2 and 3: `loading="lazy"`.
- Fixed container height stays `h-[400px] md:h-[450px]`, images use `object-cover` so there is no layout shift.
- Capture step: run the existing dev server through Playwright, screenshot each slide element, save as WebP, register with `lovable-assets`, and import the pointers in the component.
- Nothing else on the home page changes; no database or route changes.

## Trade-off

Because the slide is a picture, its text is not selectable and does not scale for very wide screens the way live text does. The `alt` text keeps the headline readable to Google and screen readers. If you'd rather keep live text, the alternative is to keep the current markup and only replace the carousel engine.
