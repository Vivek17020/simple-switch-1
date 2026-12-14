import { adminTelegramIds, aiKey, connectorKey } from '../_shared/connector_keys.ts';
/**
 * Topic Cluster Engine — runs inside @thebulletinbriefsbot (Bot 2).
 *
 * Drafts GeeksforGeeks-style technical articles for the 444-query plan
 * (tech_cluster_queries) into the Technology section. Every article:
 *  - has NO featured image (image_url stays null); visuals are Mermaid diagrams,
 *    code blocks and comparison tables inside the body
 *  - carries tech_meta (difficulty, prerequisites, tested_on, quick answer)
 *  - links up to its parent query article and sideways to published siblings
 *  - is saved as a private draft and only goes live after an admin tap
 */
import type { SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { streamText } from 'npm:ai';
import { createLovableAiGatewayProvider } from '../_shared/ai-gateway.ts';
import { escapeHtml, parseJsonBlock, slugify } from '../_shared/tg.ts';
import PLAN from './cluster_plan.json' with { type: 'json' };
import { FORMAT_RULES, parseDraft, qualityIssues } from './cluster_quality.ts';
import { resolveTechAuthor } from './cluster_author.ts';

const SITE_URL = 'https://www.thebulletinbriefs.in';
const AI_MODEL = 'google/gemini-3.8-flash';

type Send = (chatId: number | string, text: string, extra?: Record<string, unknown>) => Promise<any>;
type Tg = (method: string, body: Record<string, unknown>) => Promise<any>;

export const CLUSTER_HELP = [
  '🧩 <b>Topic Cluster Engine</b> (Technology hub)',
  '/cluster — progress per hub',
  '/cluster next — draft the next topic in plan order',
  '/cluster draft Q012 — draft a specific topic',
  '/cluster import — load/refresh the 444-topic plan',
].join('\n');

const SYSTEM = `You are a senior engineer and technical editor writing for TheBulletinBriefs Technology hub, in the style of GeeksforGeeks / Real Python: precise, practical, zero fluff.
Quality rules (Google helpful content + E-E-A-T):
- Answer the query in the first 2-3 sentences. No filler intros, no "In today's world".
- Accuracy over length. Never invent statistics, benchmark numbers, release dates, prices or quotes. If a number is not stable/verifiable, describe it qualitatively.
- Explain concepts with concrete examples, diagrams and tables, not adjectives.
- Code must be correct, complete and runnable for the stated version.
- Headings are phrased as the questions people search.
- Write for Indian and global learners in clear, simple English.
- The first paragraph is 2 sentences that directly answer the query. Banned phrases: "In today's fast-paced/digital world", "ever-evolving", "delve into", "let's dive in", "game-changer", "in the realm of", "In conclusion".
- Prefer tables and bullet lists for dates, eligibility, pricing, specs and pros/cons.
- Always include at least 2 direct links to official sources (official docs, pricing pages, GitHub repos, notification PDFs or registration portals) as <a href="https://..." rel="noopener">.
- Commercial/comparison topics: open with a clear verdict ("Pick X if..., Y if..."), give honest pros AND cons for every option, a pricing table that links to each official pricing page instead of quoting unverified prices, and a "Who should choose what" section. Never claim to have personally tested a product.
HTML rules for the body:
- Use <h2>/<h3>, <p>, <ul>/<ol>, <table> (with <thead>), <strong>.
- Diagrams: <pre class="mermaid">flowchart TD ...</pre> using valid Mermaid syntax (flowchart, sequenceDiagram or classDiagram). Quote labels that contain punctuation, e.g. A["Input (text)"]. No HTML inside Mermaid.
- Code: <pre><code class="language-python">...</code></pre> with HTML-escaped < > &.
- A pitfalls section using <div class="tech-pitfall"><p>...</p></div> for each pitfall.
- End with an <h2>Frequently asked questions</h2> section of 4-6 <h3> questions.
- No <img>, no <h1>, no inline styles, no scripts, no external links except official sources (documentation, pricing pages, GitHub repos, official notices).
- Internal links: use only the URLs provided to you, as <a href="/article/slug">descriptive anchor</a>.`;

function admins(): Promise<string[]> {
  return adminTelegramIds();
}

async function ai(system: string, prompt: string): Promise<string> {
  const gateway = createLovableAiGatewayProvider(await aiKey());
  const result = streamText({
    model: gateway(AI_MODEL), system, prompt,
    providerOptions: { lovable: { reasoningEffort: 'low' } },
  });
  return await result.text;
}

export async function importPlan(supabase: SupabaseClient): Promise<number> {
  const rows = PLAN as any[];
  for (let i = 0; i < rows.length; i += 100) {
    const { error } = await supabase.from('tech_cluster_queries')
      .upsert(rows.slice(i, i + 100), { onConflict: 'query_code', ignoreDuplicates: true });
    if (error) throw new Error(`Import failed: ${error.message}`);
  }
  const { count } = await supabase.from('tech_cluster_queries').select('id', { count: 'exact', head: true });
  return count ?? 0;
}

async function status(supabase: SupabaseClient, chatId: number | string, send: Send) {
  const { data } = await supabase.from('tech_cluster_queries').select('phase, hub, status').order('phase');
  if (!data?.length) return send(chatId, 'The plan is not loaded yet. Send /cluster import.');
  const hubs = new Map<string, { phase: number; total: number; drafted: number; published: number }>();
  for (const r of data) {
    const h = hubs.get(r.hub) ?? { phase: r.phase, total: 0, drafted: 0, published: 0 };
    h.total++; if (r.status === 'drafted') h.drafted++; if (r.status === 'published') h.published++;
    hubs.set(r.hub, h);
  }
  const lines = [...hubs.entries()].map(([hub, h]) =>
    `P${h.phase} · ${escapeHtml(hub)}: ✅ ${h.published} · 📝 ${h.drafted} · ${h.total} total`);
  await send(chatId, ['🧩 <b>Cluster progress</b>', '', ...lines, '', CLUSTER_HELP].join('\n'));
}

/** Plan order: phase, then Pillar → Sub-pillar → Supporting, then ID. */
async function nextQuery(supabase: SupabaseClient) {
  const { data } = await supabase.from('tech_cluster_queries').select('*').eq('status', 'backlog')
    .order('phase').order('query_code').limit(200);
  const rank: Record<string, number> = { Pillar: 0, 'Sub-pillar': 1, Supporting: 2 };
  const first = data?.[0]?.phase;
  return (data ?? []).filter((r) => r.phase === first)
    .sort((a, b) => (rank[a.role] ?? 3) - (rank[b.role] ?? 3) || a.query_code.localeCompare(b.query_code))[0] ?? null;
}

async function linkTargets(supabase: SupabaseClient, q: any) {
  const { data } = await supabase.from('tech_cluster_queries')
    .select('target_query, role, sub_cluster, article_id, articles:article_id(slug, title, published)')
    .eq('cluster', q.cluster).eq('status', 'published').limit(40);
  const links = (data ?? []).filter((r: any) => r.articles?.published).map((r: any) => ({
    url: `/article/${r.articles.slug}`, title: r.articles.title,
    relation: r.target_query === q.parent_query ? 'PARENT (must link)' : r.sub_cluster === q.sub_cluster ? 'sibling' : 'same cluster',
  }));
  return links.sort((a, b) => (a.relation.startsWith('PARENT') ? -1 : 0) - (b.relation.startsWith('PARENT') ? -1 : 0)).slice(0, 10);
}

async function draftQuery(supabase: SupabaseClient, chatId: number | string, send: Send, q: any) {
  await supabase.from('tech_cluster_queries').update({ status: 'drafting', last_error: null }).eq('id', q.id);
  await send(chatId, `✍️ Drafting <b>${escapeHtml(q.query_code)}</b> — “${escapeHtml(q.target_query)}” (${escapeHtml(q.content_format)})…`);
  try {
    const rules = FORMAT_RULES[q.content_format] ?? FORMAT_RULES.Explainer;
    const links = await linkTargets(supabase, q);
    const prompt = [
      `Target search query: "${q.target_query}"`,
      `Hub: ${q.hub} › Cluster: ${q.cluster} › Sub-cluster: ${q.sub_cluster ?? '-'}`,
      `Role in cluster: ${q.role}. Search intent: ${q.search_intent ?? 'Informational'}.`,
      `Format: ${q.content_format}. ${rules.rules}`,
      q.authority_angle ? `Authority angle (what makes it expert): ${q.authority_angle}` : '',
      q.parent_query ? `Parent topic this links up to: "${q.parent_query}"` : '',
      links.length ? `Published internal pages you may link to:\n${links.map((l) => `- ${l.url} — ${l.title} [${l.relation}]`).join('\n')}` : 'No related pages are published yet; do not invent internal links.',
      `Minimum ${rules.minWords} words of real explanation.`,
      '',
      'Respond EXACTLY in this format:',
      '<<<META>>>',
      '{"title":"human title (not the raw query), <=65 chars","meta_title":"<=60 chars","meta_description":"<=155 chars","excerpt":"1-2 sentences","quick_answer":"40-80 word direct answer","difficulty":"Beginner|Intermediate|Advanced","prerequisites":["..."],"tested_on":"e.g. Python 3.12 or empty","keywords":["..."],"faq":[{"q":"...","a":"..."}]}',
      '<<<HTML>>>',
      '<h2>...</h2> ...full article body...',
    ].filter(Boolean).join('\n');

    const parsed = parseDraft(await ai(SYSTEM, prompt));
    if (!parsed) throw new Error('The AI response was not in the expected format.');
    const { meta, html } = parsed;
    const { issues, words } = qualityIssues(html, q.content_format);

    const { data: cat } = await supabase.from('categories').select('id, name').eq('slug', q.category_slug).maybeSingle();
    if (!cat) throw new Error(`Category ${q.category_slug} not found.`);

    let slug = slugify(String(meta.title || q.target_query));
    const { data: clash } = await supabase.from('articles').select('id').eq('slug', slug).maybeSingle();
    if (clash) slug = `${slug}-${q.query_code.toLowerCase()}`;

    const faq = Array.isArray(meta.faq) ? meta.faq.slice(0, 8) : [];
    const row = {
      title: String(meta.title || q.target_query).slice(0, 180),
      slug,
      content: html,
      excerpt: String(meta.excerpt ?? '').slice(0, 500),
      ...await resolveTechAuthor(supabase),
      category_id: cat.id,
      image_url: null,
      meta_title: String(meta.meta_title || meta.title).slice(0, 60),
      meta_description: String(meta.meta_description ?? '').slice(0, 155),
      primary_keyword: q.target_query,
      seo_keywords: Array.isArray(meta.keywords) ? meta.keywords.slice(0, 10).map(String) : [q.target_query],
      tags: [q.cluster, q.sub_cluster].filter((t: string | null) => t && t !== '(pillar page)'),
      published: false,
      status: 'draft',
      published_at: null,
      reading_time: Math.max(1, Math.ceil(words / 200)),
      language: 'en',
      tech_meta: {
        difficulty: meta.difficulty ?? null,
        prerequisites: Array.isArray(meta.prerequisites) ? meta.prerequisites.slice(0, 6).map(String) : [],
        tested_on: meta.tested_on || null,
        quick_answer: meta.quick_answer ?? null,
        query_code: q.query_code,
        content_format: q.content_format,
      },
      faq_schema: faq.length ? {
        '@context': 'https://schema.org', '@type': 'FAQPage',
        mainEntity: faq.map((f: any) => ({ '@type': 'Question', name: String(f.q), acceptedAnswer: { '@type': 'Answer', text: String(f.a) } })),
      } : null,
    };

    // Replace an earlier unpublished draft for this query (regenerate).
    if (q.article_id) await supabase.from('articles').delete().eq('id', q.article_id).eq('published', false);
    const { data: art, error } = await supabase.from('articles').insert(row).select('id').single();
    if (error || !art) throw new Error(`Could not save draft: ${error?.message}`);
    await supabase.from('tech_cluster_queries').update({ status: 'drafted', article_id: art.id, drafted_at: new Date().toISOString() }).eq('id', q.id);

    const diagrams = (html.match(/class="mermaid"/g) ?? []).length;
    const codes = (html.match(/<code class="language-/g) ?? []).length;
    const tables = (html.match(/<table/g) ?? []).length;
    await send(chatId, [
      '📝 <b>Tech draft ready</b> — private, nothing is live',
      '',
      `<b>${escapeHtml(row.title)}</b>`,
      `🧩 ${escapeHtml(q.query_code)} · ${escapeHtml(q.role)} · ${escapeHtml(q.content_format)}`,
      `📂 Technology › ${escapeHtml(cat.name)} · /article/${escapeHtml(slug)}`,
      `📄 ${words} words · 📊 ${diagrams} diagrams · 💻 ${codes} code blocks · 📋 ${tables} tables · 🔗 ${links.length} internal links`,
      `🎯 ${escapeHtml(String(meta.difficulty ?? ''))} · no featured image (diagram-led)`,
      issues.length ? `⚠️ Quality gate: ${escapeHtml(issues.join('; '))}` : '✅ Quality gate passed',
      '',
      'Review the preview in the admin articles list before publishing.',
    ].join('\n'), {
      reply_markup: { inline_keyboard: [
        [{ text: '✅ Publish & index', callback_data: `clpub:${q.id}` }, { text: '🔁 Regenerate', callback_data: `clre:${q.id}` }],
        [{ text: '🗑 Discard', callback_data: `cldel:${q.id}` }],
      ] },
    });
  } catch (e) {
    const message = String((e as Error)?.message ?? e).slice(0, 400);
    await supabase.from('tech_cluster_queries').update({ status: 'backlog', last_error: message }).eq('id', q.id);
    throw e;
  }
}

export async function handleClusterCommand(supabase: SupabaseClient, chatId: number | string, arg: string, send: Send) {
  const [sub, code] = arg.trim().split(/\s+/);
  switch ((sub ?? '').toLowerCase()) {
    case 'import': {
      const n = await importPlan(supabase);
      return send(chatId, `📥 Plan loaded — ${n} topics in the Technology queue.`);
    }
    case 'next': {
      const q = await nextQuery(supabase);
      if (!q) return send(chatId, 'Nothing left in the backlog (or the plan is not imported yet).');
      return draftQuery(supabase, chatId, send, q);
    }
    case 'draft': {
      if (!code) return send(chatId, 'Usage: /cluster draft Q012');
      const { data: q } = await supabase.from('tech_cluster_queries').select('*').eq('query_code', code.toUpperCase()).maybeSingle();
      if (!q) return send(chatId, `No topic ${escapeHtml(code)} in the plan.`);
      if (q.status === 'published') return send(chatId, `${escapeHtml(q.query_code)} is already published.`);
      return draftQuery(supabase, chatId, send, q);
    }
    default:
      return status(supabase, chatId, send);
  }
}

export async function handleClusterButton(supabase: SupabaseClient, cq: any, send: Send, tg: Tg) {
  const [action, id] = String(cq.data ?? '').split(':');
  const answer = (text: string, alert = false) => tg('answerCallbackQuery', { callback_query_id: cq.id, text, show_alert: alert });
  if (!(await admins()).includes(String(cq.from?.id))) return answer('You are not allowed to do this.', true);
  const chatId = cq.message?.chat?.id;
  const { data: q } = await supabase.from('tech_cluster_queries').select('*').eq('id', id).maybeSingle();
  if (!q) return answer('This topic no longer exists.');
  const edit = (text: string) => cq.message?.message_id && tg('editMessageText', {
    chat_id: chatId, message_id: cq.message.message_id, text, parse_mode: 'HTML', disable_web_page_preview: true,
  });

  if (action === 'clre') {
    if (q.status === 'published') return answer('Already published.');
    await answer('Regenerating…');
    return draftQuery(supabase, chatId, send, q);
  }
  if (q.status !== 'drafted' || !q.article_id) return answer('Already handled.');

  if (action === 'cldel') {
    await supabase.from('articles').delete().eq('id', q.article_id).eq('published', false);
    await supabase.from('tech_cluster_queries').update({ status: 'backlog', article_id: null }).eq('id', q.id);
    await answer('Discarded');
    return edit(`🗑 <b>Discarded</b> — ${escapeHtml(q.query_code)} is back in the queue.`);
  }

  if (action === 'clpub') {
    const now = new Date().toISOString();
    const { data: rows, error } = await supabase.from('articles')
      .update({ published: true, status: 'published', published_at: now })
      .eq('id', q.article_id).eq('published', false).select('slug, title');
    if (error || !rows?.length) return answer('Publishing failed or already handled.', true);
    await supabase.from('tech_cluster_queries').update({ status: 'published', published_at: now, last_reviewed: now }).eq('id', q.id);
    const { error: ie } = await supabase.functions.invoke('google-index-now', {
      body: { articleId: q.article_id, pageType: 'article', action: 'publish' },
    });
    if (ie) console.error('cluster publish indexing failed:', ie.message);
    await answer('Published ✅');
    return edit(`✅ <b>Published</b> — ${escapeHtml(rows[0].title)}\n🔗 ${SITE_URL}/article/${escapeHtml(rows[0].slug)}\n${ie ? '⚠️ Index request failed; the sitemap will pick it up.' : '📡 Sent to Google for indexing.'}`);
  }
  return answer('Unknown action.');
}

/**
 * Scheduled, paced drafting (pg_cron, twice daily). One draft per run, never
 * more: skips while a draft awaits review or within 8h of the last draft, so
 * publishing velocity stays natural and AI credits are never burned on piles.
 * Pauses after an AI credit/permission error until an admin drafts manually.
 */
export async function clusterPulse(supabase: SupabaseClient, send: Send): Promise<Record<string, unknown>> {
  const ids = await admins();
  if (!ids.length) return { ok: false, skipped: 'no admins configured' };
  const { data: pending } = await supabase.from('tech_cluster_queries')
    .select('id, drafted_at, last_error').in('status', ['drafted', 'drafting']).limit(1);
  if (pending?.length) return { ok: true, skipped: 'draft awaiting review' };
  const { data: last } = await supabase.from('tech_cluster_queries')
    .select('drafted_at, last_error').not('drafted_at', 'is', null).order('drafted_at', { ascending: false }).limit(1).maybeSingle();
  if (last?.drafted_at && Date.now() - new Date(last.drafted_at).getTime() < 8 * 3600_000) return { ok: true, skipped: 'too soon' };
  const { data: failed } = await supabase.from('tech_cluster_queries').select('last_error')
    .like('last_error', 'PAUSED:%').limit(1);
  if (failed?.length) return { ok: true, skipped: 'paused on AI credits' };
  const q = await nextQuery(supabase);
  if (!q) return { ok: true, skipped: 'backlog empty' };
  try {
    await draftQuery(supabase, Number(ids[0]), send, q);
    return { ok: true, drafted: q.query_code };
  } catch (e) {
    const msg = String((e as Error)?.message ?? e);
    if (/402|403|credit|payment/i.test(msg)) {
      await supabase.from('tech_cluster_queries').update({ last_error: `PAUSED: ${msg.slice(0, 300)}` }).eq('id', q.id);
      await send(ids[0], '⏸ Scheduled cluster drafting paused: AI credits/permission issue. Top up, then send /cluster next to resume.');
    }
    return { ok: false, error: msg.slice(0, 200) };
  }
}
