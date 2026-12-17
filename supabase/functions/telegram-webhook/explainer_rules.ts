/** Pure rules for "How it works" explainers (no network) so they can be unit tested. */
import { fluffHits } from './cluster_quality.ts';
import { parseExamDraft } from './exam_rules.ts';

/** Same tolerant <<<META>>> / <<<HTML>>> format the exam drafts use. */
export const parseExplainerDraft = parseExamDraft;

const SITE_ORIGIN = /^https?:\/\/(www\.)?thebulletinbriefs\.in/i;
const LINK_RE = /<a\b[^>]*\bhref\s*=\s*"([^"]*)"[^>]*>([\s\S]*?)<\/a>/gi;

export const EXPLAINER_MIN_WORDS = 1100;

export type Bridge = { label: string; path: string };

/** Site path of a link ("/category/x"), or null when it points to another website. */
export function sitePath(href: string): string | null {
  const h = String(href ?? '').trim().replace(SITE_ORIGIN, '');
  if (!h.startsWith('/') || h.startsWith('//')) return null;
  return h.replace(/[?#].*$/, '').replace(/\/+$/, '') || '/';
}

function words(html: string): number {
  return html.replace(/<pre[\s\S]*?<\/pre>/g, ' ').replace(/<[^>]+>/g, ' ').split(/\s+/).filter(Boolean).length;
}

/** Evergreen link: no year, so the page never looks dated. */
export function explainerSlug(title: string): string {
  return String(title).toLowerCase().replace(/\b(19|20)\d\d(-\d\d)?\b/g, ' ').replace(/[^a-z0-9\s-]/g, '')
    .trim().replace(/[\s-]+/g, '-').slice(0, 90).replace(/-+$/, '');
}

/** "sports", "spt" or "sports_tech" all pick the sports pillar. */
export function matchesPillar(arg: string, row: { pillar: string; code: string }): boolean {
  const a = arg.toLowerCase().replace(/[^a-z]/g, '');
  if (!a) return true;
  return row.pillar.replace(/_/g, '').startsWith(a) || String(row.code).toLowerCase().split('-')[1] === a;
}

/**
 * Keeps only internal links the plan allows and https links to other websites.
 * Anything else loses the link but keeps its words, so no dead or invented link is saved.
 */
export function keepAllowedLinks(html: string, allowedPaths: string[]): { html: string; removed: string[] } {
  const allowed = new Set(allowedPaths.map((p) => sitePath(p)).filter(Boolean) as string[]);
  const removed: string[] = [];
  const out = html.replace(LINK_RE, (tag, href: string, text: string) => {
    const path = sitePath(href);
    if (path !== null) {
      if (allowed.has(path)) return tag;
    } else if (/^https:\/\//i.test(href.trim())) return tag;
    removed.push(href);
    return text;
  });
  return { html: out, removed };
}

/** Removes the link (not the words) for each listed address. */
export function unwrapLinks(html: string, hrefs: string[]): string {
  const drop = new Set(hrefs);
  return html.replace(LINK_RE, (tag, href: string, text: string) => (drop.has(href) ? text : tag));
}

export function externalLinks(html: string): string[] {
  const out = new Set<string>();
  for (const m of html.matchAll(LINK_RE)) if (sitePath(m[1]) === null && /^https:\/\//i.test(m[1].trim())) out.add(m[1].trim());
  return [...out];
}

export function internalLinkPaths(html: string): string[] {
  const out = new Set<string>();
  for (const m of html.matchAll(LINK_RE)) { const p = sitePath(m[1]); if (p !== null) out.add(p); }
  return [...out];
}

/**
 * Explainer gate. `blocking` problems stop publishing; `warnings` are shown to the editor.
 * Structure: direct-answer box, mechanics with a diagram, exam/industry takeaway, glossary, FAQ.
 */
export function explainerIssues(html: string, bridges: Bridge[]): { blocking: string[]; warnings: string[]; words: number } {
  const blocking: string[] = [];
  const warnings: string[] = [];
  const total = words(html);

  const quick = html.match(/<div class="geo-quick-answer">([\s\S]*?)<\/div>/)?.[1];
  if (!quick) blocking.push('No direct-answer box at the top');
  else {
    const n = words(quick);
    if (n < 60 || n > 180) warnings.push(`Direct answer is ${n} words (aim for 100-150)`);
  }
  if (!/class="mermaid"/.test(html)) blocking.push('No diagram');
  if (/<img\b/i.test(html)) blocking.push('Contains an image tag');
  if (/<(h1|script|style|iframe)\b/i.test(html)) blocking.push('Contains a tag that is not allowed (h1, script, style, iframe)');
  if (/<[^>]+\son\w+\s*=/i.test(html)) blocking.push('Contains inline script attributes');
  const fluff = fluffHits(html);
  if (fluff.length) blocking.push(`Filler phrases: ${fluff.join(', ')}`);
  if (!externalLinks(html).length) blocking.push('No link to an official source');

  const linked = new Set(internalLinkPaths(html));
  const bridgePaths = bridges.map((b) => sitePath(b.path)).filter(Boolean) as string[];
  const need = Math.min(2, bridgePaths.length);
  const have = bridgePaths.filter((p) => linked.has(p)).length;
  if (have < need) blocking.push(`Only ${have} of the ${bridgePaths.length} cross-section links are in the article (needs ${need})`);

  if (total < EXPLAINER_MIN_WORDS) warnings.push(`Only ${total} words (target ${EXPLAINER_MIN_WORDS}+)`);
  const h2 = [...html.matchAll(/<h2[^>]*>([\s\S]*?)<\/h2>/gi)].map((m) => m[1].replace(/<[^>]+>/g, ''));
  if (h2.length < 4) warnings.push('Fewer than 4 sections');
  if (!/<table/i.test(html)) warnings.push('No table');
  if (!h2.some((t) => /syllabus|exam|interview|industry|career/i.test(t))) warnings.push('No exam / industry takeaway section');
  if (!h2.some((t) => /glossary|key terms/i.test(t))) warnings.push('No glossary section');
  if (!h2.some((t) => /frequently asked|faq/i.test(t))) warnings.push('No FAQ section');
  return { blocking, warnings, words: total };
}
