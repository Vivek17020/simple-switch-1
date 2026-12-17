ALTER TABLE public.hackathon_submissions
  ADD COLUMN telegram_notification_status text NOT NULL DEFAULT 'pending'
    CHECK (telegram_notification_status IN ('pending', 'sending', 'sent', 'failed')),
  ADD COLUMN telegram_message_id bigint;

REVOKE INSERT ON public.hackathon_submissions FROM anon, authenticated;
GRANT INSERT (submitted_by_name, submitted_by_email, submitted_by_role, organizer_name, official_url, source_url, event_data)
  ON public.hackathon_submissions TO anon, authenticated;
GRANT ALL ON public.hackathon_submissions TO service_role;