/**
 * Amazon affiliate intake for the UPSC bot.
 * Owner sends an Amazon link (+ optional photo / image link / notes). The AI writes
 * an honest title + editorial "why", picks the best category, and the product is
 * saved INACTIVE with an approval card. Publish flips is_active via the shared
 * pub:/del: callback in index.ts.
 */
import { type Attachment, escapeHtml, generateText, parseJsonBlock, tgCall } from '../_shared/tg.ts';

// Covers full Amazon domains plus app/share shortlinks (link.amazon, amzn.to, a.co, amzn.eu ...).
const AMAZON_RE = /https?:\/\/(?:[a-z0-9-]+\.)*(?:amazon\.(?:in|com|co\.uk)|link\.amazon|amzn\.(?:to|in|eu|asia)|a\.co)\/[^\s<>"']+/i;
const IMAGE_RE = /https?:\/\/[^\s<>"']+\.(?:jpe?g|png|webp)(?:\?[^\s<>"']*)?/i;

export function findAmazonUrl(text: string): string | null {
  return text.match(AMAZON_RE)?.[0] ?? null;
}

const PROMPT = `You list study products on an Indian education website as Amazon affiliate picks.
From the owner's message (and photo if attached) return strict JSON:
{"name": "clean product title, no keyword stuffing, max 90 chars",
 "description": "2-3 honest sentences (60-300 chars) on who it helps and why, e.g. syllabus relevance. No hype, no fake claims, no prices.",
 "price": number in INR or null if not stated,
 "category_slug": "best matching slug from the list, or \\"general\\" if it suits all students (e.g. stationery)",
 "reason": "one short line explaining the category choice"}`;

export async function runProductAgent(supabase: any, post: any, text: string, mediaUrl: string | null, attachments: Attachment[]) {
  const affiliateUrl = findAmazonUrl(text)!;
  const imageUrl = mediaUrl ?? text.replace(affiliateUrl, '').match(IMAGE_RE)?.[0] ?? null;

  const { data: cats } = await supabase.from('categories').select('id, name, slug');
  const list = (cats ?? []).map((c: any) => `${c.slug} — ${c.name}`).join('\n');

  const raw = await generateText(PROMPT, `CATEGORIES:\n${list}\n\nOWNER MESSAGE:\n${text}\n\nReturn strict JSON only.`, attachments);
  const ai = parseJsonBlock(raw);
  if (!ai?.name) throw new Error('Could not read product details');

  // Owner's explicit choice wins: "cat:upsc-economy" or "#upsc-economy" in the message.
  const hinted = [...text.matchAll(/(?:cat:|#)([a-z0-9-]{2,80})/gi)]
    .map((m) => m[1].toLowerCase())
    .map((s) => (cats ?? []).find((c: any) => c.slug === s))
    .find(Boolean) ?? null;
  const cat = hinted ?? (cats ?? []).find((c: any) => c.slug === ai.category_slug) ?? null;
  if (hinted) ai.reason = `Category set by you (${hinted.slug})`;
  const price = Number.isFinite(Number(ai.price)) && Number(ai.price) > 0 ? Number(ai.price) : null;

  const { data: row, error } = await supabase.from('affiliate_products').insert({
    name: String(ai.name).slice(0, 200),
    description: ai.description ? String(ai.description).slice(0, 500) : null,
    price,
    currency: 'INR',
    image_url: imageUrl,
    affiliate_url: affiliateUrl,
    category_id: cat?.id ?? null,
    is_active: false,
  }).select('id').single();
  if (error) throw error;

  const cardText = [
    `🛒 <b>Amazon pick staged</b>`,
    ``,
    `📦 <b>${escapeHtml(String(ai.name))}</b>`,
    `🏷 Category: <b>${escapeHtml(cat?.name ?? 'All articles (general)')}</b>`,
    ai.reason ? `🤖 ${escapeHtml(String(ai.reason))}` : '',
    price ? `💰 ₹${price}` : '',
    ai.description ? `📝 ${escapeHtml(String(ai.description))}` : '',
    imageUrl ? `🖼 Image attached` : `⚠️ No image — send a photo or image link for better clicks`,
    `🔗 ${escapeHtml(affiliateUrl)}`,
    ``,
    `Status: 🟡 Hidden until you publish.`,
    `Wrong category? Discard and resend with <code>cat:category-slug</code> (e.g. cat:upsc-economy).`,
  ].filter(Boolean).join('\n');

  const sent = await tgCall('sendMessage', {
    chat_id: post.chat_id,
    text: cardText,
    parse_mode: 'HTML',
    disable_web_page_preview: true,
    reply_markup: { inline_keyboard: [[
      { text: '✅ Publish to Live', callback_data: `pub:${post.id}` },
      { text: '🗑️ Discard', callback_data: `del:${post.id}` },
    ]] },
  });

  await supabase.from('telegram_channel_posts').update({
    ai_status: 'drafted',
    ai_kind: 'affiliate_product',
    ai_title: String(ai.name).slice(0, 200),
    ai_summary: ai.reason ? String(ai.reason) : null,
    draft_table: 'affiliate_products',
    draft_id: row.id,
    draft_ids: [row.id],
    media_url: mediaUrl,
    bot_message_id: sent?.message_id ?? null,
    processed_at: new Date().toISOString(),
  }).eq('id', post.id);

  return { ok: true, kind: 'affiliate_product', draft_id: row.id };
}
