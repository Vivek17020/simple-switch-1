# Telegram Pipeline on a Second Supabase Project (Manual Deploy)

## Goal

Deploy the two Telegram edge functions (`telegram-webhook`, `telegram-to-upsc`) on a **second Supabase project** that you create and deploy manually. The functions still read/write your **main** project's database, so the admin inbox, articles, and UPSC categories keep working exactly as before.

## How it works

```text
Telegram → telegram-webhook (on project B)
              ↓ writes to main project's DB (telegram_channel_posts)
Admin panel → telegram-to-upsc (on project B)
              ↓ verifies your admin login against main project
              ↓ creates article draft in main project's DB
```

Project B is only a compute host — no data lives there.

## What you do (manual steps)

1. Create a new Supabase project (any name, e.g. `tbb-telegram`).
2. In its dashboard → Edge Functions → create and deploy two functions, pasting the code I provide:
   - `telegram-webhook` (JWT verification **off** — it uses its own secret token)
   - `telegram-to-upsc` (JWT verification **off** — it checks the admin token in code)
3. In project B → Edge Functions → Secrets, add:
   - `SUPABASE_URL` = main project URL (`https://tadcyglvsjycpgsjkywj.supabase.co`)
   - `SUPABASE_ANON_KEY` = main project anon key
   - `SUPABASE_SERVICE_ROLE_KEY` = main project service role key
   - `TELEGRAM_API_KEY` = the Telegram connection key
   - `LOVABLE_API_KEY` = your Lovable AI key (needed by telegram-to-upsc)
4. Tell me project B's URL (e.g. `https://xyz.supabase.co`).

## What I do (code changes)

1. **Provide ready-to-paste function code** — a single file per function with the shared CORS helper inlined, so you can paste each into the Supabase dashboard editor without any imports breaking.
2. **Store project B's URL as a workspace secret** (`TELEGRAM_FUNCTIONS_URL`) once you give it to me.
3. **Update the admin inbox** (`src/pages/AdminTelegramInbox.tsx`) to call `telegram-to-upsc` at project B's URL directly (passing your login token), instead of `supabase.functions.invoke`.
4. **Re-register the Telegram webhook** to point at project B's `telegram-webhook` URL, with the same derived secret token.
5. **Verify end-to-end**: curl both function URLs (expect 401 without auth, not 404), then confirm the inbox page loads and the bot receives a test post.

## Notes

- The DB table `telegram_channel_posts` and the admin inbox page already exist on the main project — no changes needed there.
- Nothing is published automatically: drafts still require your review, scheduling still uses the existing 30-minute publish job.
- The old `supabase/functions/telegram-*` code stays in the repo as the source of truth; if the main project's function limit is ever freed, we can redeploy there and switch the URL back.
