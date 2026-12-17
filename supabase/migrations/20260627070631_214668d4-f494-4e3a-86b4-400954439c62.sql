
-- Implemented AI recommendations
CREATE TABLE public.gsc_implemented_recommendations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  rec_type text NOT NULL,
  rec_key text NOT NULL,
  title text,
  payload jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (rec_type, rec_key)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.gsc_implemented_recommendations TO authenticated;
GRANT ALL ON public.gsc_implemented_recommendations TO service_role;
ALTER TABLE public.gsc_implemented_recommendations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins manage implemented recs" ON public.gsc_implemented_recommendations
  FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- Admin chatbot threads
CREATE TABLE public.admin_chat_threads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  title text NOT NULL DEFAULT 'New chat',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.admin_chat_threads TO authenticated;
GRANT ALL ON public.admin_chat_threads TO service_role;
ALTER TABLE public.admin_chat_threads ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins manage own chat threads" ON public.admin_chat_threads
  FOR ALL TO authenticated
  USING (public.is_admin() AND auth.uid() = user_id)
  WITH CHECK (public.is_admin() AND auth.uid() = user_id);

-- Admin chatbot messages
CREATE TABLE public.admin_chat_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  thread_id uuid NOT NULL REFERENCES public.admin_chat_threads(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  role text NOT NULL CHECK (role IN ('user','assistant','system')),
  content text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_admin_chat_messages_thread ON public.admin_chat_messages(thread_id, created_at);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.admin_chat_messages TO authenticated;
GRANT ALL ON public.admin_chat_messages TO service_role;
ALTER TABLE public.admin_chat_messages ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins manage own chat messages" ON public.admin_chat_messages
  FOR ALL TO authenticated
  USING (public.is_admin() AND auth.uid() = user_id)
  WITH CHECK (public.is_admin() AND auth.uid() = user_id);
