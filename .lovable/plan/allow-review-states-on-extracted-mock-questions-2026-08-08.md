# Allow review states on extracted mock questions

Relax three validation rules on the exam questions table so extracted-but-unverified questions can be saved and fixed during review, without breaking the existing extraction fallback path.

## What changes

- Review status: `needs review`, `approved`, `rejected` become valid, alongside the existing `complete` / `incomplete` values already in use.
- Difficulty: accepts lowercase `easy` / `medium` / `hard` as well as the older `Easy` / `Moderate` / `Hard` labels.
- Correct answer: may be empty for questions extracted without a confirmed answer key, and is accepted in either upper or lower case (A–D).

## Keeping the fallback working

The existing local/text-based extraction fallback writes `complete` / `incomplete` and can leave the answer unset. Those values stay valid, so the fallback keeps working exactly as it does today; the change is purely additive.

## Technical detail

One migration replacing three check constraints on `public.exam_questions`:

```sql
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
```

No table structure, RLS, grant, or application-code changes. Student-facing screens continue to read only `approved` questions, so newly saved `needs_review` rows stay invisible until reviewed.
