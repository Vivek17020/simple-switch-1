/**
 * Deterministic normalization, slugging, scoring and validation for the
 * knowledge layer. No LLM here — same input always yields the same output,
 * which is what makes extraction resumable and dedup stable.
 */

export type ConceptKind = "topic" | "concept" | "formula" | "definition";
export const CONCEPT_KINDS: ConceptKind[] = ["topic", "concept", "formula", "definition"];

export const QUESTION_TYPES = [
  "mcq",
  "numerical",
  "conceptual",
  "assertion_reasoning",
  "true_false",
  "short_answer",
] as const;
export type QuestionType = (typeof QUESTION_TYPES)[number];

/** Structural cleanup only: PDF artifacts and whitespace. Never rewords. */
export function cleanSourceText(input: string): string {
  return String(input ?? "")
    .replace(/\r\n?/g, "\n")
    .replace(/\u00ad/g, "")
    .replace(/([A-Za-z\u00c0-\u024f])-\n([a-z\u00c0-\u024f])/g, "$1$2")
    .replace(/[ \t\u00a0]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/**
 * Deterministic identity string for duplicate detection.
 * Numbers, Greek letters and math operators are preserved verbatim;
 * only casing, punctuation noise and whitespace are flattened.
 */
export function normalizeQuestionText(input: string): string {
  return cleanSourceText(input)
    .toLowerCase()
    .replace(/^\s*(?:q\s*\.?\s*)?\d{1,3}\s*[.)\]:-]\s*/i, "")
    .replace(/[“”„]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/[–—]/g, "-")
    .replace(/[*_`~]/g, "")
    .replace(/[ \t\n]+/g, " ")
    .replace(/\s*([=+\-/^<>])\s*/g, "$1")
    .replace(/[.,;:!?"']+$/g, "")
    .trim();
}

export function normalizeConceptName(input: string): string {
  return cleanSourceText(input)
    .replace(/\s+/g, " ")
    .replace(/^[-–•*\d.\s]+/, "")
    .replace(/[.:;,]+$/, "")
    .trim();
}

/**
 * Words that are pure noise in a concept title. Semantic qualifiers such as
 * "average", "instantaneous", "pure", "total", "net", "initial" and "final" are
 * deliberately NOT here: "Average Angular Velocity" and "Instantaneous Angular
 * Velocity" are different concepts and must never be merged.
 */
const CONCEPT_QUALIFIERS = new Set([
  "general", "basic", "simple", "overall", "the",
]);


const CONCEPT_STOPWORDS = new Set([
  "of", "and", "a", "an", "in", "for", "to", "on", "with", "between", "its", "at", "by", "from",
]);

/** Crude, deterministic English stemmer — enough to fold rotation/rotational, equation/equations. */
function stem(token: string): string {
  let t = token;
  for (const suffix of ["ally", "ical", "ing", "ies", "al", "es", "s"]) {
    if (t.length > suffix.length + 2 && t.endsWith(suffix)) {
      t = t.slice(0, -suffix.length);
      break;
    }
  }
  return t;
}

/**
 * Deterministic identity key for a concept name. Folds "X in terms of Y" clauses,
 * noise words, word order and simple inflections, so "Angular Velocity" and
 * "angular  velocity" share one key — while semantic qualifiers are preserved, so
 * "Average Angular Velocity" and "Instantaneous Angular Velocity" stay distinct.
 */

export function conceptKey(name: string): string {
  const base = normalizeConceptName(name)
    .toLowerCase()
    .replace(/\s+in\s+terms\s+of\s+.*$/, "")
    .replace(/\s*\([^)]*\)\s*/g, " ")
    .replace(/[^a-z0-9\u0370-\u03ff\s]+/g, " ");

  const tokens = base
    .split(/\s+/)
    .filter(Boolean)
    .filter((t) => !CONCEPT_QUALIFIERS.has(t))
    .filter((t) => !CONCEPT_STOPWORDS.has(t))
    .map(stem)
    .filter(Boolean);

  const unique = Array.from(new Set(tokens)).sort();
  return unique.length ? unique.join("-") : slugify(base);
}

/** Whitespace/markup-insensitive form of a LaTeX expression, for equality checks. */
export function normalizeLatex(input: string | null | undefined): string {
  if (!input) return "";
  return String(input)
    .replace(/\\(?:quad|qquad|,|;|!|text|mathrm|displaystyle|left|right)\b/g, "")
    .replace(/[\s{}$]+/g, "")
    .toLowerCase();
}

export function slugify(input: string, maxLength = 90): string {
  const base = cleanSourceText(input)
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  if (base.length <= maxLength) return base || "item";
  return base.slice(0, maxLength).replace(/-[^-]*$/, "") || "item";
}

/** Token set used by the lexical similarity fallback. */
export function tokenSet(normalized: string): Set<string> {
  return new Set(normalized.split(/[^a-z0-9αβγδθλμπστφωΩ.]+/i).filter((t) => t.length > 1));
}

export function jaccard(a: Set<string>, b: Set<string>): number {
  if (!a.size || !b.size) return 0;
  let shared = 0;
  for (const t of a) if (b.has(t)) shared++;
  return shared / (a.size + b.size - shared);
}

export function cosine(a: number[], b: number[]): number {
  if (!a?.length || a.length !== b?.length) return 0;
  let dot = 0, na = 0, nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  return na && nb ? dot / (Math.sqrt(na) * Math.sqrt(nb)) : 0;
}

const MATH_HINT = /[=+\-/^]|\\frac|\\alpha|\\tau|[α-ωΑ-Ω]|\d/;

/** 0.0 – 1.0. Purely mechanical: completeness + provenance + confidence. */
export function scoreQuestion(input: {
  question_text: string;
  question_type: string;
  options: Record<string, string> | null;
  correct_answer: string | null;
  solution: string | null;
  source_excerpt: string;
  page_number: number | null;
  chunk_id: string | null;
  extraction_confidence: number;
}): number {
  let score = 0;
  const text = cleanSourceText(input.question_text);

  score += text.length >= 25 ? 0.22 : text.length >= 12 ? 0.12 : 0.02;

  if (input.question_type === "mcq") {
    const keys = Object.keys(input.options ?? {});
    const complete = keys.length >= 2 && Object.values(input.options ?? {}).every((v) => cleanSourceText(v).length > 0);
    score += complete ? 0.18 : 0.0;
  } else {
    score += 0.14;
  }

  if (input.correct_answer) score += 0.18;
  if (input.solution) score += 0.10;

  const provenance = Boolean(input.source_excerpt && input.page_number && input.chunk_id);
  score += provenance ? 0.16 : 0;

  // Math integrity: if the source excerpt has math, the question should keep some.
  if (MATH_HINT.test(input.source_excerpt)) score += MATH_HINT.test(text) ? 0.06 : 0;
  else score += 0.06;

  score += Math.max(0, Math.min(1, input.extraction_confidence)) * 0.10;

  return Math.round(Math.max(0, Math.min(1, score)) * 100) / 100;
}

export function validateConcept(input: {
  name: string;
  kind: string;
  source_excerpt: string;
  page_number: number | null;
  latex: string | null;
}): { ok: boolean; reason?: string } {
  const name = normalizeConceptName(input.name);
  if (name.length < 2 || name.length > 160) return { ok: false, reason: "invalid concept name" };
  if (!CONCEPT_KINDS.includes(input.kind as ConceptKind)) return { ok: false, reason: "invalid concept kind" };
  if (!cleanSourceText(input.source_excerpt)) return { ok: false, reason: "missing source excerpt" };
  if (!input.page_number || input.page_number < 1) return { ok: false, reason: "missing source page" };
  if (input.kind === "formula" && !(input.latex && MATH_HINT.test(input.latex))) {
    return { ok: false, reason: "formula without mathematical content" };
  }
  return { ok: true };
}

/** SEO metadata only — never a live route in this phase. */
export function questionSeo(questionText: string, chapterName: string | null) {
  const trimmed = cleanSourceText(questionText).replace(/\s+/g, " ");
  const short = trimmed.length > 70 ? `${trimmed.slice(0, 70).replace(/\s\S*$/, "")}…` : trimmed;
  const context = chapterName ? ` — ${chapterName}` : "";
  return {
    slug: slugify(`${trimmed}${chapterName ? ` ${chapterName}` : ""}`),
    seo_title: `${short}${context}`.slice(0, 120),
    seo_description: `Solve this question with the source-backed concept, answer and explanation${
      chapterName ? ` from ${chapterName}` : ""
    }.`.slice(0, 300),
  };
}
