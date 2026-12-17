# Fix corpus ingestion failure (ON CONFLICT error)

## What's actually failing

The upload reaches the server fine — this is not a deployment or CORS problem. The `corpus-ingest` function logs show, on every recent attempt:

```text
corpus-ingest there is no unique or exclusion constraint matching the ON CONFLICT specification
```

Confirmed cause: the chunk-identity index on `document_embeddings` is a **partial** unique index:

```text
CREATE UNIQUE INDEX document_embeddings_chunk_identity_uidx
  ON public.document_embeddings (document_id, page_number, chunk_index)
  WHERE (document_id IS NOT NULL)
```

`corpus-ingest` upserts with `onConflict: "document_id,page_number,chunk_index"`. Postgres cannot match a plain `ON CONFLICT (cols)` to a partial index, so every chunk write throws, the function returns 500, and the browser surfaces "Failed to send request to edge function". The document then stays stuck with 0 chunks.

The table currently holds 0 rows, so no data is at risk.

## Fix

1. Migration: drop `document_embeddings_chunk_identity_uidx` and recreate it as a **full** (non-partial) unique index on `(document_id, page_number, chunk_index)`. Rows with a NULL `document_id` are unaffected because NULLs stay distinct in a unique index.
2. No change to `corpus-ingest` logic, RLS, grants, or the student-notes paths.

## Verification

- Re-run the upload at `/admin/corpus` with the new PDF.
- Confirm rows land in `document_embeddings` with per-page `chunk_index`, and the document advances to `processing_stage = awaiting_embedding` with `chunks_count`, `pages_with_text`, `total_characters` populated.
- Press Retry once on the same document to confirm the upsert path is now idempotent (counts unchanged, no error).
- Check `corpus-ingest` and `corpus-embed` logs are clean afterwards.

If a different error appears after this fix (for example an embedding-dimension or OCR failure), I'll report it with the exact log line rather than guessing.
