# Fix mock question extraction: free, tiered PDF pipeline

## What is actually broken today

`parse-exam-paper` fails on every run. The edge function log shows only `ERROR parse-exam-paper Extraction failed` — the generic fallback, meaning the request never produced a usable model response. Two concrete defects in that file:

- It sends the AI key as a `Lovable-API-Key` header. Every working function in this project (e.g. `generate-article-mcqs`) uses `Authorization: Bearer ${LOVABLE_API_KEY}`, which is the format the gateway accepts.
- It requests model `google/gemini-3.6-flash`, which is not a model id the gateway serves.

On top of that it base64-inlines the entire PDF in one request inside the function, which is the part that will keep dying on big papers even after the header and model are fixed (memory + single long generation, no chunking).

## Why "convert to Word / Google Docs" is not the right primary route

The Google Docs connector authenticates *your* Google account and can only read documents that already exist in that Drive. To use it you would have to upload each paper to Drive, convert it, then read it back — three network hops, an OAuth connection to maintain, and it still returns plain prose that has to be segmented into questions anyway. It also does nothing extra for text-based PDFs, because the text is already in the file.

The genuinely free win is doing the text extraction **in the admin's browser**, where `pdfjs-dist` (already a dependency in this project, used by the PDF tools) can read the text layer at zero cost and zero AI credits.

## The plan: three tiers, cheapest first

```text
Tier 1  browser: pdf.js text layer  →  free, no AI
        rule-based segmentation (Q1./1./(1)/Hindi numerals, A-D options,
        answer key table at the end)  →  free
        good papers finish here at zero cost

Tier 2  leftovers only: text-only AI pass on the unparsed chunks
        (cheap — text in, JSON out, no PDF upload)

Tier 3  scanned / image-only pages: pdf.js renders those pages to canvas
        images in the browser, sends only those page images for OCR
```

Tier 1 handles the majority of SSC/RRB/state PDFs, which have a real text layer. AI only ever sees what the rules could not parse, so cost is near zero and scales with paper quality rather than paper size.

### Tier 1 — browser extraction + rule parser (free)

- New `src/lib/exam-pdf-extract.ts`: load the PDF with pdfjs, per page pull text items with their x/y positions, rebuild lines in reading order, and report a per-page text density so we know which pages are scans.
- New `src/lib/exam-question-parser.ts`: pure functions, unit-testable.
  - Split on question markers: `1.`, `Q1.`, `Q.1`, `(1)`, `1)`, Devanagari numerals.
  - Detect options `(a)/(A)/1./अ` etc., tolerate options on one line or four lines.
  - Detect a trailing answer-key block (`1-A 2-C 3-B`, or a two-column table) and merge by question number.
  - Emit `{ questions, unparsedChunks, keyMatched, pageDensity }`.
- The admin extract action runs this first and shows "142 of 150 questions parsed locally, 8 need AI, 0 scanned pages" before spending anything.

### Tier 2 — text-only AI repair

Rewrite `parse-exam-paper` to accept **text chunks**, not a PDF:
- Fix the header to `Authorization: Bearer` and the model to `google/gemini-2.5-flash`.
- Body: `{ paperId, chunks: string[], answerKeyText?: string }`, each chunk capped (~12k chars), looped server-side with per-chunk insert so one bad chunk cannot lose the rest.
- Same strict `{"questions":[...]}` JSON contract and the existing `validate()` flags, unchanged.

### Tier 3 — OCR only for scanned pages

- For pages whose text density is below threshold, the browser rasterises just those pages via pdf.js canvas at ~150 DPI, JPEG-compresses them, and posts them to a new `ocr-exam-pages` function that sends the images to Gemini vision and returns text, which then re-enters the Tier 1/2 parser.
- Never rasterise a whole paper — only the pages that actually need it.

### Admin experience

`AdminExamBriefs` → Mock Tests extract flow becomes a visible pipeline:

```text
[Extract]  →  reading PDF (local, free)          142 parsed
           →  8 chunks need AI          [Run AI pass]
           →  3 scanned pages           [Run OCR]
           →  review table (existing screen, unchanged)
```

Each stage is a separate confirm, so nothing costs credits without the admin clicking. Failures name the stage and leave already-parsed questions in place. Everything still lands as `needs_review` and goes through the existing review + approve + publish gate, so no unreviewed question ever reaches the player.

## Connector answer, plainly

No connector is needed for this. Google Docs/Drive would add an OAuth dependency and an upload round-trip without parsing questions for you. If you later want a manual escape hatch for one stubborn paper, opening it in Docs and pasting the text into a "paste text" box in the review screen gives you the same result — I will add that paste box as part of this work, since it is a few lines and covers the worst case.

## Technical notes

- Files touched: `supabase/functions/parse-exam-paper/index.ts` (rewrite to text input, fix auth header and model), new `supabase/functions/ocr-exam-pages/index.ts`, new `src/lib/exam-pdf-extract.ts` and `src/lib/exam-question-parser.ts`, `src/hooks/use-exam-mocks.ts` (extract mutation becomes staged), and the Mock Tests admin components.
- No schema change required: `validation_flags`, `extraction_confidence`, `parse_meta`, `parse_error` already exist and are enough to record which tier produced each question.
- pdfjs worker is configured the same way the existing PDF tools do it, so no new dependency and no new bundle setup.
