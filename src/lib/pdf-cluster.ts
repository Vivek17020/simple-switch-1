/**
 * PDF / answer-key cluster map.
 *
 * Search Console shows the "PDF + answer key" intent is the only pattern on the
 * site with a 6%+ CTR. This map turns that intent into a real internal-link
 * cluster: every exam family has one hub ("money") article, and every other
 * article in the family links up to it, plus sideways to its sibling PDF pages.
 */

export interface ExamFamily {
  /** Stable key used in query caches and cluster headings. */
  key: string;
  /** Human label, used in anchor text. */
  label: string;
  /** Slug prefixes / keywords that place an article in this family. Ordered, most specific first. */
  match: string[];
  /** The hub article every family member should link to. */
  hubSlug: string;
  /** Anchor text used for in-content contextual links. */
  hubAnchor: string;
}

/** Ordered most-specific-first — `detectFamily` returns the first match. */
export const EXAM_FAMILIES: ExamFamily[] = [
  {
    key: "ssc-gd",
    label: "SSC GD Constable",
    match: ["ssc-gd", "ssc gd"],
    hubSlug: "ssc-gd-previous-year-papers-2026-free-pdf-download-solutions",
    hubAnchor: "SSC GD previous year papers 2026 (free PDF + answer key)",
  },
  {
    key: "ssc-cgl",
    label: "SSC CGL",
    match: ["ssc-cgl", "ssc cgl"],
    hubSlug: "ssc-cgl-previous-year-papers",
    hubAnchor: "SSC CGL previous year papers with PDF and answer key",
  },
  {
    key: "ssc-chsl",
    label: "SSC CHSL",
    match: ["ssc-chsl", "ssc chsl"],
    hubSlug: "ssc-chsl-previous-year-question-papers",
    hubAnchor: "SSC CHSL previous year question papers PDF",
  },
  {
    key: "ssc-mts",
    label: "SSC MTS",
    match: ["ssc-mts", "ssc mts"],
    hubSlug: "ssc-mts-previous-year-papers",
    hubAnchor: "SSC MTS previous year papers PDF",
  },
  {
    key: "rrb-group-d",
    label: "RRB Group D",
    match: ["rrb-group-d", "rrb group d", "group-d"],
    hubSlug: "rrb-group-d-previous-year-papers-solutions",
    hubAnchor: "RRB Group D previous year papers with solutions",
  },
  {
    key: "rrb-ntpc",
    label: "RRB NTPC",
    match: ["rrb-ntpc", "rrb ntpc"],
    hubSlug: "rrb-ntpc-previous-year-papers",
    hubAnchor: "RRB NTPC previous year papers PDF",
  },
  {
    key: "sbi-clerk",
    label: "SBI Clerk",
    match: ["sbi-clerk", "sbi clerk"],
    hubSlug: "sbi-clerk-previous-year-papers",
    hubAnchor: "SBI Clerk previous year papers PDF",
  },
];

/** Returns the exam family an article belongs to, or null when it isn't an exam page. */
export function detectFamily(...signals: (string | null | undefined)[]): ExamFamily | null {
  const haystack = signals.filter(Boolean).join(" ").toLowerCase();
  if (!haystack) return null;
  return EXAM_FAMILIES.find((f) => f.match.some((m) => haystack.includes(m))) || null;
}

/** Intent markers that make an article part of the download cluster. */
export const PDF_INTENT = ["previous-year", "previous year", "pdf", "answer-key", "answer key", "question paper", "mock test", "solved"];

export function isPdfIntent(...signals: (string | null | undefined)[]): boolean {
  const haystack = signals.filter(Boolean).join(" ").toLowerCase();
  return PDF_INTENT.some((m) => haystack.includes(m));
}
