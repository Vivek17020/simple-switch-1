/**
 * Exam Cycle Rollover — runs inside @thebulletinbriefsbot.
 *
 * When an exam cycle is over, its forward-looking articles (syllabus, eligibility, cut-off guide,
 * salary, preparation…) are moved to the next cycle one at a time. Rules:
 *  - paced: one proposal per scheduled run, and no new card while one still awaits a tap
 *  - nothing goes live without an allow-listed admin tap; the previous version is saved first (undo)
 *  - the URL/slug never changes
 *  - previous-year papers, answer keys, results and admit-card pages keep their year (they are records)
 *  - previous-cycle tables and figures stay word for word; unannounced details are labelled "expected"
 *  - editor-placed internal links are locked; if any guard fails, only title and meta are offered
 */
import type { SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { escapeHtml, parseJsonBlock } from '../_shared/tg.ts';
import { EXAM_CATEGORY_SLUGS, EXAM_PARENT_SLUGS } from './exam_rules.ts';
import { bodyIssues, cycleRole, cycleStillRunning, cycleTargetYear, needsRollover, quickAnswerText, tableRows, type ExamDate } from './cycle_rules.ts';

const SITE_URL = 'https://www.thebulletinbriefs.in';
/** Hard ceiling on scheduled + /cycle_next proposals per day, so a rollout always looks like editorial work. */
export const MAX_CYCLE_PER_DAY = 4;

export type CycleDeps = {
  send: (chatId: number | string, text: string, extra?: Record<string, unknown>) => Promise<any>;
  tg: (method: string, body: Record<string, unknown>) => Promise<any>;
  ai: (system: string, user: string) => Promise<string>;
  /** Search Console page rows for the last 28 days (priority order). */
  pageRows: () => Promise<{ keys: string[]; impressions: number }[]>;
  /** Top search queries for one page, already formatted for the prompt. */
  pageQueries: (slug: string) => Promise<string[]>;
  admins: () => Promise<string[]>;
};

export const CYCLE_HELP = [
  '🔁 <b>Exam cycle rollover</b> (runs 3× a day, one article at a time)',
  '/cycle_status — how many exam articles are moved to the new cycle',
  '/cycle_next — propose the next article now',
  '/cycle2027 &lt;slug or link&gt; — propose one specific article now (use the target year)',
].join('\n');

export const CYCLE_COMMANDS = [
  { command: 'cycle_status', description: 'Exam cycle rollover progress' },
  { command: 'cycle_next', description: 'Propose the next exam article for the new cycle' },
  { command: 'cycle2027', description: 'Roll one exam article over to the 2027 cycle' },
];

export const isCycleCallback = (data: unknown) => /^cy[atsu]:/.test(String(data ?? ''));

/** `/cycle2027` → 2027, `/cycle` → null (use the current target), anything else → undefined. */
export function cycleCommandYear(cmd: string): number | null | undefined {
  const m = cmd.match(/^\/cycle(\d{4})?$/);
  return m ? (m[1] ? Number(m[1]) : null) : undefined;
}

const slugOf = (ref: string) => decodeURIComponent(ref.trim().replace(/[?#].*$/, '').replace(/\/$/, '').split('/').pop() ?? '');

type Art = { id: string; slug: string; title: string; meta_title: string | null; category_id: string | null; updated_at: string | null };
type Candidate = Art & { examIds: string[]; impressions: number };

async function inChunks<T>(ids: string[], run: (chunk: string[]) => Promise<T[] | null | undefined>): Promise<T[]> {
  const out: T[] = [];
  for (let i = 0; i < ids.length; i += 150) out.push(...((await run(ids.slice(i, i + 150))) ?? []));
  return out;
}

/** Published exam articles that still show the finished cycle's year in their title. */
async function examArticles(supabase: SupabaseClient, target: number): Promise<Candidate[]> {
  const old = String(target - 1);
  const [{ data: cats }, { data: arts }] = await Promise.all([
    supabase.from('categories').select('id, slug, parent_id'),
    supabase.from('articles').select('id, slug, title, meta_title, category_id, updated_at')
      .eq('published', true).or(`title.ilike.%${old}%,meta_title.ilike.%${old}%`).limit(1000),
  ]);
  const list = (arts ?? []) as Art[];
  const bySlug = new Map((cats ?? []).map((c: any) => [c.id, c]));
  const examCat = (id: string | null) => {
    const c: any = id ? bySlug.get(id) : null;
    if (!c) return false;
    return EXAM_CATEGORY_SLUGS.has(c.slug) || (!!c.parent_id && EXAM_PARENT_SLUGS.has((bySlug.get(c.parent_id) as any)?.slug));
  };
  const links = await inChunks(list.map((a) => a.id), async (chunk) =>
    (await supabase.from('exam_article_links').select('article_id, exam_id').in('article_id', chunk)).data as any[]);
  const exams = new Map<string, string[]>();
  for (const l of links as any[]) exams.set(l.article_id, [...(exams.get(l.article_id) ?? []), l.exam_id]);
  return list.filter((a) => exams.has(a.id) || examCat(a.category_id))
    .map((a) => ({ ...a, examIds: exams.get(a.id) ?? [], impressions: 0 }));
}

async function cycleLogs(supabase: SupabaseClient, target: number) {
  const { data } = await supabase.from('telegram_channel_posts').select('id, draft_id, ai_status, raw_update, created_at')
    .eq('ai_kind', 'cycle').like('text', `cycle:${target}:%`).limit(1000);
  return (data ?? []) as any[];
}

async function runningDates(supabase: SupabaseClient, examIds: string[], target: number): Promise<Map<string, ExamDate>> {
  const out = new Map<string, ExamDate>();
  if (!examIds.length) return out;
  const today = new Date().toISOString().slice(0, 10);
  const rows = await inChunks([...new Set(examIds)], async (chunk) =>
    (await supabase.from('exam_important_dates').select('exam_id, label, event_date, date_text, status').in('exam_id', chunk).or(`event_date.gte.${today},event_date.is.null`)).data as any[]);
  const byExam = new Map<string, ExamDate[]>();
  for (const r of rows as any[]) byExam.set(r.exam_id, [...(byExam.get(r.exam_id) ?? []), r]);
  for (const [id, dates] of byExam) { const hit = cycleStillRunning(dates, new Date(), target); if (hit) out.set(id, hit); }
  return out;
}

async function buildQueue(supabase: SupabaseClient, deps: CycleDeps, target: number) {
  const [all, logs] = await Promise.all([examArticles(supabase, target), cycleLogs(supabase, target)]);
  const handled = new Set(logs.map((l) => l.draft_id));
  const archive = all.filter((a) => cycleRole(a.title, a.slug) === 'archive');
  const open = all.filter((a) => needsRollover(a.title, a.meta_title, a.slug, target) && !handled.has(a.id));
  const running = await runningDates(supabase, open.flatMap((a) => a.examIds), target).catch(() => new Map<string, ExamDate>());
  const held = open.filter((a) => a.examIds.some((id) => running.has(id)));
  const heldIds = new Set(held.map((a) => a.id));
  const imp = new Map<string, number>();
  for (const r of await deps.pageRows().catch(() => [])) imp.set(slugOf(r.keys[0]), r.impressions);
  const queue = open.filter((a) => !heldIds.has(a.id)).map((a) => ({ ...a, impressions: imp.get(a.slug) ?? 0 }))
    .sort((a, b) => b.impressions - a.impressions || String(a.updated_at).localeCompare(String(b.updated_at)));
  return { queue, held, archive, logs, running };
}

function systemPrompt(target: number): string {
  const old = target - 1;
  return `You maintain exam articles on TheBulletinBriefs (Indian government-exam portal). The ${old} exam cycle is over. Move this ONE existing article to the ${target} cycle so it serves candidates preparing for ${target}, without inventing anything.

WHAT MOVES TO ${target}
- "title" (the on-page headline), "meta_title" (<=60 chars) and "meta_description" (<=155 chars): target the ${target} cycle with the words students search. Keep the same topic and promise. No clickbait, no ALL CAPS.
- The quick-answer box at the very top: <div class="geo-quick-answer"><p><strong>Quick answer:</strong> 40-60 words</p></div> answering what a ${target} candidate needs, using only facts in the article. Update the existing box if there is one, otherwise add one.
- Headings and sentences that talk about the upcoming exam now talk about ${target}.

WHAT STAYS ${old} (historical record — never rewrite)
- Every existing table row stays exactly as it is, word for word and figure for figure. Do not edit, merge, reorder or delete rows. You may add a short sentence before a table saying it shows ${old} cycle data for reference.
- Every figure in the article (cut-off marks, vacancies, fees, salary, age limits, dates, marks, counts) stays, attached to the cycle it belongs to. Refer to them as "${old} (previous cycle)" data.
- Question papers, answer keys, results and notices of ${old} stay ${old}.

HONESTY RULES
- Never state or imply that the ${target} notification, dates, vacancies, fee, eligibility or pattern have been released or confirmed, unless the article itself already says so for ${target}. Say "expected", "to be announced by <conducting body named in the article>" or "based on the ${old} cycle".
- Do not add any new number, date, name, link or source. Do not calculate or guess ${target} figures.
- If the article says something is "out", "released" or "live" for ${old}, make clear that was the ${old} cycle.

STRUCTURE RULES
- LINK LOCK: keep EVERY existing <a> tag exactly as it is (same href, same anchor text, same order). Do not add, remove, move or reword any link.
- Keep all sections and the full length; this is an update, not a rewrite. Keep the HTML classes that are already there.
- Never change the URL.

Return JSON only: {"title":"","meta_title":"","meta_description":"","content_html":"the full article HTML","changes":["short bullet per change"]}`;
}

async function loadArticle(supabase: SupabaseClient, ref: string) {
  const slug = slugOf(ref);
  const q = supabase.from('articles').select('id, slug, title, meta_title, meta_description, content, category_id, faq_schema, published');
  const { data } = /^[0-9a-f-]{36}$/i.test(slug) ? await q.eq('id', slug).maybeSingle() : await q.eq('slug', slug).maybeSingle();
  return data as any;
}

/** Builds one rollover proposal and sends the review card. Returns true when a card was sent. */
async function proposeCycle(
  supabase: SupabaseClient, deps: CycleDeps, chatId: number | string, ref: string, target: number,
  opts: { auto?: boolean; note?: string } = {},
): Promise<boolean> {
  const old = target - 1;
  const art = await loadArticle(supabase, ref);
  if (!art?.published) { if (!opts.auto) await deps.send(chatId, `❓ No published article found for <code>${escapeHtml(slugOf(ref))}</code>.`); return false; }
  if (!opts.auto) await deps.send(chatId, `🔁 Preparing the ${target} version of <b>${escapeHtml(art.title)}</b>…`);

  const queries = await deps.pageQueries(art.slug).catch(() => [] as string[]);
  const out: Record<string, any> = parseJsonBlock(await deps.ai(
    systemPrompt(target),
    `Target cycle: ${target}. Previous cycle: ${old}.\nWhat people search for this page (query | position | impressions | clicks):\n${queries.join('\n') || 'none'}\n\nCurrent title: ${art.title}\nCurrent meta title: ${art.meta_title ?? ''}\nCurrent meta description: ${art.meta_description ?? ''}\n\nArticle HTML:\n${String(art.content).slice(0, 30000)}`,
  )) ?? {};

  const title = String(out?.title ?? '').replace(/\s+/g, ' ').trim().slice(0, 140);
  let metaTitle = String(out?.meta_title ?? '').replace(/\s+/g, ' ').trim().slice(0, 60);
  if (!metaTitle.includes(String(target))) metaTitle = title.slice(0, 60);
  const usable = title.length >= 15 && title.includes(String(target)) && metaTitle.includes(String(target));
  const logBase = {
    update_id: -Date.now(), chat_id: Number(chatId), message_id: -Date.now(), text: `cycle:${target}:${art.slug}`,
    ai_kind: 'cycle', ai_title: art.title, draft_table: 'articles', draft_id: art.id,
  };
  if (!usable) {
    await supabase.from('telegram_channel_posts').insert({
      ...logBase, raw_update: { bot: 'bulletin', kind: 'cycle', target, auto: !!opts.auto, no_change: true }, status: 'ignored', ai_status: 'discarded',
    });
    await deps.send(chatId, `⚠️ Could not build a safe ${target} version of <b>${escapeHtml(art.title)}</b>. It is left unchanged — retry with /cycle${target} ${escapeHtml(art.slug)}`);
    return false;
  }

  const truncated = String(art.content).length > 30000;
  const html = String(out.content_html ?? '');
  const issues = !html ? ['no article body returned'] : truncated ? ['article is too long to check safely'] : bodyIssues(String(art.content), html, target);
  const proposal = {
    title, meta_title: metaTitle, meta_description: String(out.meta_description ?? '').replace(/\s+/g, ' ').trim().slice(0, 155),
    content_html: issues.length ? null : html, body_issues: issues,
    changes: (Array.isArray(out.changes) ? out.changes : []).slice(0, 8).map((c: unknown) => String(c).slice(0, 200)),
  };
  const { data: log, error } = await supabase.from('telegram_channel_posts').insert({
    ...logBase, raw_update: { bot: 'bulletin', kind: 'cycle', target, auto: !!opts.auto, proposal }, status: 'new', ai_status: 'drafted',
  }).select('id').single();
  if (error) throw error;

  const answer = proposal.content_html ? quickAnswerText(proposal.content_html) : '';
  const bodyOk = !issues.length;
  await deps.send(chatId, [
    `🔁 <b>${old} → ${target} rollover ready</b> — nothing is live yet`,
    opts.note ? `📌 ${escapeHtml(opts.note)}` : '',
    '',
    `<b>Headline:</b> ${escapeHtml(art.title)}\n➡️ ${escapeHtml(title)}`,
    `<b>Search title:</b> ${escapeHtml(art.meta_title ?? '—')}\n➡️ ${escapeHtml(metaTitle)}`,
    `<b>Meta:</b> ${escapeHtml(art.meta_description ?? '—')}\n➡️ ${escapeHtml(proposal.meta_description)}`,
    answer ? `\n<b>Quick answer:</b> ${escapeHtml(answer.slice(0, 500))}` : '',
    proposal.changes.length && bodyOk ? `\n<b>Changes:</b>\n${proposal.changes.slice(0, 6).map((c: string) => `• ${escapeHtml(c)}`).join('\n')}` : '',
    '',
    bodyOk
      ? `🛡 Checks passed: links untouched · ${tableRows(String(art.content)).length} table rows kept word for word · no figure added or removed`
      : `🛡 Article body will NOT be changed (${escapeHtml(issues.slice(0, 3).join('; '))}). Only the headline and meta are offered.`,
    `⚠️ Please confirm nothing about ${target} is stated as announced unless it really is.`,
    `🔗 ${SITE_URL}/article/${art.slug} (URL stays the same)`,
  ].filter((l) => l !== '').join('\n'), {
    reply_markup: {
      inline_keyboard: bodyOk
        ? [[{ text: '✅ Apply & re-index', callback_data: `cya:${log.id}` }], [{ text: '✏️ Title & meta only', callback_data: `cyt:${log.id}` }, { text: '⏭️ Skip article', callback_data: `cys:${log.id}` }]]
        : [[{ text: '✏️ Apply title & meta', callback_data: `cyt:${log.id}` }, { text: '⏭️ Skip article', callback_data: `cys:${log.id}` }]],
    },
  });
  return true;
}

async function proposedToday(supabase: SupabaseClient): Promise<number> {
  const today = new Date().toISOString().slice(0, 10);
  const { count } = await supabase.from('telegram_channel_posts').select('id', { count: 'exact', head: true })
    .eq('ai_kind', 'cycle').is('raw_update->>no_change', null).gte('created_at', `${today}T00:00:00Z`);
  return count ?? 0;
}

async function awaitingReview(supabase: SupabaseClient): Promise<boolean> {
  const { data } = await supabase.from('telegram_channel_posts').select('id').eq('ai_kind', 'cycle').eq('ai_status', 'drafted').limit(1);
  return !!data?.length;
}

/** Scheduled run: at most one new card, and none while a card is still waiting for a tap. */
export async function cyclePulse(supabase: SupabaseClient, deps: CycleDeps, chatId?: number | string): Promise<Record<string, unknown>> {
  const manual = chatId !== undefined;
  const to = chatId ?? (await deps.admins())[0];
  if (!to) return { ok: false, skipped: 'no admins configured' };
  if (await awaitingReview(supabase)) {
    if (manual) await deps.send(to, '⏳ A rollover card is still waiting for your tap. Apply or skip it first.');
    return { ok: true, skipped: 'card awaiting review' };
  }
  if (await proposedToday(supabase) >= MAX_CYCLE_PER_DAY) {
    if (manual) await deps.send(to, `🛑 Daily limit of ${MAX_CYCLE_PER_DAY} rollovers reached — this pacing keeps the updates looking editorial. Try again tomorrow.`);
    return { ok: true, skipped: 'daily cap reached' };
  }
  const target = cycleTargetYear();
  const { queue, held } = await buildQueue(supabase, deps, target);
  const next = queue[0];
  if (!next) {
    if (manual) await deps.send(to, held.length ? `✅ Nothing to roll over right now. ${held.length} article(s) wait for their exam to finish.` : `✅ All exam articles are on the ${target} cycle.`);
    return { ok: true, skipped: 'queue empty', held: held.length };
  }
  try {
    const sent = await proposeCycle(supabase, deps, to, next.id, target, {
      auto: true,
      note: `${queue.length} article(s) left in the ${target} queue${next.impressions ? ` · this one had ${next.impressions.toLocaleString('en-IN')} impressions in 28 days` : ''}`,
    });
    return { ok: true, proposed: sent ? next.slug : null, remaining: queue.length - 1 };
  } catch (e) {
    const msg = String((e as Error)?.message ?? e);
    if (/402|403|credit|payment/i.test(msg)) await deps.send(to, '⏸ Cycle rollover paused: AI credits issue. Top up, then send /cycle_next.');
    return { ok: false, error: msg.slice(0, 200) };
  }
}

async function cycleStatus(supabase: SupabaseClient, deps: CycleDeps, chatId: number | string) {
  const target = cycleTargetYear();
  const { queue, held, archive, logs } = await buildQueue(supabase, deps, target);
  const done = logs.filter((l) => l.ai_status === 'published').length;
  const pending = logs.filter((l) => l.ai_status === 'drafted').length;
  const failed = logs.filter((l) => l.ai_status === 'discarded' && l.raw_update?.no_change).length;
  const skipped = logs.filter((l) => l.ai_status === 'discarded' && !l.raw_update?.no_change).length;
  const total = done + pending + skipped + failed + queue.length + held.length;
  await deps.send(chatId, [
    `🔁 <b>${target - 1} → ${target} exam cycle rollover</b>`,
    `✅ Moved to ${target}: <b>${done}</b> of ${total}${total ? ` (${Math.round((done / total) * 100)}%)` : ''}`,
    `⏳ Waiting for your tap: <b>${pending}</b>`,
    `📋 Still in the queue: <b>${queue.length}</b>`,
    held.length ? `🕒 Held until their exam finishes: <b>${held.length}</b>` : '',
    `⏭️ Skipped by you: <b>${skipped}</b>${failed ? ` · could not be built safely: <b>${failed}</b>` : ''}`,
    `🗄 Kept as ${target - 1} records (papers, answer keys, results, admit cards): <b>${archive.length}</b>`,
    '',
    queue.length ? `<b>Next up:</b>\n${queue.slice(0, 5).map((a) => `• ${escapeHtml(a.title)}${a.impressions ? ` — ${a.impressions.toLocaleString('en-IN')} imp` : ''}`).join('\n')}` : '',
    `Pace: one card per run, 3 runs a day, max ${MAX_CYCLE_PER_DAY} a day.`,
  ].filter(Boolean).join('\n'));
}

export async function handleCycleCommand(supabase: SupabaseClient, deps: CycleDeps, chatId: number | string, cmd: string, arg: string) {
  if (cmd === '/cycle_status') return cycleStatus(supabase, deps, chatId);
  if (cmd === '/cycle_next') return cyclePulse(supabase, deps, chatId);
  const year = cycleCommandYear(cmd);
  const target = cycleTargetYear();
  if (year && year !== target) return deps.send(chatId, `The cycle being rolled out now is <b>${target}</b>. Use /cycle${target} &lt;slug or link&gt;.`);
  if (!arg.trim()) return deps.send(chatId, `${CYCLE_HELP}\n\nUsage: /cycle${target} &lt;article slug or link&gt;`);
  const art = await loadArticle(supabase, arg);
  if (!art) return deps.send(chatId, `❓ No article found for <code>${escapeHtml(slugOf(arg))}</code>.`);
  if (cycleRole(art.title, art.slug) === 'archive') {
    return deps.send(chatId, `🗄 <b>${escapeHtml(art.title)}</b> is a record of a finished cycle (papers, answer key, result or admit card). Its year is a fact, so it is kept as it is.`);
  }
  if (!needsRollover(art.title, art.meta_title, art.slug, target)) {
    return deps.send(chatId, `👍 <b>${escapeHtml(art.title)}</b> does not carry ${target - 1} in its title, so there is nothing to roll over. Use /refresh for a normal update.`);
  }
  const { data: open } = await supabase.from('telegram_channel_posts').select('id').eq('ai_kind', 'cycle').eq('ai_status', 'drafted').eq('draft_id', art.id).limit(1);
  if (open?.length) return deps.send(chatId, '⏳ This article already has a rollover card waiting for your tap.');
  return proposeCycle(supabase, deps, chatId, art.id, target);
}

export async function handleCycleButton(supabase: SupabaseClient, deps: CycleDeps, cq: any) {
  const [action, id] = String(cq.data ?? '').split(':');
  const answer = (text: string, alert = false) => deps.tg('answerCallbackQuery', { callback_query_id: cq.id, text, show_alert: alert });
  if (!(await deps.admins()).includes(String(cq.from?.id))) return answer('You are not allowed to do this.', true);
  const chatId = cq.message?.chat?.id;
  const edit = (text: string, keyboard?: unknown) => cq.message?.message_id
    ? deps.tg('editMessageText', { chat_id: chatId, message_id: cq.message.message_id, text, parse_mode: 'HTML', disable_web_page_preview: true, ...(keyboard ? { reply_markup: { inline_keyboard: keyboard } } : {}) })
    : null;

  const { data: log } = await supabase.from('telegram_channel_posts')
    .select('id, draft_id, ai_title, ai_status, raw_update').eq('id', id).eq('ai_kind', 'cycle').maybeSingle();
  if (!log?.draft_id) return answer('This proposal no longer exists.');
  const raw = log.raw_update ?? {};
  const p = raw.proposal ?? {};
  const target = Number(raw.target);

  if (action === 'cyu') {
    if (log.ai_status !== 'published') return answer('Nothing to undo.');
    const { data: rev } = await supabase.from('article_maintenance_revisions').select('*')
      .eq('telegram_post_id', log.id).order('created_at', { ascending: false }).limit(1).maybeSingle();
    if (!rev) return answer('No saved version found for this change.', true);
    const { error } = await supabase.from('articles').update({
      title: rev.prior_title, meta_title: rev.prior_meta_title, meta_description: rev.prior_meta_description,
      content: rev.prior_content, updated_at: new Date().toISOString(),
    }).eq('id', log.draft_id);
    if (error) return answer('Undo failed.', true);
    await supabase.from('telegram_channel_posts').update({ ai_status: 'discarded', status: 'ignored', raw_update: { ...raw, undone: true } }).eq('id', id);
    await supabase.functions.invoke('google-index-now', { body: { articleId: log.draft_id, pageType: 'article', action: 'update' } }).catch(() => null);
    await edit(`↩️ <b>Undone</b> — ${escapeHtml(log.ai_title ?? '')} is back to its previous version. It will not be proposed again; use /cycle${target} with its link to retry.`);
    return answer('Restored.');
  }

  if (log.ai_status !== 'drafted') return answer('Already handled.');

  if (action === 'cys') {
    await supabase.from('telegram_channel_posts').update({ ai_status: 'discarded', status: 'ignored' }).eq('id', id);
    await edit(`⏭️ <b>Skipped</b> — ${escapeHtml(log.ai_title ?? '')} stays as it is. The next article comes with the next scheduled run.`);
    return answer('Skipped');
  }

  const { data: cur } = await supabase.from('articles').select('id, title, meta_title, meta_description, content, faq_schema').eq('id', log.draft_id).maybeSingle();
  if (!cur) return answer('Article not found.', true);
  if (!p.title || !p.meta_title || !target) return answer('This proposal is incomplete.', true);

  // Re-check against the article as it is NOW: it may have been edited since the card was sent.
  const wantsBody = action === 'cya' && !!p.content_html;
  const issues = wantsBody ? bodyIssues(String(cur.content), String(p.content_html), target) : [];
  const applyBody = wantsBody && !issues.length;

  // Save the current version first; without a saved copy nothing is changed.
  const { error: revError } = await supabase.from('article_maintenance_revisions').insert({
    article_id: cur.id, telegram_post_id: log.id, prior_title: cur.title, prior_meta_title: cur.meta_title,
    prior_meta_description: cur.meta_description, prior_content: cur.content, prior_faq_schema: cur.faq_schema,
  });
  if (revError) { console.error('cycle revision save failed:', revError.message); return answer('Could not save a backup, so nothing was changed.', true); }

  const patch: Record<string, unknown> = {
    title: String(p.title).slice(0, 140), meta_title: String(p.meta_title).slice(0, 60), updated_at: new Date().toISOString(),
  };
  if (p.meta_description) patch.meta_description = String(p.meta_description).slice(0, 155);
  if (applyBody) patch.content = String(p.content_html);
  const { error } = await supabase.from('articles').update(patch).eq('id', cur.id);
  if (error) { console.error('cycle apply failed:', error.message); return answer('Update failed — nothing was changed.', true); }

  await supabase.from('telegram_channel_posts').update({
    ai_status: 'published', status: 'converted', article_id: cur.id, raw_update: { ...raw, applied: applyBody ? 'full' : 'meta' },
  }).eq('id', id);
  const { error: ie } = await supabase.functions.invoke('google-index-now', { body: { articleId: cur.id, pageType: 'article', action: 'update' } });
  if (ie) console.error('cycle re-index failed:', ie.message);
  await edit([
    `✅ <b>${applyBody ? `Moved to the ${target} cycle` : `Title & meta moved to ${target}`}</b>`,
    escapeHtml(String(p.title)),
    wantsBody && !applyBody ? `🛡 Body left unchanged: the article changed since this card was sent (${escapeHtml(issues.slice(0, 2).join('; '))}).` : '',
    ie ? '⚠️ Re-index request failed — the sitemap will pick it up.' : '📡 Sent to Google for re-crawl.',
  ].filter(Boolean).join('\n'), [[{ text: '↩️ Undo', callback_data: `cyu:${log.id}` }]]);
  return answer('Done ✅');
}
