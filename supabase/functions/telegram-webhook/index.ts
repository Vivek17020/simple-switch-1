/**
 * telegram-webhook — capture channel posts and handle inline approval buttons.
 *
 * 1. New post  -> stored in telegram_channel_posts, then telegram-agent is
 *    triggered in the background to classify it and build a draft.
 * 2. Button tap -> publishes or discards the draft the agent created and
 *    rewrites the Telegram card with the outcome.
 */
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { deriveSecret, env, escapeHtml, safeEqual, tgCall } from '../_shared/tg.ts';
import { runAgent } from './agent.ts';
import { findAmazonUrl } from './product_agent.ts';
import { curateDailyMix, handleMixCallback } from './daily_mix.ts';
import { handleBulletin } from './bulletin_agent.ts';
import { syncConnectorKeys, bulletinToken } from '../_shared/connector_keys.ts';
import { importPlan } from './cluster_agent.ts';
import { seedEditorialAuthors } from '../_shared/editorial_authors.ts';
import { importExamPlan } from './exam_agent.ts';
import { notifyHackathonSubmission } from './hackathon_review.ts';

const SITE_URL = 'https://www.thebulletinbriefs.in';

function ok(body: Record<string, unknown> = { ok: true }) {
  return new Response(JSON.stringify(body), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
}

function liveUrl(table: string, row: Record<string, any>, categorySlug: string | null): string | null {
  switch (table) {
    case 'articles':
      return `${SITE_URL}/upscbriefs/${categorySlug ?? 'upsc-daily-ca'}/${row.slug}`;
    case 'upsc_quizzes':
      return `${SITE_URL}/upscbriefs/quiz/${row.id}`;
    case 'upsc_notes':
      return `${SITE_URL}/upscbriefs/resources`;
    case 'upsc_flashcards':
      return `${SITE_URL}/upscbriefs/flashcards`;
    default:
      return null;
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405, headers: corsHeaders });

  // One-time sync of the current connector keys into Vault (keys self-verify).
  if (new URL(req.url).searchParams.get('sync') === 'connectors') {
    try {
      return await syncConnectorKeys(req);
    } catch (e) {
      console.error('connector key sync failed:', e);
      return new Response(JSON.stringify({ ok: false }), { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }
  }

  // Idempotent load of the fixed Technology cluster plan (insert-only, no user input).
  if (new URL(req.url).searchParams.get('import') === 'clusters') {
    const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    try { return ok({ ok: true, topics: await importPlan(sb) }); }
    catch (e) { console.error(e); return ok({ ok: false }); }
  }

  // Idempotent load of the fixed exam cluster plan (insert-only, no user input).
  if (new URL(req.url).searchParams.get('import') === 'exams') {
    const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    try { return ok({ ok: true, rows: await importExamPlan(sb) }); }
    catch (e) { console.error(e); return ok({ ok: false }); }
  }

  // Idempotent setup of the fixed editorial author profiles (no user input, no article changes).
  if (new URL(req.url).searchParams.get('seed') === 'authors') {
    const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    try { return ok({ ok: true, ...(await seedEditorialAuthors(sb)) }); }
    catch (e) { console.error(e); return ok({ ok: false, error: String((e as any)?.message ?? e) }); }
  }

  // Re-register both bots at their own URLs (fixed targets, secrets derived server-side).
  if (new URL(req.url).searchParams.get('setup') === 'webhooks') {
    const base = `${Deno.env.get('SUPABASE_URL')}/functions/v1/telegram-webhook`;
    const out: Record<string, unknown> = {};
    for (const [name, url, token] of [
      ['upsc', base, Deno.env.get('TELEGRAM_API_KEY') ?? ''],
      ['bulletin', `${base}?bot=bulletin`, await bulletinToken().catch(() => '')],
    ] as const) {
      if (!/^\d+:/.test(token)) { out[name] = 'not a raw bot token'; continue; }
      const api = (m: string, b: unknown) => fetch(`https://api.telegram.org/bot${token}/${m}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b),
      }).then((r) => r.json());
      const me = await api('getMe', {});
      const set = await api('setWebhook', { url, secret_token: await deriveSecret(token), allowed_updates: ['message', 'edited_message', 'callback_query'] });
      out[name] = { bot: me?.result?.username ?? null, webhook_ok: set?.ok ?? false };
    }
    return ok(out);
  }

  // Public event submissions request their private Telegram review card after insert.
  // The review helper validates the ID and only notifies for pending submissions.
  const directAction = await req.clone().json().catch(() => null);
  if (directAction?.action === 'notify_hackathon_submission') {
    if (typeof directAction.submission_id !== 'string') {
      return new Response(JSON.stringify({ ok: false, error: 'Invalid submission.' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
    try {
      const supabase = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'));
      const result = await notifyHackathonSubmission(supabase, directAction.submission_id);
      return new Response(JSON.stringify(result.body), {
        status: result.status,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    } catch (e) {
      console.error('hackathon notification dispatch failed:', e);
      return new Response(JSON.stringify({ ok: false, error: 'The review notice could not be sent.' }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
  }

  // Bot 2 (@thebulletinbriefsbot) shares this function via ?bot=bulletin.
  if (new URL(req.url).searchParams.get('bot') === 'bulletin') {
    try {
      return await handleBulletin(req);
    } catch (e) {
      console.error('bulletin handler failed:', e);
      return ok({ ok: false });
    }
  }

  let secret: string;
  try {
    secret = await deriveSecret(env('TELEGRAM_API_KEY'));
  } catch (e) {
    console.error(e);
    return new Response('TELEGRAM_API_KEY not configured', { status: 500, headers: corsHeaders });
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
  const supabase = createClient(supabaseUrl, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

  if (!safeEqual(req.headers.get('X-Telegram-Bot-Api-Secret-Token'), secret)) {
    // Scheduled morning trigger: idempotent (one staged drill per day, draft only).
    const body = await req.json().catch(() => null);
    if (body?.action === 'daily_mix') {
      try {
        return ok(await curateDailyMix(supabase));
      } catch (e) {
        console.error('daily mix failed:', e);
        return ok({ ok: false });
      }
    }
    return new Response('Unauthorized', { status: 401, headers: corsHeaders });
  }

  const update = await req.json().catch(() => null);
  if (!update || typeof update.update_id !== 'number') return ok({ ok: true, ignored: true });

  // Daily Mix buttons
  const cbData = String(update.callback_query?.data ?? '');
  if (cbData.startsWith('mix_')) {
    const [a, id] = cbData.split(':');
    const note = await handleMixCallback(supabase, a, id, update.callback_query).catch((e) => { console.error(e); return 'Something went wrong.'; });
    await tgCall('answerCallbackQuery', { callback_query_id: update.callback_query.id, text: note });
    return ok();
  }

  // /dailymix command (manual trigger)
  const cmdMsg = update.channel_post ?? update.message;
  if (typeof cmdMsg?.text === 'string' && cmdMsg.text.trim().toLowerCase().startsWith('/dailymix')) {
    const force = /force|new/i.test(cmdMsg.text);
    const run = curateDailyMix(supabase, { chatId: cmdMsg.chat.id, force }).then(async (r: any) => {
      if (r.skipped) await tgCall('sendMessage', { chat_id: cmdMsg.chat.id, text: `ℹ️ ${r.reason}. Send "/dailymix new" to curate another.` });
    }).catch((e) => console.error('daily mix failed:', e));
    // @ts-ignore EdgeRuntime
    if (typeof EdgeRuntime !== 'undefined') EdgeRuntime.waitUntil(run);
    return ok();
  }

  // /product guided intake: photo → Amazon link → description. State rides in the
  // bot's force-reply prompts, so nothing extra is stored until the last step.
  const pMsg = update.message;
  if (pMsg?.chat?.id) {
    const chatId = pMsg.chat.id;
    const ask = (text: string) => tgCall('sendMessage', {
      chat_id: chatId, text, disable_web_page_preview: true,
      reply_markup: { force_reply: true, input_field_placeholder: 'Reply here' },
    });
    const pText = String(pMsg.text ?? pMsg.caption ?? '').trim();
    if (/^\/(product|affiliate)\b/i.test(pText)) {
      await ask('🛒 Add affiliate product — Step 1/3\n\n📷 Reply with the product photo (or an image link).');
      return ok();
    }
    const prompt = String(pMsg.reply_to_message?.text ?? '');
    if (pMsg.reply_to_message?.from?.is_bot && prompt.startsWith('🛒')) {
      const img = prompt.match(/^img: (.+)$/m)?.[1] ?? null;
      const url = prompt.match(/^url: (.+)$/m)?.[1] ?? null;
      if (prompt.includes('Step 1/3')) {
        const photoId = Array.isArray(pMsg.photo) && pMsg.photo.length ? pMsg.photo[pMsg.photo.length - 1].file_id : null;
        const link = pText.match(/https?:\/\/\S+/)?.[0] ?? null;
        if (!photoId && !link) { await ask('🛒 Step 1/3\n\n⚠️ Please reply with a photo or an image link.'); return ok(); }
        await ask(`🛒 Step 2/3\n\n🔗 Reply with the Amazon link.\n\nimg: ${photoId ? `tg:${photoId}` : link}`);
        return ok();
      }
      if (prompt.includes('Step 2/3')) {
        const amz = findAmazonUrl(pText);
        if (!amz) { await ask(`🛒 Step 2/3\n\n⚠️ That isn't an Amazon link. Reply with the Amazon link.\n\nimg: ${img}`); return ok(); }
        await ask(`🛒 Step 3/3\n\n📝 Reply with a short description (who it's for, exam, price if known).\n\nimg: ${img}\nurl: ${amz}`);
        return ok();
      }
      if (prompt.includes('Step 3/3') && url) {
        const isTg = img?.startsWith('tg:');
        const { data: post, error: pe } = await supabase.from('telegram_channel_posts').insert({
          update_id: update.update_id, chat_id: chatId, message_id: pMsg.message_id,
          text: `${url}\n${isTg || !img ? '' : img + '\n'}${pText}`,
          media_type: isTg ? 'photo' : null, media_file_id: isTg ? img!.slice(3) : null,
          posted_at: new Date().toISOString(), raw_update: update, status: 'new',
        }).select('id').single();
        if (pe || !post) { console.error('product intake failed:', pe?.message); await tgCall('sendMessage', { chat_id: chatId, text: '⚠️ Could not save the product. Please try /product again.' }); return ok(); }
        await tgCall('sendMessage', { chat_id: chatId, text: '⏳ Preparing your product card…' });
        const run = runAgent(post.id).catch((e) => console.error('product agent failed:', e));
        // @ts-ignore EdgeRuntime
        if (typeof EdgeRuntime !== 'undefined') EdgeRuntime.waitUntil(run);
        return ok();
      }
    }
  }


  // ---------- Inline button taps ----------
  if (update.callback_query) {
    const cq = update.callback_query;
    const [action, postId] = String(cq.data ?? '').split(':');

    const finish = async (note: string, alert = false) => {
      await tgCall('answerCallbackQuery', { callback_query_id: cq.id, text: note, show_alert: alert });
    };

    if (!postId || (action !== 'pub' && action !== 'del')) {
      await finish('This button is no longer valid.');
      return ok();
    }

    const { data: post } = await supabase
      .from('telegram_channel_posts')
      .select('id, chat_id, draft_table, draft_id, draft_ids, ai_kind, ai_title, ai_status, bot_message_id')
      .eq('id', postId)
      .maybeSingle();

    if (!post?.draft_table || !post.draft_id) {
      await finish('That draft no longer exists.');
      return ok();
    }
    if (post.ai_status === 'published' || post.ai_status === 'discarded') {
      await finish('This one was already handled.');
      return ok();
    }

    // A single post can produce a small set (e.g. 3 flashcards) — act on all of them.
    const ids: string[] = Array.isArray(post.draft_ids) && post.draft_ids.length
      ? post.draft_ids
      : [post.draft_id];

    let cardText: string;

    if (action === 'pub') {
      const table = post.draft_table;
      const patch: Record<string, unknown> = table === 'articles'
        ? { published: true, status: 'published', published_at: new Date().toISOString() }
        : table === 'affiliate_products'
          ? { is_active: true }
          : { is_published: true };

      const { data: rows, error } = await supabase
        .from(table)
        .update(patch)
        .in('id', ids)
        .select('*');

      if (error || !rows?.length) {
        console.error('publish failed:', error?.message);
        await finish('Publishing failed — check the admin inbox.', true);
        return ok();
      }
      const row = rows[0];

      let categorySlug: string | null = null;
      if (table === 'articles' && row.category_id) {
        const { data: cat } = await supabase
          .from('categories').select('slug').eq('id', row.category_id).maybeSingle();
        categorySlug = cat?.slug ?? null;
      }

      const url = liveUrl(table, row, categorySlug);
      await supabase
        .from('telegram_channel_posts')
        .update({
          ai_status: 'published',
          status: 'converted',
          article_id: table === 'articles' ? post.draft_id : null,
        })
        .eq('id', postId);

      cardText = [
        `✅ <b>Published live on UPSC Briefs</b>`,
        ``,
        `📝 ${escapeHtml(post.ai_title ?? 'Draft')}`,
        rows.length > 1 ? `📦 ${rows.length} items published` : '',
        url ? `🔗 ${url}` : '',
      ].filter(Boolean).join('\n');
      await finish('Published ✅');
    } else {
      await supabase.from(post.draft_table).delete().in('id', ids);
      await supabase
        .from('telegram_channel_posts')
        .update({ ai_status: 'discarded', status: 'ignored', draft_id: null, draft_ids: null })
        .eq('id', postId);

      cardText = `❌ <b>Discarded</b>\n\n${escapeHtml(post.ai_title ?? 'Draft')} was removed and never went public.`;
      await finish('Discarded');
    }

    if (cq.message?.message_id) {
      await tgCall('editMessageText', {
        chat_id: cq.message.chat.id,
        message_id: cq.message.message_id,
        text: cardText,
        parse_mode: 'HTML',
        disable_web_page_preview: true,
      });
    }
    return ok();
  }

  // ---------- New / edited posts ----------
  const msg = update.channel_post ?? update.edited_channel_post ?? update.message ?? update.edited_message;
  if (!msg?.chat?.id) return ok({ ok: true, ignored: true });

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

  const { data: saved, error } = await supabase
    .from('telegram_channel_posts')
    .upsert(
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
    )
    .select('id, ai_status')
    .single();

  if (error) {
    console.error('telegram-webhook insert failed:', error.message);
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  // Run the autopilot in the background so Telegram gets an instant 200.
  if (saved && (saved.ai_status === 'pending' || saved.ai_status === 'failed')) {
    const run = runAgent(saved.id).catch((e) => console.error('agent run failed:', e));
    // @ts-ignore EdgeRuntime is available in Supabase Edge Functions
    if (typeof EdgeRuntime !== 'undefined') EdgeRuntime.waitUntil(run);
  }

  return ok();
});
