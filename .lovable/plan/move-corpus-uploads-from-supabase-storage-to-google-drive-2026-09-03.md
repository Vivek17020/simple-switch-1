# Move corpus uploads from Supabase Storage to Google Drive

Files uploaded at `/admin/corpus` will be stored in your own Google Drive, filed automatically into
`Exam / Subject / Chapter` folders. Supabase keeps only metadata and the extracted text chunks — no PDF bytes.

## Folder layout in Drive

```text
ExamBriefs Corpus/            <- single root folder, created once
  SSC GD Constable/           <- exam (from the Exam dropdown)
    Physics/                  <- subject
      Rotational Motion/      <- chapter (or "General" when no chapter picked)
        rotational-motion.pdf
```

Folders are created only when missing and reused afterwards, so re-uploading to the same
exam/subject/chapter never makes duplicate folders. Filenames get a short hash suffix when a
name already exists in the folder.

## Upload flow (what changes for you)

1. Pick exam → subject → chapter → title, choose a file, press Start (unchanged UI, plus a
   Drive link column in the library).
2. The browser reads the file locally, computes its hash and — for PDFs — extracts page text
   right from the file in memory (no download round-trip, so ingestion actually gets faster).
3. The file is sent to a new admin-only edge function that creates/finds the Drive folders and
   uploads it, then returns the Drive file id and view link.
4. The existing register → ingest → embed → extract pipeline runs exactly as today, with the
   Drive file id stored instead of a storage path.

## File type handling

- **PDF** — stored in Drive, text extracted as today (native text layer + OCR fallback for scans).
- **DOCX** — stored in Drive, text extracted server-side and fed to the same chunker as
  one logical "page" per section, so it flows through the existing knowledge pipeline.
- **Images (jpg/png/webp)** — stored in Drive and OCR'd through the existing `ocr-exam-pages`
  path, one page per image.
- **Anything else** — stored in Drive as reference material, listed in the library with a
  "reference only" badge and skipped by ingestion (no failed/stuck rows).

## Duplicate handling

Content hash stays the deduplication key. Re-uploading identical content returns the existing
document and its Drive link instead of a second copy.

## Technical details

- **Connector**: link the Lovable Google Drive app connector (a connect card will appear). All
  Drive calls go through the connector gateway from edge functions only — never the browser.
- **New edge function `corpus-drive-upload`**: `requireAdmin` (reuses `_shared/corpus-auth.ts`),
  validates exam/subject/chapter names, resolves the folder chain via
  `GET /drive/v3/files?q=name=... and mimeType=application/vnd.google-apps.folder and '<parent>' in parents`,
  creates missing folders with `POST /drive/v3/files`, then uploads bytes with
  `POST /upload/drive/v3/files?uploadType=multipart`. Returns `{ file_id, web_view_link, folder_path }`.
  Registered in `supabase/config.toml` with `verify_jwt = false`.
- **Folder cache table** `corpus_drive_folders (id, drive_folder_id, parent_drive_id, name, path, created_at)`
  with a unique index on `path`, RLS enabled, service-role only + `GRANT ALL ... TO service_role`,
  so repeat uploads skip the Drive lookup.
- **Schema**: add `drive_file_id text`, `drive_web_link text`, `drive_folder_path text`,
  `ingestion_mode text` to `user_pdf_documents`. `storage_path` becomes nullable and is kept for
  the documents already ingested.
- **`src/lib/exam-pdf-extract.ts`**: `extractPdfText` / `renderPagesAsJpeg` accept a `File`/
  `ArrayBuffer` in addition to the current `bucket/path` string, so extraction no longer requires
  Supabase Storage. Retry of an older Drive-backed document downloads the bytes through a new
  `corpus-drive-fetch` branch of the same function (`alt=media`, admin-gated).
- **`src/hooks/use-admin-corpus.ts`**: replace `supabase.storage.upload` with the Drive upload
  call, keep hash → register → ingest → embed order, add type routing (pdf / docx / image / other).
- **DOCX text**: parsed server-side inside `corpus-drive-upload`'s sibling helper using `mammoth`
  via `npm:` specifier in Deno, producing `{page, text}` blocks for the existing chunker.
- **`src/pages/AdminCorpus.tsx`**: accept the wider file types, show the destination folder path
  before upload and a Drive link per document in the library.
- Existing Supabase `admin-corpus` bucket is left in place (old documents keep working); no new
  writes go to it.

## Verification

Upload one PDF, one DOCX and one scanned image under a chosen exam/subject/chapter; confirm the
Drive folder tree, the chunks in `document_embeddings`, the stage reaching `awaiting_embedding`,
a duplicate re-upload being rejected cleanly, and retry working from the Drive-stored copy.
