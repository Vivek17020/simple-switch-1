# Phase 4.5 — Mock Engine (PDF → reviewed question bank → mock test)

A separate feature from Phase 4 article linking. It adds an ingestion + review pipeline on top of the question bank that already exists, and reuses the practice player, scoring, and result screens unchanged.

## What already exists (verified)

- `exam_papers` already has `file_url`, `parsing_status`, `questions_count`, `parsed_at`, `year`, `tier`, `exam_title`.
- `exam_questions` already has `question_text`, `option_a..d`, `correct_option`, `explanation`, `subject`, `topic`, `difficulty`, `status`.
- The student player (`ExamPracticePage`) already does palette, mark-for-review, timer, autosave, resume, submit, negative marking, result, solutions, weak topics — and it reads only `status = 'approved'` questions.
- Admin → Exam Papers today only uploads a PDF file; nothing extracts questions. `ExamMockPage` already lists any paper that has approved questions as a mock.

So: no second question system, no second player. The only new things are ingestion, review, and a mock wrapper.

## Admin flow

```text
ExamBriefs → Mock Tests → New mock
  ↓ upload question PDF (+ optional separate answer-key PDF)
  ↓ pick exam, year / mock name, tier
  ↓ duration, marks per question, negative marking (prefilled from exam settings)
  ↓ Create draft  → paper row, parsing_status = 'draft'
  ↓ Extract       → parsing_status = 'parsing' → 'parsed'
  ↓ Review table  → edit / fix / flag
  ↓ Approve questions (bulk or individual)
  ↓ Publish mock  → status = 'published', visible under the exam
```

Nothing is student-visible until publish, and only questions with `status = 'approved'` ever load into the player.

## Extraction pipeline

```text
PDF → text layer extraction
    → if text is too sparse per page, fall back to sending page images for OCR
    → question segmentation (numbering, Q./1./(1) patterns, Hindi+English variants)
    → option detection A/B/C/D
    → answer-key matching (inline key, key at end of PDF, or separate key PDF)
    → subject/topic/difficulty classification
    → per-question validation → confidence flag
```

Implemented as one edge function `parse-exam-paper` that streams the PDF to Lovable AI (Gemini, which reads PDFs natively including scanned pages, so no separate OCR service) and asks for a strict JSON array of questions. Long papers are chunked page-range by page-range so a big PDF never hits a timeout, and each chunk's rows are inserted as they land, so a partial failure still leaves usable work.

Validation flags per question (stored so review can sort by them):
- missing or duplicate option
- no correct answer matched
- answer letter outside A–D
- question text shorter than a sane threshold
- duplicate of another question in the same paper

Anything flagged imports as `status = 'needs_review'`, never `approved`.

## Admin review screen

A table per draft mock:

| # | Question | A | B | C | D | Correct | Subject / Topic | Status |

- Inline edit for question, all four options, correct answer, explanation, subject, topic, difficulty.
- Row status: needs review / approved / rejected.
- Filters: only flagged, only unanswered-key, only approved.
- Bulk actions: approve selected, approve all unflagged, delete selected, renumber.
- A header bar showing "N of M approved" and a Publish button that is disabled until at least one question is approved, with a confirmation listing how many flagged questions will be excluded.
- Marks and negative marking are set at mock level (paper), defaulting from `exam_settings`, with a per-question marks override for papers that mix weightings.

## Student flow

Unchanged engine:

```text
/exambriefs/ssc-cgl → Mock Tests → SSC CGL Mock Test 1 → Start
  → existing player (palette, timer, mark for review, autosave, resume)
  → Submit → existing result: score, accuracy, weak topics, solutions, next practice
```

`ExamMockPage` gets updated to list only published mocks, showing question count, duration, marks, and negative marking, plus attempt state (not started / resume / retake with best score). Mocks with zero approved questions never appear.

## Data changes

New columns on `exam_papers` (no new tables for questions):
- `paper_type` text default `'pyq'` — `'pyq' | 'mock'`
- `status` text default `'draft'` — `'draft' | 'ready' | 'published'`
- `duration_minutes` int, `marks_per_question` numeric, `negative_marking` numeric (per-mock overrides of exam settings)
- `answer_key_url` text, `parse_error` text, `parse_meta` jsonb (page count, extraction method used, model confidence)

New columns on `exam_questions`:
- `validation_flags` text[] and `extraction_confidence` numeric
- `marks` numeric null (per-question override)

Existing `status` on `exam_questions` gains `'needs_review'` / `'rejected'` alongside `approved`. Public read policies stay restricted to approved questions on published papers; drafts stay admin-only.

## Traffic, site and AdSense safety

- Mock pages are `noindex, follow` until a mock has a real approved question set, then indexable with a unique intro, breadcrumb, and structured data — no thin auto-generated pages entering the index.
- No verbatim copyrighted answer keys are republished wholesale; explanations are stored per question and shown after submission, which keeps the page a genuine practice tool rather than a scraped PDF mirror.
- The player and result pages already carry real interactive content, so ad placement stays on substantive pages only; no ads on the empty-state or draft screens.
- Uploaded PDFs live in a private storage bucket; only extracted, reviewed text becomes public — the source PDF is not exposed as a public download unless the admin explicitly marks it downloadable.

## Build order

1. Migration: the paper/question columns above, plus a private `exam-papers` storage bucket and its policies.
2. `parse-exam-paper` edge function: chunked extraction, answer-key merge, validation flags.
3. Admin: "Mock Tests" tab under Admin → ExamBriefs — create draft, upload, configure, trigger extraction with live progress.
4. Admin: review table with inline edit, bulk approve, publish gate.
5. Student: `ExamMockPage` lists published mocks with duration/marks/attempt state; start routes into the existing player with the mock's duration and negative marking applied.
6. Result page: confirm weak-topic and next-practice output works from mock attempts (same tables), no new result screen.

## Out of scope for 4.5

Official-source monitoring, auto-ingestion from exam websites, and AI-generated (as opposed to AI-extracted) questions. Those come after this pipeline is proven.
