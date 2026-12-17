/**
 * Deterministic QA checks for AI-derived knowledge content.
 *
 * These checks are structural only — they say nothing about factual truth.
 * They produce warnings/errors for the reviewer and a 0-100 structural
 * confidence score. They never approve or publish anything by themselves.
 */

export type QaSeverity = "pass" | "warn" | "error";

export interface QaCheck {
  key: string;
  label: string;
  severity: QaSeverity;
  detail?: string;
  /** Required checks block publication readiness when failing at error level. */
  required: boolean;
  weight: number;
}

export interface QaResult {
  checks: QaCheck[];
  score: number;
  errors: QaCheck[];
  warnings: QaCheck[];
  /** True when nothing structurally blocks a publication-ready transition. */
  passesRequired: boolean;
  insufficientSource: boolean;
}

const VALID_STATUS = ["needs_review", "generated", "approved", "rejected", "duplicate"];
const VALID_VERIFICATION = ["unverified", "verified", "failed"];

function check(
  key: string,
  label: string,
  ok: boolean,
  opts: { required?: boolean; weight?: number; warnOnly?: boolean; detail?: string } = {},
): QaCheck {
  return {
    key,
    label,
    severity: ok ? "pass" : opts.warnOnly ? "warn" : "error",
    detail: ok ? undefined : opts.detail,
    required: opts.required ?? false,
    weight: opts.weight ?? 10,
  };
}

function summarise(checks: QaCheck[], insufficientSource: boolean): QaResult {
  const total = checks.reduce((sum, c) => sum + c.weight, 0) || 1;
  const earned = checks.reduce(
    (sum, c) => sum + (c.severity === "pass" ? c.weight : c.severity === "warn" ? c.weight * 0.5 : 0),
    0,
  );
  const errors = checks.filter((c) => c.severity === "error");
  const warnings = checks.filter((c) => c.severity === "warn");
  return {
    checks,
    score: Math.round((earned / total) * 100),
    errors,
    warnings,
    passesRequired: !checks.some((c) => c.required && c.severity === "error") && !insufficientSource,
    insufficientSource,
  };
}

export interface QaQuestionInput {
  question_text?: string | null;
  question_type?: string | null;
  options_json?: Record<string, string> | null;
  correct_answer?: string | null;
  solution_markdown?: string | null;
  concept_id?: string | null;
  chapter_id?: string | null;
  subject?: string | null;
  status?: string | null;
  verification_status?: string | null;
  duplicate_warning?: boolean | string | null;
  duplicate_of_id?: string | null;
  duplicate_of_source_id?: string | null;
  generation_run_id?: string | null;
  sources?: Array<{ document_id?: string | null; source_excerpt?: string | null; page_number?: number | null }>;
}

export function runQuestionQa(q: QaQuestionInput): QaResult {
  const sources = q.sources ?? [];
  const withExcerpt = sources.filter((s) => (s.source_excerpt ?? "").trim().length > 20);
  const options = q.options_json ?? null;
  const optionKeys = options ? Object.keys(options) : [];
  const needsOptions = (q.question_type ?? "").startsWith("mcq") || q.question_type === "true_false";

  const answerValid = (() => {
    const ans = (q.correct_answer ?? "").trim();
    if (!ans) return false;
    if (!needsOptions || !optionKeys.length) return true;
    return ans
      .split(/[,\s]+/)
      .filter(Boolean)
      .every((part) => optionKeys.includes(part));
  })();

  const insufficientSource = withExcerpt.length === 0;

  const checks: QaCheck[] = [
    check("text", "Question text present", (q.question_text ?? "").trim().length > 10, { required: true, weight: 15 }),
    check("options", "Options valid", !needsOptions || optionKeys.length >= 2, {
      required: true,
      weight: 10,
      detail: "MCQ / true-false questions need at least two options.",
    }),
    check("answer", "Correct answer valid", answerValid, {
      required: true,
      weight: 15,
      detail: "Answer is missing or does not match an available option key.",
    }),
    check("solution", "Explanation present", (q.solution_markdown ?? "").trim().length > 10, { weight: 10 }),
    check("concept", "Concept mapping present", Boolean(q.concept_id || q.chapter_id || q.subject), {
      required: true,
      weight: 10,
    }),
    check("provenance", "Provenance rows present", sources.length > 0, { required: true, weight: 15 }),
    check("excerpt", "Source excerpt present", withExcerpt.length > 0, {
      required: true,
      weight: 10,
      detail: "Insufficient source support — no usable source excerpt is stored.",
    }),
    check("run", "Generation run linked", Boolean(q.generation_run_id), { weight: 5 }),
    check(
      "duplicate",
      "No unresolved duplicate warning",
      !(q.duplicate_warning === true || q.duplicate_warning === "true") || Boolean(q.duplicate_of_id || q.duplicate_of_source_id),
      { required: true, weight: 5, detail: "Duplicate warning is unresolved." },
    ),
    check("status", "Status values valid", VALID_STATUS.includes(q.status ?? ""), { required: true, weight: 3 }),
    check("verification", "Verification status valid", VALID_VERIFICATION.includes(q.verification_status ?? ""), {
      required: true,
      weight: 2,
    }),
  ];

  return summarise(checks, insufficientSource);
}

