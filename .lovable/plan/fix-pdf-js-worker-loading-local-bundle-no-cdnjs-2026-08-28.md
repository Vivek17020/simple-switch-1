# Fix PDF.js worker loading (local bundle, no cdnjs)

## Problem
`pdfjs-dist@5.4.394` is installed locally, but the worker is loaded from
`https://cdnjs.cloudflare.com/ajax/libs/pdf.js/<version>/pdf.worker.min.js`.
That path does not exist for v5 (v5 ships `.mjs` only), so the dynamic import fails and PDF.js falls back to a fake worker, which then errors on Start Ingestion.

## Fix
Add one shared helper that configures the worker from the installed package, bundled by Vite:

```ts
// src/lib/pdfjs-worker.ts
import * as pdfjsLib from "pdfjs-dist";
import workerSrc from "pdfjs-dist/build/pdf.worker.min.mjs?url";
pdfjsLib.GlobalWorkerOptions.workerSrc = workerSrc;
```

Then replace the cdnjs line with `import "@/lib/pdfjs-worker";` in:
- `src/lib/exam-pdf-extract.ts` (the corpus path)
- `src/lib/ats/parse-resume.ts`
- `src/pages/tools/PdfToPpt.tsx`, `PdfToJpg.tsx`, `PdfToExcel.tsx`

The tool pages are included because they carry the same broken URL; if you prefer, I can limit the change strictly to the corpus file.

## Not changed
Extraction contract (`page`/`text`/`density`), density threshold 120, OCR selection, rasterization, `corpus-register` / `corpus-ingest` / `corpus-embed` / `ocr-exam-pages`, all database schema and RLS, student upload flow, `UploadTab.tsx`, ai-tutor-chat, ExamBriefs, sitemap and public routes.

## Verification
1. Typecheck + production build.
2. Grep built output and source for the cdnjs pdf.js worker URL — expect none.
3. Browser test at `/admin/corpus` as an admin: upload a small PDF, click Start Ingestion, confirm no "fake worker" error, correct page count, chunks created, embedding stage reached, and that low-density pages still route to OCR.
