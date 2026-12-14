/**
 * telegram-webhook — paste-ready single file for the SECOND Supabase project.
 *
 * Receives Telegram channel/group posts and stores them in the MAIN project's
 * telegram_channel_posts table. Set these secrets on the second project:
 *   SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY  (main project values)
 *   TELEGRAM_API_KEY                         (Lovable Telegram connection key)
 *
 * Deploy with JWT verification OFF (Telegram sends its own secret token,
 * not a Supabase JWT).
 */
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

async function deriveSecret(connectionKey: string): Promise<string> {
  const data = new TextEncoder().encode(`telegram-webhook:${connectionKey}`);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return btoa(String.fromCharCode(...new Uint8Array(digest)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function safeEqual(a: string | null, b: string): boolean {
  if (!a || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405 });

  const connectionKey = Deno.env.get('TELEGRAM_API_KEY');
  if (!connectionKey) return new Response('TELEGRAM_API_KEY not configured', { status: 500 });

  const expected = await deriveSecret(connectionKey);
  if (!safeEqual(req.headers.get('X-Telegram-Bot-Api-Secret-Token'), expected)) {
    return new Response('Unauthorized', { status: 401 });
  }

  const update = await req.json().catch(() => null);
  if (!update || typeof update.update_id !== 'number') {
    return new Response(JSON.stringify({ ok: true, ignored: true }), {
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const msg = update.channel_post ?? update.edited_channel_post ?? update.message ?? update.edited_message;
  if (!msg?.chat?.id) {
    return new Response(JSON.stringify({ ok: true, ignored: true }), {
      headers: { 'Content-Type': 'application/json' },
    });
  }

  let mediaType: string | null = null;
  let mediaFileId: string | null = null;
  if (Array.isArray(msg.photo) && msg.photo.length) {
    mediaType = 'photo';
    mediaFileId = msg.photo[msg.photo.length - 1]?.file_id ?? null;
  } else if (msg.document) {
    mediaType = 'document';
    mediaFileId = msg.document.file_id;
  } else if (msg.video) {
    mediaType = 'video';
    mediaFileId = msg.video.file_id;
  }

  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  );

  const { error } = await supabase.from('telegram_channel_posts').upsert(
    {
      update_id: update.update_id,
      chat_id: msg.chat.id,
      chat_title: msg.chat.title ?? null,
      chat_username: msg.chat.username ?? null,
      message_id: msg.message_id,
      text: msg.text ?? msg.caption ?? null,
      media_type: mediaType,
      media_file_id: mediaFileId,
      posted_at: msg.date ? new Date(msg.date * 1000).toISOString() : null,
      raw_update: update,
      status: 'new',
    },
    { onConflict: 'update_id' },
  );

  if (error) {
    console.error('telegram-webhook insert failed:', error.message);
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  return new Response(JSON.stringify({ ok: true }), { headers: { 'Content-Type': 'application/json' } });
});
