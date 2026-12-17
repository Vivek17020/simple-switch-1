// Deterministic extractors for ExamBriefs official sources.
// No AI here: these turn official HTML into typed candidate facts.

export interface ExtractedItem {
  target_table: "exam_important_dates" | "exam_resources" | "exam_facts";
  slot_key: string;
  change_type: "create" | "update";
  key: string;
  proposed: Record<string, unknown>;
  snippet: string;
  cycle_year: number | null;
  risk: "low" | "medium" | "high";
}

const HIGH_RISK_KEYS = [
  "eligibility",
  "age_limit",
  "qualification",
  "vacancies",
  "application_fee",
];

export function isHighRiskKey(key: string) {
  return HIGH_RISK_KEYS.some((k) => key.toLowerCase().includes(k));
}

/** Strip scripts/styles/tags and collapse whitespace so hashes ignore cosmetic churn. */
export function normalizeHtml(html: string, selectorHint?: string | null): string {
  let body = html;
  if (selectorHint) {
    // Crude region isolation: keep everything after the first occurrence of the hint.
    const idx = body.toLowerCase().indexOf(selectorHint.toLowerCase());
    if (idx > -1) body = body.slice(idx);
  }
  return body
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export async function sha256(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export function absoluteUrl(href: string, base: string): string | null {
  try {
    return new URL(href, base).toString();
  } catch {
    return null;
  }
}

interface RawLink {
  href: string;
  text: string;
}

export function extractLinks(html: string, base: string): RawLink[] {
  const out: RawLink[] = [];
  const re = /<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html)) !== null) {
    const href = absoluteUrl(m[1], base);
    const text = normalizeHtml(m[2]);
    if (href && text && text.length > 6) out.push({ href, text });
    if (out.length > 400) break;
  }
  return out;
}

const CYCLE_RE = /\b(20\d{2})\b/;

export function detectCycleYear(text: string): number | null {
  const m = text.match(CYCLE_RE);
  if (!m) return null;
  const year = Number(m[1]);
  const now = new Date().getUTCFullYear();
  // Only trust plausible cycles; anything far in the past/future goes to review as unknown.
  if (year < now - 1 || year > now + 2) return null;
  return year;
}

const DATE_RE =
  /\b(\d{1,2})[\/\-.\s](\d{1,2}|Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)[\/\-.\s](20\d{2})\b/i;

const MONTHS: Record<string, number> = {
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6,
  jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12,
};

export function parseDate(text: string): string | null {
  const m = text.match(DATE_RE);
  if (!m) return null;
  const day = Number(m[1]);
  const rawMonth = m[2].toLowerCase();
  const month = /^\d+$/.test(rawMonth) ? Number(rawMonth) : MONTHS[rawMonth.slice(0, 3)];
  const year = Number(m[3]);
  if (!month || month > 12 || day > 31) return null;
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

const RESOURCE_RULES: { match: RegExp; slot_key: string; resource_type: string }[] = [
  { match: /notification|advertis|notice of exam/i, slot_key: "notification", resource_type: "notification" },
  { match: /syllabus/i, slot_key: "syllabus", resource_type: "syllabus" },
  { match: /admit\s*card|e-?admit|hall ticket/i, slot_key: "admit_card", resource_type: "admit_card" },
  { match: /result|final result|marks/i, slot_key: "result", resource_type: "result" },
  { match: /answer\s*key/i, slot_key: "answer_key", resource_type: "answer_key" },
  { match: /apply\s*online|application\s*(portal|link)|registration/i, slot_key: "apply", resource_type: "apply_portal" },
  { match: /cut\s*-?off/i, slot_key: "cutoff", resource_type: "cutoff" },
];

const DATE_RULES: { match: RegExp; label: string; slot_key: string }[] = [
  { match: /apply\s*online|application|registration/i, label: "Application window", slot_key: "important_dates" },
  { match: /last date|closing date/i, label: "Last date to apply", slot_key: "important_dates" },
  { match: /admit\s*card/i, label: "Admit card", slot_key: "important_dates" },
  { match: /exam\s*date|date of exam|computer based/i, label: "Exam date", slot_key: "important_dates" },
  { match: /result/i, label: "Result", slot_key: "important_dates" },
  { match: /notification/i, label: "Notification release", slot_key: "important_dates" },
];

/**
 * Generic notice-board extractor. Works for SSC and RRB notice pages:
 * every anchor is classified into a resource and, when it carries a date, an
 * important-date candidate. Anything unclassified is dropped, never guessed.
 */
export function extractFromNoticeBoard(
  html: string,
  sourceUrl: string,
  examName: string
): ExtractedItem[] {
  const links = extractLinks(html, sourceUrl);
  const items: ExtractedItem[] = [];
  const seen = new Set<string>();

  const nameTokens = examName
    .toLowerCase()
    .split(/\s+/)
    .filter((t) => t.length > 2 && !["exam", "constable", "the"].includes(t));

  for (const link of links) {
    const text = link.text.trim();
    const haystack = `${text} ${link.href}`.toLowerCase();
    // Only keep notices that actually mention this exam.
    if (nameTokens.length && !nameTokens.some((t) => haystack.includes(t))) continue;

    const rule = RESOURCE_RULES.find((r) => r.match.test(text));
    if (!rule) continue;

    const cycle = detectCycleYear(text) ?? detectCycleYear(link.href);
    const key = `${rule.resource_type}:${link.href}`;
    if (seen.has(key)) continue;
    seen.add(key);

    items.push({
      target_table: "exam_resources",
      slot_key: rule.slot_key,
      change_type: "create",
      key,
      proposed: {
        resource_type: rule.resource_type,
        title: text.slice(0, 200),
        url: link.href,
        cycle_year: cycle,
      },
      snippet: text.slice(0, 500),
      cycle_year: cycle,
      risk: "low",
    });

    const eventDate = parseDate(text);
    if (eventDate) {
      const dateRule = DATE_RULES.find((r) => r.match.test(text));
      if (dateRule) {
        const dkey = `date:${dateRule.label}:${eventDate}`;
        if (!seen.has(dkey)) {
          seen.add(dkey);
          items.push({
            target_table: "exam_important_dates",
            slot_key: "important_dates",
            change_type: "update",
            key: dkey,
            proposed: {
              label: dateRule.label,
              event_date: eventDate,
              date_text: text.slice(0, 160),
              status: "upcoming",
            },
            snippet: text.slice(0, 500),
            cycle_year: cycle,
            // Dates are never auto-approved during the rollout.
            risk: "medium",
          });
        }
      }
    }
  }

  return items.slice(0, 40);
}
