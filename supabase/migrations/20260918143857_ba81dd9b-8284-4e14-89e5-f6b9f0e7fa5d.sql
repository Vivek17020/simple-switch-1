CREATE TABLE public.telegram_channel_posts (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  update_id bigint NOT NULL UNIQUE,
  chat_id bigint NOT NULL,
  chat_title text,
  chat_username text,
  message_id bigint NOT NULL,
  text text,
  media_type text,
  media_file_id text,
  posted_at timestamptz,
  raw_update jsonb NOT NULL,
  status text NOT NULL DEFAULT 'new',
  article_id uuid REFERENCES public.articles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_telegram_channel_posts_status ON public.telegram_channel_posts (status, posted_at DESC);
CREATE INDEX idx_telegram_channel_posts_chat ON public.telegram_channel_posts (chat_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.telegram_channel_posts TO authenticated;
GRANT ALL ON public.telegram_channel_posts TO service_role;

ALTER TABLE public.telegram_channel_posts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins manage telegram posts"
ON public.telegram_channel_posts FOR ALL
TO authenticated
USING (public.is_admin())
WITH CHECK (public.is_admin());

CREATE TRIGGER update_telegram_channel_posts_updated_at
BEFORE UPDATE ON public.telegram_channel_posts
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();