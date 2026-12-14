
ALTER TABLE public.exam_resources
  ADD CONSTRAINT exam_resources_exam_url_unique UNIQUE (exam_id, url);

REVOKE EXECUTE ON FUNCTION public.acquire_exam_job_lease(TEXT, INTEGER) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.release_exam_job_lease(TEXT, JSONB) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.acquire_exam_job_lease(TEXT, INTEGER) TO service_role;
GRANT EXECUTE ON FUNCTION public.release_exam_job_lease(TEXT, JSONB) TO service_role;
