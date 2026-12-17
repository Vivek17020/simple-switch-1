DROP INDEX IF EXISTS public.document_embeddings_chunk_identity_uidx;
CREATE UNIQUE INDEX document_embeddings_chunk_identity_uidx
  ON public.document_embeddings (document_id, page_number, chunk_index);