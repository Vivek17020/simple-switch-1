/**
 * Deno Deploy entrypoint for the admin question generator.
 *
 * The handler itself is unchanged — it lives in supabase/functions and is
 * imported here so the Supabase and Deno Deploy deployments never diverge.
 * Required env vars on Deno Deploy:
 *   SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY, LOVABLE_API_KEY
 */
import "../supabase/functions/knowledge-question-generate/index.ts";
