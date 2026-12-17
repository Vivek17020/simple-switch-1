# Retire Social Downloader Pages

## Build
- Remove Instagram and YouTube Shorts downloader pages, their cross-links, and the empty social-video hub from the public tools listings, app routes, and tools sitemap.
- Return a permanent 410 response for both old downloader URLs before the single-page app shell can load; redirect the former video-tools hub to `/tools`.
- Leave existing student-friendly tools in place; do not change site-wide AdSense settings or build new tools in this task.

## Technical details
- Add a small regression test for the legacy URL responses and confirm retired pages are absent from listings and sitemap output.
