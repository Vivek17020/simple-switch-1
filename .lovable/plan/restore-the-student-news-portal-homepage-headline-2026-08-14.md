# Restore the "Student News Portal" homepage headline

## What I found

The repo's git history is squashed into a single commit, so the exact wording from a month ago can't be recovered from code history, and the Search Console API does not expose historical page titles. What I could verify:

- Live static `index.html` head (what non-JS crawlers fetch today):
  `TheBulletinBriefs - Latest Breaking News & Updates`
- The React homepage `/` (`src/pages/NewsHomepage.tsx`, what Google sees after rendering):
  `TheBulletinBriefs - Student News Portal | UPSC, Jobs, Education Updates`
  — and because the SEO helper appends the brand again, it actually renders as
  `TheBulletinBriefs - Student News Portal | UPSC, Jobs, Education Updates | TheBulletinBriefs`

These two conflict, which is the likely reason the search snippet changed. You confirmed the target is the **Student News Portal** headline.

## Target title (single source of truth)

```text
TheBulletinBriefs - Student News Portal | UPSC, Jobs, Education Updates
```

Meta description stays the education/UPSC one already used on the homepage.

## Changes

1. **`index.html`**
   - `<title>` → the target title.
   - `og:title` → same.
   - `twitter:title` → same.
   - `meta description`, `og:description` → align with the student/education description.

2. **`src/utils/seo.tsx`**
   - Fix the double-brand bug: skip appending `| TheBulletinBriefs` when the title already contains the brand name. This stops the homepage rendering the brand twice.

3. **`src/pages/NewsHomepage.tsx`**
   - Keep the target title, and fix the canonical: it currently points at `${origin}/news` while the route is `/`. Change it to the homepage URL so Google attributes the title to the homepage.

## Technical notes

- No database or backend changes.
- `src/pages/Index.tsx` is not the `/` route (App.tsx maps `/` to `NewsHomepage`), so it is left alone.
- Static and rendered heads will match, so both plain crawlers and Googlebot see the same headline.

## After the change

Publish, then use Search Console's URL Inspection on the homepage and request re-indexing so Google picks up the restored title. Google can take a few days to update the displayed snippet, and it sometimes rewrites titles regardless of the tag.
