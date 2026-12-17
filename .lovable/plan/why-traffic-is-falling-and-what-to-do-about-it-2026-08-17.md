# Why traffic is falling — and what to do about it

I pulled 90 days of live Search Console data for `thebulletinbriefs.in`. Here is what it actually shows.

## What the data says

**1. Impressions are flat-to-down, but clicks collapsed.**

| Period | Clicks/day | Impressions/day | Avg position |
| --- | --- | --- | --- |
| Mid-July (peak) | 90–130 | ~7,000 | 7–9 |
| Aug 1–7 | 35–65 | ~5,200 | 10–12 |
| Aug 12–15 | 17–42 | ~4,700 falling to 3,300 | 16 → 23 |

Average position degraded steadily from ~8 on Jul 18 to **22.9 on Aug 15**. That is a ranking slide, not a seasonality dip.

**2. Chronic click-through problem, independent of the slide.**
Last 14 days by page:

| Page | Impressions | Position | CTR |
| --- | --- | --- | --- |
| ssc-gd-previous-year-papers…pdf-download | 2,857 | 7.7 | **6.6%** |
| ssc-cgl-marking-scheme… | 2,749 | 9.3 | 0.15% |
| ssc-mts-medical-examination… | 2,666 | 5.5 | 1.1% |
| ssc-gd-medical-exam… | 2,640 | 8.2 | 0.34% |
| ssc-gd-physical-eligibility… | 2,428 | 5.8 | 0.16% |

Pages sitting at position 5–9 should earn 5–10% CTR. They earn 0.2–1%. Only the PDF-download page performs — because its title matches exactly what the searcher wants. The rest rank for queries their titles/snippets don't answer, so Google shows them and users skip them. Sustained skipping is also one of the ways a slide like the one above gets reinforced.

**3. Your winning intent is narrow and clear.** Nearly every clicking query is "ssc gd question paper pdf download (hindi) 2026" variants. Exam PDFs/answer keys convert; generic explainer articles do not.

## What I do not yet know

The position slide starting ~Aug 11 has two plausible causes, and the code state alone cannot tell them apart:
- a Google-side ranking/quality shift affecting the whole site, or
- an on-site regression (canonical, sitemap, or template change) from the ExamBriefs work shipped Aug 7–14.

Step 1 below is designed to settle that before we change anything else.

## Plan

**1. Connect Semrush.** Your Semrush account already exists in the workspace but is not linked to this project. I'll link it so the Performance Insights demand data (search volume, difficulty, competitor gaps) stops showing "unavailable" and the AI action plan can reason about demand, not just your own impressions.

**2. Diagnose the slide (evidence first, no fixes yet).**
- Run URL Inspection on the top 20 impression-earning URLs to check indexed state, canonical mismatch, and last crawl date.
- Compare Jul 15–28 vs Aug 2–15 per page and per query, so we see whether the drop is broad (site-wide/Google) or concentrated in pages touched recently.
- Check the live sitemap and canonical output for the article template against what Google reports.

**3. Fix the CTR gap on the five pages above.**
Rewrite title tags and meta descriptions to match the query intent they actually rank for (each of those pages has 2,400–2,900 impressions/14 days — closing the gap to even 3% CTR is roughly 400 extra clicks per fortnight). Add the concrete hooks that already work: year, "PDF download", "Hindi", "with answer key".

**4. Double down on the pattern that works.**
The PDF/answer-key intent is the site's proven winner. Build out that cluster (per-exam, per-shift, per-year paper pages with real downloadable PDFs) rather than more explainer articles.

**5. Wire the findings back into Performance Insights.**
Feed the per-page CTR gap and indexing results from step 2 into the existing SEO intelligence tab so the 14-day action plan is driven by this evidence instead of generic advice.

## Technical notes

- GSC property used: `sc-domain:thebulletinbriefs.in` (domain property, covers www).
- Semrush link uses the existing workspace OAuth connection; `semrush-insights` already targets the gateway and defaults to the `in` database, so no code change is needed after linking.
- URL inspection runs through the existing throttled sampler in `gsc-performance` (20 URLs/run, 24h per-URL cache) to stay inside the API quota.
- Title/meta rewrites touch the article records, not the template.