export interface QaArticleInput {
  title?: string | null;
  slug?: string | null;
  excerpt?: string | null;
  content_markdown?: string | null;
  original_generated_content?: string | null;
  seo_title?: string | null;
  seo_description?: string | null;
  concept_id?: string | null;
  chapter_id?: string | null;
  subject?: string | null;
  status?: string | null;
  verification_status?: string | null;
  generation_run_id?: string | null;
  sources?: Array<{ document_id?: string | null; source_excerpt?: string | null; page_number?: number | null }>;
}

export function runArticleQa(a: QaArticleInput): QaResult {
  const sources = a.sources ?? [];
  const withExcerpt = sources.filter((s) => (s.source_excerpt ?? "").trim().length > 20);
  const content = (a.content_markdown ?? "").trim();
  const insufficientSource = withExcerpt.length === 0;

  const checks: QaCheck[] = [
    check("title", "Title present", (a.title ?? "").trim().length > 5, { required: true, weight: 10 }),
    check("slug", "Slug present", (a.slug ?? "").trim().length > 2, { required: true, weight: 5 }),
    check("excerpt", "Excerpt present", (a.excerpt ?? "").trim().length > 20, { weight: 10 }),
    check("content", "Content complete", content.length > 500, {
      required: true,
      weight: 15,
      detail: "Article body is too short to review as complete.",
    }),
    check("structure", "Has section headings", /(^|\n)#{2,3}\s/.test(content), { weight: 5, warnOnly: true }),
    check("concept", "Concept mapping present", Boolean(a.concept_id || a.chapter_id || a.subject), {
      required: true,
      weight: 10,
    }),
    check("provenance", "Provenance rows present", sources.length > 0, { required: true, weight: 15 }),
    check("coverage", "Source excerpts present", withExcerpt.length > 0, {
      required: true,
      weight: 10,
      detail: "Insufficient source support — no usable source excerpt is stored.",
    }),
    check("original", "Original AI output retained", Boolean((a.original_generated_content ?? "").trim()), {
      weight: 5,
    }),
    check("run", "Generation run linked", Boolean(a.generation_run_id), { required: true, weight: 5 }),
    check("seo", "SEO metadata present", Boolean(a.seo_title && a.seo_description), { weight: 5, warnOnly: true }),
    check("status", "Status values valid", VALID_STATUS.includes(a.status ?? ""), { required: true, weight: 3 }),
    check("verification", "Verification status valid", VALID_VERIFICATION.includes(a.verification_status ?? ""), {
      required: true,
      weight: 2,
    }),
  ];

  return summarise(checks, insufficientSource);
}

export const QUESTION_CHECKLIST = [
  "Question is factually supported",
  "Correct answer is correct",
  "Explanation is supported",
  "Options are valid",
  "No ambiguity",
  "Difficulty is appropriate",
  "No unsupported assumption",
  "Source provenance is correct",
  "No duplicate",
  "Mathematical notation is correct",
];

export const ARTICLE_CHECKLIST = [
  "All factual claims supported",
  "Concepts accurately represented",
  "Formulas preserved",
  "Mathematical notation preserved",
  "No external claims",
  "No fake citations",
  "No fabricated references",
  "No unsupported statistics",
  "No invented examples",
  "No fabricated common mistakes",
  "Structure is educational",
  "Source provenance is complete",
  "No duplicate article",
];

/** Reasons a publication-ready transition is blocked, for UI display. */
export function readinessBlockers(
  qa: QaResult,
  item: { status?: string | null; verification_status?: string | null },
): string[] {
  const blockers: string[] = [];
  if (item.status !== "approved") blockers.push("Item is not approved");
  if (item.verification_status !== "verified") blockers.push("Item is not verified");
  if (qa.insufficientSource) blockers.push("Insufficient source support");
  qa.errors.filter((e) => e.required).forEach((e) => blockers.push(e.detail ?? `Failed check: ${e.label}`));
  return Array.from(new Set(blockers));
}
