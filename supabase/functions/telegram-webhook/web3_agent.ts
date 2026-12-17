/**
 * Web3 link care — runs inside @thebulletinbriefsbot (additive, /web3 only).
 *
 * - /web3            status: Web3 articles, broken links, missing guides
 * - /web3 pillars    the most-linked guides that don't exist yet
 * - /web3 fix        weekend-only bulk repair, preview first, applies on tap
 *
 * Repairs: published Web3 article -> canonical /web3forindia/<cat>/<slug>;
 * missing article -> closest Web3 hub; thin linking -> "Keep learning" block
 * with same-hub guides. Only Web3 categories are touched.
 */
import type { SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { escapeHtml } from '../_shared/tg.ts';
import { adminTelegramIds } from '../_shared/connector_keys.ts';
import { linkedSlug, rewriteWeb3Links, web3HubForSlug, type Web3Index } from './web3_links.ts';

type Send = (chatId: number | string, text: string, extra?: Record<string, unknown>) => Promise<any>;

const BATCH = 50;
const RELATED_MARK = 'data-web3-related';

export const WEB3_HELP = [
  '🌐 <b>Web3 link care</b>',
  '/web3 — Web3 link health',
  '/web3 pillars — missing guides other articles link to',
  '/web3 fix — weekend bulk repair (Sat/Sun IST, preview first)',
].join('\n');

/** Saturday or Sunday in India time. */
export function isWeekendIST(now = new Date()): boolean {
  const ist = new Date(now.getTime() + 5.5 * 3600 * 1000);
  const d = ist.getUTCDay();
  return d === 0 || d === 6;
}

type Art = { id: string; slug: string; title: string; content: string | null; category_id: string };

async function load(supabase: SupabaseClient) {
  const { data: root } = await supabase.from('categories').select('id').eq('slug', 'web3forindia').maybeSingle();
  const { data: cats } = await supabase.from('categories').select('id, slug, name').eq('parent_id', root?.id ?? '');
  const catSlug = new Map<string, string>((cats ?? []).map((c: any) => [c.id, c.slug]));
  const catName = new Map<string, string>((cats ?? []).map((c: any) => [c.slug, c.name]));
  const arts: Art[] = [];
  for (let from = 0; catSlug.size && from < 5000; from += 500) {
    const { data, error } = await supabase.from('articles')
      .select('id, slug, title, content, category_id')
      .in('category_id', [...catSlug.keys()]).eq('published', true)
      .order('published_at', { ascending: true }).range(from, from + 499);
    if (error) throw error;
    arts.push(...(data as Art[]));
    if (!data || data.length < 500) break;
  }
  const index: Web3Index = new Map(arts.map((a) => [a.slug, catSlug.get(a.category_id)!]));
  const other = new Set<string>();
  for (let from = 0; from < 10000; from += 1000) {
    const { data } = await supabase.from('articles').select('slug').eq('published', true).range(from, from + 999);
    for (const r of data ?? []) if (!index.has(r.slug)) other.add(r.slug);
    if (!data || data.length < 1000) break;
  }
  return { arts, index, other, catSlug, catName };
}

function countLinks(html: string, index: Web3Index, other: Set<string>) {
  let valid = 0, broken = 0;
  const missing = new Map<string, number>();
  for (const m of html.matchAll(/<a\b[^>]*?\bhref=(["'])(.*?)\1/gi)) {
    const slug = linkedSlug(m[2]);
    if (!slug) continue;
    if (index.has(slug)) valid++;
    else if (!other.has(slug)) { broken++; missing.set(slug, (missing.get(slug) ?? 0) + 1); }
  }
  return { valid, broken, missing };
}

/** Pure repair for one article. Exported for tests. */
export function repairArticle(
  a: { slug: string; content: string | null; hub: string },
  index: Web3Index,
  other: Set<string>,
  siblings: Array<{ slug: string; title: string }>,
  hubName: string,
): { html: string; linksFixed: number; addedRelated: boolean } {
  const original = a.content ?? '';
  const { html, changed } = rewriteWeb3Links(original, index, other);
  let out = html;
  let addedRelated = false;
  const { valid } = countLinks(out, index, other);
  if (valid < 2 && !out.includes(RELATED_MARK) && siblings.length) {
    const items = siblings.slice(0, 3)
      .map((s) => `<li><a href="/web3forindia/${a.hub}/${s.slug}">${escapeHtml(s.title)}</a></li>`).join('');
    out += `\n<div class="web3-related" ${RELATED_MARK}="1"><h2>Keep learning</h2><ul>${items}` +
      `<li><a href="/web3forindia/${a.hub}">All ${escapeHtml(hubName)} guides</a></li></ul></div>`;
    addedRelated = true;
  }
  return { html: out, linksFixed: changed, addedRelated };
}

async function plan(supabase: SupabaseClient) {
  const d = await load(supabase);
  const byHub = new Map<string, Art[]>();
  for (const a of d.arts) {
    const hub = d.catSlug.get(a.category_id)!;
    byHub.set(hub, [...(byHub.get(hub) ?? []), a]);
  }
  const todo: Array<{ art: Art; html: string; linksFixed: number; addedRelated: boolean }> = [];
  for (const a of d.arts) {
    const hub = d.catSlug.get(a.category_id)!;
    const siblings = (byHub.get(hub) ?? []).filter((s) => s.id !== a.id && !(a.content ?? '').includes(`/${s.slug}`));
    const r = repairArticle({ slug: a.slug, content: a.content, hub }, d.index, d.other, siblings, d.catName.get(hub) ?? hub);
    if (r.html !== (a.content ?? '')) todo.push({ art: a, ...r });
  }
  return { ...d, todo };
}

async function status(supabase: SupabaseClient, chatId: number | string, send: Send) {
  const d = await load(supabase);
  let valid = 0, broken = 0, placeholders = 0;
  const missing = new Map<string, number>();
  for (const a of d.arts) {
    const c = countLinks(a.content ?? '', d.index, d.other);
    valid += c.valid; broken += c.broken;
    for (const [k, v] of c.missing) missing.set(k, (missing.get(k) ?? 0) + v);
    placeholders += ((a.content ?? '').match(/\[(?:INTERNAL_LINK|INTERNAL|LINK):[^\]]*\]/gi) ?? []).length;
  }
  await send(chatId, [
    '🌐 <b>Web3 link health</b>',
    `Published Web3 articles: <b>${d.arts.length}</b>`,
    `Working internal links: <b>${valid}</b>`,
    `Links to missing guides: <b>${broken}</b> (${missing.size} different guides)`,
    `Leftover AI placeholders: <b>${placeholders}</b>`,
    '',
    'Readers already see these sent to the right topic page. /web3 fix saves the repair for good (weekends).',
  ].join('\n'));
}

async function pillars(supabase: SupabaseClient, chatId: number | string, send: Send) {
  const d = await load(supabase);
  const missing = new Map<string, number>();
  for (const a of d.arts) for (const [k, v] of countLinks(a.content ?? '', d.index, d.other).missing) missing.set(k, (missing.get(k) ?? 0) + v);
  const top = [...missing.entries()].sort((a, b) => b[1] - a[1]).slice(0, 15);
  await send(chatId, top.length
    ? ['🧱 <b>Missing Web3 guides</b> (most linked first)', ...top.map(([s, n], i) => `${i + 1}. <code>${escapeHtml(s)}</code> — ${n} links → ${web3HubForSlug(s)}`),
      '', 'Writing these guides turns those links into real pages.'].join('\n')
    : '✅ No Web3 article links to a missing guide.');
}

async function preview(supabase: SupabaseClient, chatId: number | string, send: Send) {
  if (!isWeekendIST()) {
    await send(chatId, '📅 Bulk Web3 fixes run on Saturday and Sunday only. I’ll send the preview on Saturday morning.');
    return { skipped: 'weekday' };
  }
  const p = await plan(supabase);
  if (!p.todo.length) { await send(chatId, '✅ All Web3 articles already have clean links.'); return { todo: 0 }; }
  const batch = p.todo.slice(0, BATCH);
  const links = batch.reduce((s, t) => s + t.linksFixed, 0);
  const related = batch.filter((t) => t.addedRelated).length;
  await send(chatId, [
    '🛠 <b>Weekend Web3 link repair</b>',
    `Articles needing work: <b>${p.todo.length}</b> — this batch: <b>${batch.length}</b>`,
    `Links to fix in this batch: <b>${links}</b>`,
    `Articles getting a “Keep learning” box: <b>${related}</b>`,
    '',
    'Only links change. Text, titles and web addresses stay the same.',
    'Examples:', ...batch.slice(0, 5).map((t) => `• ${escapeHtml(t.art.title.slice(0, 70))}`),
  ].join('\n'), { reply_markup: { inline_keyboard: [[{ text: `✅ Apply to ${batch.length} articles`, callback_data: 'w3apply' }, { text: '⏭️ Skip', callback_data: 'w3skip' }]] } });
  return { todo: p.todo.length };
}

export async function handleWeb3Command(supabase: SupabaseClient, chatId: number | string, arg: string, send: Send) {
  const sub = arg.trim().toLowerCase();
  if (sub === 'pillars') return pillars(supabase, chatId, send);
  if (sub === 'fix') return preview(supabase, chatId, send);
  if (sub === 'help') return send(chatId, WEB3_HELP);
  return status(supabase, chatId, send);
}

export async function handleWeb3Button(supabase: SupabaseClient, cq: any, send: Send, tg: (m: string, b: Record<string, unknown>) => Promise<any>) {
  const chatId = cq.message?.chat?.id;
  await tg('answerCallbackQuery', { callback_query_id: cq.id });
  if (!(await adminTelegramIds()).includes(String(cq.from?.id))) return;
  if (cq.data === 'w3skip') return send(chatId, '⏭️ Skipped. Nothing was changed.');
  if (!isWeekendIST()) return send(chatId, '📅 Bulk fixes only run on weekends. Nothing was changed.');
  const p = await plan(supabase);
  const batch = p.todo.slice(0, BATCH);
  let done = 0, links = 0;
  for (const t of batch) {
    const { error } = await supabase.from('articles').update({ content: t.html }).eq('id', t.art.id).eq('published', true);
    if (error) { console.error('web3 fix failed', t.art.slug, error.message); continue; }
    done++; links += t.linksFixed;
  }
  const left = p.todo.length - done;
  await send(chatId, `✅ Repaired <b>${done}</b> Web3 articles (${links} links).${left > 0 ? `\n${left} left.` : '\nAll Web3 articles are clean.'}`,
    left > 0 ? { reply_markup: { inline_keyboard: [[{ text: `✅ Next ${Math.min(BATCH, left)}`, callback_data: 'w3apply' }]] } } : {});
}

/** Scheduled (Sat/Sun): send the repair preview to every admin. */
export async function web3WeekendPulse(supabase: SupabaseClient, send: Send) {
  if (!isWeekendIST()) return { skipped: 'weekday' };
  const out: unknown[] = [];
  for (const id of await adminTelegramIds()) out.push(await preview(supabase, id, send));
  return { ok: true, out };
}
