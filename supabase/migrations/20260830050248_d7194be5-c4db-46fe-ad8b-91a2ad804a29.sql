REVOKE ALL ON public.knowledge_content_revisions FROM anon;
REVOKE ALL ON public.knowledge_qa_reviews FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.knowledge_content_revisions TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.knowledge_qa_reviews TO authenticated;
GRANT ALL ON public.knowledge_content_revisions TO service_role;
GRANT ALL ON public.knowledge_qa_reviews TO service_role;