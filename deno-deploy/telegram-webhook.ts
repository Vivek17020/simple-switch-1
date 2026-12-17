/**
 * Deno Deploy entrypoint for the Telegram webhook handler.
 *
 * The handler itself is unchanged — it lives in supabase/functions and is
 * imported here so the Supabase and Deno Deploy deployments never diverge.
 * Required env vars on Deno Deploy:
 *   SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, TELEGRAM_API_KEY
 */
import "../supabase/functions/telegram-webhook/index.ts";
