ALTER TABLE public.exam_questions DROP CONSTRAINT IF EXISTS exam_questions_status_check;
ALTER TABLE public.exam_questions
  ADD CONSTRAINT exam_questions_status_check
  CHECK (status IN ('complete','incomplete','needs_review','approved','rejected'));

ALTER TABLE public.exam_questions DROP CONSTRAINT IF EXISTS exam_questions_difficulty_check;
ALTER TABLE public.exam_questions
  ADD CONSTRAINT exam_questions_difficulty_check
  CHECK (difficulty IS NULL OR difficulty IN ('Easy','Moderate','Hard','easy','medium','hard'));

ALTER TABLE public.exam_questions DROP CONSTRAINT IF EXISTS exam_questions_correct_option_check;
ALTER TABLE public.exam_questions
  ADD CONSTRAINT exam_questions_correct_option_check
  CHECK (correct_option IS NULL OR upper(correct_option::text) IN ('A','B','C','D'));