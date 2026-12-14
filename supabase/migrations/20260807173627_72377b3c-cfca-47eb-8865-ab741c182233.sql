ALTER TABLE public.exam_daily_mix_config ADD COLUMN IF NOT EXISTS exam_id uuid REFERENCES public.exam_master(id) ON DELETE CASCADE;

CREATE UNIQUE INDEX IF NOT EXISTS exam_daily_mix_config_global_active_idx
  ON public.exam_daily_mix_config ((1))
  WHERE exam_id IS NULL AND is_active = true;

CREATE UNIQUE INDEX IF NOT EXISTS exam_daily_mix_config_exam_active_idx
  ON public.exam_daily_mix_config (exam_id)
  WHERE exam_id IS NOT NULL AND is_active = true;