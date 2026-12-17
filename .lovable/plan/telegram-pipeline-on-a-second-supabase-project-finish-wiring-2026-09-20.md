# Telegram Pipeline on a Second Supabase Project — Finish Wiring

## Status

Done: `manual-deploy/telegram-webhook.ts` and `manual-deploy/telegram-to-upsc.ts` — paste-ready single files for the second Supabase project (CORS inlined, no shared imports).

Remaining: point the app at project B and re-register the Telegram webhook.

## Your manual steps (unchanged)

1. Create a new Supabase project (e.g. `tbb-telegram`).
2. Dashboard → Edge Functions → create `telegram-webhook` and `telegram-to-upsc`, paste the file contents, deploy both with JWT verification **off**.
3. Add secrets on that project: `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` (main project values), `TELEGRAM_API_KEY`, `LOVABLE_API_KEY`.
4. Send me the new project's URL (e.g. `https://xyz.supabase.co`).

## What I do once you give me project B's URL

1. **Store the URL** — save project B's functions base URL as a secret/config value (`VITE_TELEGRAM_FUNCTIONS_URL` for the frontend call, since it is not sensitive).
2. **Update the admin inbox** (`src/pages/AdminTelegramInbox.tsx`) — replace `supabase.functions.invoke("telegram-to-upsc")` with a direct `fetch` to `${VITE_TELEGRAM_FUNCTIONS_URL}/functions/v1/telegram-to-upsc`, passing the current session's access token as `Authorization: Bearer <token>` (fetched via `supabase.auth.getSession()`).
3. **Re-register the webhook** — call Telegram `setWebhook` through the connector gateway pointing at project B's `telegram-webhook` URL, with the same derived secret token, then confirm with `getWebhookInfo`.
4. **Verify end-to-end**:
   - curl both project B function URLs — expect 401 without auth (not 404).
   - Load the Telegram inbox page and confirm it renders.
   - Send a test post to the channel and confirm it lands in `telegram_channel_posts`.

## Notes

- No changes to the main project's database, the `telegram_channel_posts` table, or the publish scheduler.
- Drafts still require your review; nothing publishes automatically.
- The old `supabase/functions/telegram-*` code stays as source of truth; the URL switch is one config value if we ever move back.
