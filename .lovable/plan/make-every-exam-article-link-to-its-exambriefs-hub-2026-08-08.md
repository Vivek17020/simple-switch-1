# Make every exam article link to its ExamBriefs hub

## What's happening now

On the SSC GD eligibility article the right rail is empty. Confirmed causes:

- That article has no editorial exam link rows, so matching falls back to tags/title.
- The exam in the catalogue is named **"SSC GD Constable"** (slug `ssc-gd-constable`), while the article says "SSC GD". The current matcher only accepts the *full* exam name or full slug as an exact phrase, so "SSC GD" never matches and the card renders nothing.
- When no exam matches, the rail shows nothing at all — no fallback.

The same gap will hit any article using a common short form (SSC GD, RRB NTPC variants, IBPS PO/Clerk shorthand, CAPF, etc.).

## The fix

1. **Smarter exam matching** (in the rail's matching logic)
   - Build alias candidates automatically from each exam: full name, slug words, name minus generic trailing words ("Constable", "Exam", "Recruitment", "Officer"), and the acronym form.
   - Add a small curated alias map for known shorthands (e.g. `ssc gd` → SSC GD Constable, `ssc gd constable`, `gd constable`).
   - Keep longest-match-wins so "SSC CGL" still beats bare "SSC".
   - Match against tags first, then title, then the article's category/keywords.

2. **Category fallback so no exam article is left without a path**
   - If no specific exam matches but the article clearly belongs to an exam family (tags/title mention SSC, Banking/IBPS/SBI, Railway/RRB, Teaching/CTET, Defence, State PSC, Police), show a compact card linking to `/exambriefs/category/<slug>` with proper naming ("Explore SSC Exam Hubs").
   - If even the family is unclear, keep showing nothing (unchanged behaviour for non-exam news).

3. **Proper naming in the card**
   - Card heading uses the real exam name from the catalogue ("Continue SSC GD Constable Preparation"), and rows read "SSC GD Constable Previous Year Papers" / "SSC GD Constable Mock Test" — links go to `/exambriefs/<slug>`, `/exambriefs/<slug>/papers`, `/exambriefs/<slug>/mock`.
   - Add a top row linking to the exam hub itself, which is currently missing.

4. **Future articles**
   - Because matching is derived from the live exam catalogue plus aliases, any new exam added to the catalogue and any new article mentioning it are covered automatically — no per-article work.
   - Editorial links, when present, still win over automatic matching.

## Technical notes

- Changes are confined to `src/hooks/use-article-exam-rail.ts` (alias generation + family fallback return type) and `src/components/exambriefs/ContinuePreparationRail.tsx` (hub row, category fallback card).
- Category slugs reuse the existing `src/pages/exambriefs/exam-categories.ts` definitions.
- No database or schema changes; all read-only queries stay as they are.
- The rail is desktop-only (`xl:` breakpoint) today; this plan keeps that unless you want it on mobile too.
