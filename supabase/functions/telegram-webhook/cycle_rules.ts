/**
 * Pure rules for the yearly exam-cycle rollover (no network) so they can be unit tested.
 * "old" = the cycle that just finished, "target" = the cycle readers now search for.
 */
import { sameInternalLinks } from './exam_link_lock.ts';

/** From November the next year's cycle becomes the target (same switch as the exam drafting engine). */
export function cycleTargetYear(now = new Date()): number {
  return now.getUTCMonth() >= 10 ? now.getUTCFullYear() + 1 : now.getUTCFullYear();
}

/** Pages that are a record of a finished cycle: their year is a fact and must never be rolled forward. */
const ARCHIVE = /previous[\s-]year (question )?papers?|question papers?|exam papers?|\bpyqs?\b|answer[\s-]keys?|\bresults?\b|admit[\s-]cards?|merit[\s-]list|score[\s-]?card|response[\s-]sheet|year[\s-]wise|paper analysis|exam analysis/i;

export type CycleRole = 'forward' | 'archive';

export function cycleRole(title: string, slug = ''): CycleRole {
  return ARCHIVE.test(`${title} ${String(slug).replace(/-/g, ' ')}`) ? 'archive' : 'forward';
}

/** True when a forward-looking article still carries the finished cycle's year in its title or search title. */
export function needsRollover(title: string, metaTitle: string | null | undefined, slug: string, target: number): boolean {
  if (cycleRole(title, slug) === 'archive') return false;
  const old = String(target - 1), next = String(target);
  const meta = metaTitle || title;
  if (!title.includes(old) && !meta.includes(old)) return false;
  return !(title.includes(next) && meta.includes(next));
}

export type ExamDate = { label?: string | null; event_date?: string | null; date_text?: string | null; status?: string | null };

const RUNNING_MILESTONE = /exam|admit|result|answer key|cbt|tier|paper|pet\b|pst\b|physical|interview|document|\bdv\b|merit/i;

const STAGE_OVER = /complete|done|over|held|conducted|cancel/i;

/**
 * The finished cycle is still running while one of its exam-stage milestones is due in the next 90 days,
 * or is named for the finished year and still has no fixed date. Milestones named only for the target
 * year belong to the new cycle and never hold an article back.
 */
export function cycleStillRunning(dates: ExamDate[], now = new Date(), target = cycleTargetYear(now)): ExamDate | null {
  const today = now.toISOString().slice(0, 10);
  const horizon = new Date(now.getTime() + 90 * 864e5).toISOString().slice(0, 10);
  const old = String(target - 1), next = String(target);
  return dates.find((d) => {
    const label = String(d.label ?? '');
    if (!RUNNING_MILESTONE.test(label)) return false;
    if (label.includes(next) && !label.includes(old)) return false;
    if (d.event_date) return d.event_date >= today && d.event_date <= horizon;
    return label.includes(old) && !STAGE_OVER.test(String(d.status ?? ''));
  }) ?? null;
}

export function plainText(html: string): string {
  return String(html ?? '').replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ').replace(/&amp;/gi, '&').replace(/\s+/g, ' ').trim();
}

/** Text of every table row — cut-off, vacancy and schedule tables are benchmark data. */
export function tableRows(html: string): string[] {
  return (String(html ?? '').match(/<tr\b[\s\S]*?<\/tr>/gi) ?? []).map(plainText).filter(Boolean);
}

export function numberTokens(html: string): Set<string> {
  return new Set((plainText(html).match(/\d+(?:[.,]\d+)*/g) ?? []).map((n) => n.replace(/,/g, '')));
}

export function quickAnswerText(html: string): string {
  const m = String(html ?? '').match(/<div[^>]*class=["'][^"']*geo-quick-answer[^"']*["'][^>]*>([\s\S]*?)<\/div>/i);
  return m ? plainText(m[1]) : '';
}

/**
 * Safety check on a rolled-over body. Any issue means the body is NOT applied (title and meta only).
 *  - editor-placed internal links are identical
 *  - every existing table row is kept word for word (previous-cycle cut-offs, vacancies, dates)
 *  - no figure disappears and no new figure appears, apart from the cycle years themselves
 *  - the article is not shortened and it does talk about the target cycle
 */
export function bodyIssues(oldHtml: string, newHtml: string, target: number): string[] {
  const issues: string[] = [];
  const old = target - 1;
  if (!sameInternalLinks(oldHtml, newHtml)) issues.push('internal links were changed');

  const newRows = new Set(tableRows(newHtml));
  const lostRows = tableRows(oldHtml).filter((r) => !newRows.has(r));
  if (lostRows.length) issues.push(`${lostRows.length} existing table row(s) were edited or removed`);

  const before = numberTokens(oldHtml), after = numberTokens(newHtml);
  const yy = (y: number) => String(y % 100).padStart(2, '0');
  const mayVanish = new Set([String(old), yy(old)]);
  const mayAppear = new Set([String(target), String(target + 1), yy(target), yy(target + 1)]);
  const removed = [...before].filter((n) => (n.length > 1) && !after.has(n) && !mayVanish.has(n));
  const invented = [...after].filter((n) => (n.length > 1) && !before.has(n) && !mayAppear.has(n));
  if (removed.length) issues.push(`figures removed: ${removed.slice(0, 5).join(', ')}`);
  if (invented.length) issues.push(`new figures not in the article: ${invented.slice(0, 5).join(', ')}`);

  const a = plainText(oldHtml), b = plainText(newHtml);
  if (b.length < a.length * 0.85) issues.push('article was shortened');
  if (!b.includes(String(target))) issues.push(`body never mentions ${target}`);
  if (a.includes(String(old)) && !b.includes(String(old))) issues.push(`${old} reference data was dropped`);
  return issues;
}
