ALTER TABLE public.telegram_channel_posts
  ADD COLUMN IF NOT EXISTS ai_status text NOT NULL DEFAULT 'pending',
  ADD COLUMN IF NOT EXISTS ai_kind text,
  ADD COLUMN IF NOT EXISTS ai_title text,
  ADD COLUMN IF NOT EXISTS ai_summary text,
  ADD COLUMN IF NOT EXISTS ai_error text,
  ADD COLUMN IF NOT EXISTS draft_table text,
  ADD COLUMN IF NOT EXISTS draft_id uuid,
  ADD COLUMN IF NOT EXISTS bot_message_id bigint,
  ADD COLUMN IF NOT EXISTS media_url text,
  ADD COLUMN IF NOT EXISTS processed_at timestamptz;

CREATE INDEX IF NOT EXISTS idx_telegram_posts_ai_status ON public.telegram_channel_posts (ai_status);