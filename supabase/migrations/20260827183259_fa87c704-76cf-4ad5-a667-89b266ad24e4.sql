
ALTER TABLE public.user_pdf_documents
  ADD COLUMN IF NOT EXISTS document_hash text,
  ADD COLUMN IF NOT EXISTS processing_stage text,
  ADD COLUMN IF NOT EXISTS processing_started_at timestamptz,
  ADD COLUMN IF NOT EXISTS processing_completed_at timestamptz,
  ADD COLUMN IF NOT EXISTS chunks_count integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS embedded_chunks_count integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS pages_with_text integer,
  ADD COLUMN IF NOT EXISTS total_characters integer,
  ADD COLUMN IF NOT EXISTS source_label text,
  ADD COLUMN IF NOT EXISTS academic_year text,
  ADD COLUMN IF NOT EXISTS description text,
  ADD COLUMN IF NOT EXISTS document_type text,
  ADD COLUMN IF NOT EXISTS chapter_id uuid REFERENCES public.chapters_and_topics(id) ON DELETE SET NULL;

CREATE UNIQUE INDEX IF NOT EXISTS user_pdf_documents_admin_hash_uidx
  ON public.user_pdf_documents (document_hash)
  WHERE ownership_type = 'admin_corpus' AND document_hash IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS document_embeddings_chunk_identity_uidx
  ON public.document_embeddings (document_id, page_number, chunk_index)
  WHERE document_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS document_embeddings_document_id_idx
  ON public.document_embeddings (document_id);

CREATE POLICY "Admins read admin corpus files"
  ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'admin-corpus' AND public.is_admin());

CREATE POLICY "Admins write admin corpus files"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'admin-corpus' AND public.is_admin());

CREATE POLICY "Admins update admin corpus files"
  ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'admin-corpus' AND public.is_admin())
  WITH CHECK (bucket_id = 'admin-corpus' AND public.is_admin());

CREATE POLICY "Admins delete admin corpus files"
  ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'admin-corpus' AND public.is_admin());
