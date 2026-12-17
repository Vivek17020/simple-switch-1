/** Pure exam-plan rules (no network) so they can be unit tested. */
export const SIBLING_WORDS: Record<string, RegExp> = {
  pillar: /notification|recruitment|exam date|complete guide|selection process|vacanc/i,
  syllabus: /syllabus|exam pattern/i,
  eligibility: /eligib|age limit|qualification/i,
  cutoff: /cut[\s-]?off/i,
  preparation: /prepar|study plan|strategy|books/i,
  pyq: /previous year|question paper|pyq/i,
};

/** Categories whose articles count as exam articles (editor-placed links are locked there). */
export const EXAM_PARENT_SLUGS = new Set(['jobs']);
export const EXAM_CATEGORY_SLUGS = new Set(['exams', 'ssb-exam-prep', 'previous-year-papers', 'exam-updates', 'admit-cards', 'results']);

/** Year the content targets: from November the next year's cycle becomes the focus. */
export function nextYearLabel(now = new Date()): string {
  const y = now.getUTCFullYear();
  return now.getUTCMonth() >= 10 ? String(y + 1) : `${y}-${String((y + 1) % 100).padStart(2, '0')}`;
}

export function examPattern(examName: string): RegExp {
  const core = examName.replace(/\(.*?\)/g, '').trim().split(/\s+/).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('[\\s-]*');
  return new RegExp(`\\b${core}\\b`, 'i');
}

/** Extracts the first balanced {...} object from text. */
function firstJson(text: string): { obj: Record<string, any>; end: number } | null {
  const start = text.indexOf('{');
  if (start === -1) return null;
  let depth = 0, inStr = false, esc = false;
  for (let i = start; i < text.length; i++) {
    const c = text[i];
    if (inStr) { if (esc) esc = false; else if (c === '\\') esc = true; else if (c === '"') inStr = false; continue; }
    if (c === '"') inStr = true;
    else if (c === '{') depth++;
    else if (c === '}' && --depth === 0) {
      try { return { obj: JSON.parse(text.slice(start, i + 1)), end: i + 1 }; } catch { return null; }
    }
  }
  return null;
}

/**
 * Tolerant parser for exam drafts. Accepts the <<<META>>>/<<<HTML>>> format even when the
 * model wraps parts in code fences, bolds the markers, adds spaces, or drops the markers
 * entirely (JSON first, HTML after).
 */
export function parseExamDraft(raw: string): { meta: Record<string, any>; html: string } | null {
  const text = String(raw ?? '').replace(/```(?:json|html)?/gi, '');
  const mm = text.match(/<{2,3}\s*META\s*>{2,3}/i);
  const hm = text.match(/<{2,3}\s*HTML\s*>{2,3}/i);
  let meta: Record<string, any> | null = null;
  let html = '';
  if (mm && hm && hm.index! > mm.index!) {
    meta = firstJson(text.slice(mm.index! + mm[0].length, hm.index!))?.obj ?? null;
    html = text.slice(hm.index! + hm[0].length);
  } else {
    const j = firstJson(text);
    if (j) { meta = j.obj; html = text.slice(j.end); }
    if (hm) html = text.slice(hm.index! + hm[0].length);
  }
  html = html.replace(/^[\s*]+/, '');
  const firstTag = html.indexOf('<');
  if (firstTag > 0) html = html.slice(firstTag);
  html = html.trim();
  if (!meta || typeof meta !== 'object' || !meta.title || html.length < 200 || !/<(h2|p|div)/i.test(html)) return null;
  return { meta, html };
}

/** True when an existing article is about the same exam AND the same sibling topic. */
export function matchesSibling(examName: string, sibling: string, title: string, slug: string): boolean {
  const text = `${title} ${String(slug).replace(/-/g, ' ')}`;
  return examPattern(examName).test(text) && (SIBLING_WORDS[sibling]?.test(text) ?? false);
}

