ALTER TABLE public.user_pdf_documents
  ADD COLUMN IF NOT EXISTS drive_file_id text,
  ADD COLUMN IF NOT EXISTS drive_web_link text,
  ADD COLUMN IF NOT EXISTS drive_folder_path text,
  ADD COLUMN IF NOT EXISTS ingestion_mode text;

ALTER TABLE public.user_pdf_documents ALTER COLUMN storage_path DROP NOT NULL;

CREATE TABLE IF NOT EXISTS public.corpus_drive_folders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  path text NOT NULL,
  name text NOT NULL,
  drive_folder_id text NOT NULL,
  parent_drive_id text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS corpus_drive_folders_path_uidx ON public.corpus_drive_folders (path);

GRANT ALL ON public.corpus_drive_folders TO service_role;

ALTER TABLE public.corpus_drive_folders ENABLE ROW LEVEL SECURITY;