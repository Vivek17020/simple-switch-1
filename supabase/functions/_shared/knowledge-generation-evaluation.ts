/**
 * Deterministic QA evaluation for generated candidates (Prompt 09).
 *
 * No LLM is involved: the same payload always produces the same verdict.
 * This layer wraps the existing structural validators and adds:
 *   - answer integrity per question type
 *   - provenance integrity
 *   - mathematical-notation integrity against the cited source
 *   - fabrication / generation-artifact detection
 *   - 0-100 quality + grounding scores and a QA tier
 *
 * Tiers are QA SIGNALS ONLY. Nothing here approves, publishes or indexes.
 */

import { cleanSourceText } from "./knowledge-normalization.ts";
import {
  type CandidateArticle,
  type CandidateQuestion,
  scoreGeneratedArticle,
  scoreGeneratedQuestion,
  validateGeneratedArticle,
  validateGeneratedQuestion,
} from "./generation-validation.ts";
import { computeGroundingScore } from "./knowledge-generation.ts";

export type QaTier = "high" | "review" | "low";

export interface EvaluationResult {
  valid: boolean;
  quality_score: number; // 0-100
  grounding_score: number; // 0-100
  confidence: number | null; // 0-1
  tier: QaTier;
  issues: string[]; // objective failures -> candidate rejected
  warnings: string[]; // review signals -> candidate kept as needs_review
}

export const HIGH_QUALITY = { quality: 85, grounding: 85, confidence: 0.85 };
export const REVIEW_FLOOR = { quality: 70, grounding: 75, confidence: 0.7 };

export function resolveTier(quality: number, grounding: number, confidence: number | null): QaTier {
  if (
    quality >= HIGH_QUALITY.quality && grounding >= HIGH_QUALITY.grounding &&
    (confidence ?? 0) >= HIGH_QUALITY.confidence
  ) return "high";
  if (
    quality >= REVIEW_FLOOR.quality && grounding >= REVIEW_FLOOR.grounding &&
    (confidence ?? 0) >= REVIEW_FLOOR.confidence
  ) return "review";
  return "low";
}

/* ------------------------------------------------------------------ */
/* Mathematical integrity                                              */
/* ------------------------------------------------------------------ */

const GREEK = /[α-ωΑ-Ω]/;
const SUPERSCRIPT = /[⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻]/;
const SUBSCRIPT = /[₀₁₂₃₄₅₆₇₈₉]/;
const MATH_SYMBOL = /[∑∫√±×÷·≈≤≥≠∞°∆∇π]/;
const LATEX = /\\(frac|sqrt|alpha|beta|gamma|omega|tau|theta|pi|mu|lambda|cdot|times|sum|int)\b|\$[^$]{1,80}\$/;

/** ASCII stand-ins that indicate a lost notation when the source had the real thing. */
const ASCII_GREEK: Array<[RegExp, RegExp]> = [
  [/\bomega\b|\bw\s*=/i, /ω/],
  [/\balpha\b/i, /α/],
  [/\btau\b/i, /τ/],
  [/\btheta\b/i, /θ/],
  [/\bpi\b|\b3\.14\b/i, /π/],
  [/\bmu\b/i, /μ/],
  [/\blambda\b/i, /λ/],
];

export interface MathIntegrityResult {
  issues: string[];
  warnings: string[];
  preserved: boolean;
}

/**
 * Compares generated text against the cited source text. A form is only flagged
 * when the SOURCE demonstrably contains the notation and the output does not.
 */
export function evaluateMathIntegrity(generated: string, sourceTexts: string[]): MathIntegrityResult {
  const warnings: string[] = [];
  const source = sourceTexts.join("\n");
  if (!source.trim()) return { issues: [], warnings: [], preserved: true };

  const checks: Array<[string, RegExp]> = [
    ["greek_letters", GREEK],
    ["superscripts", SUPERSCRIPT],
    ["subscripts", SUBSCRIPT],
    ["math_symbols", MATH_SYMBOL],
    ["latex", LATEX],
  ];

  for (const [label, re] of checks) {
    if (re.test(source) && !re.test(generated)) warnings.push(`math_notation_lost:${label}`);
  }

  // Chemical formulas: H₂SO₄ in the source must not silently become H2SO4.
  if (SUBSCRIPT.test(source) && /\b[A-Z][a-z]?\d[A-Za-z0-9]*\b/.test(generated) && !SUBSCRIPT.test(generated)) {
    warnings.push("math_notation_lost:chemical_subscripts");
  }

  for (const [ascii, unicode] of ASCII_GREEK) {
    if (unicode.test(source) && !unicode.test(generated) && ascii.test(generated)) {
      warnings.push("math_notation_ascii_substitution");
      break;
    }
  }

  return { issues: [], warnings, preserved: warnings.length === 0 };
}

/* ------------------------------------------------------------------ */
/* Fabrication / artifact detection                                    */
/* ------------------------------------------------------------------ */

const ARTIFACTS: Array<[string, RegExp]> = [
  ["placeholder_text", /lorem ipsum|\[insert\b|\bTODO\b|\bTBD\b|\[citation needed\]|\[source\]|\bXXX\b/i],
  ["model_meta_leak", /as an AI language model|I (?:cannot|can't) (?:browse|access)|system prompt/i],
  ["unsupported_citation", /according to (?:recent |several |multiple )?stud(?:y|ies)|research (?:shows|suggests)|experts (?:say|believe)/i],
  ["fabricated_url", /https?:\/\/(?!(?:www\.)?(?:localhost))\S+/i],
];

export function detectFabrication(text: string): string[] {
  const found: string[] = [];
  for (const [label, re] of ARTIFACTS) if (re.test(text)) found.push(label);
  return found;
}

/* ------------------------------------------------------------------ */
/* Question evaluation                                                 */
/* ------------------------------------------------------------------ */

export interface QuestionEvalContext {
  chunkIds: Set<string>;
  conceptNames: Set<string>;
  chunkTexts: string[]; // texts of the VALID cited chunks
  validChunkIds: string[];
}

export function evaluateGeneratedQuestion(
  q: CandidateQuestion,
  ctx: QuestionEvalContext,
): EvaluationResult {
  const issues: string[] = [];
  const warnings: string[] = [];

  // 1. Structural contract (existing deterministic validator).
  const structural = validateGeneratedQuestion(q, { chunkIds: ctx.chunkIds, conceptNames: ctx.conceptNames });
  if (!structural.ok) issues.push(structural.reason ?? "structural_validation_failed");

  // 2. Answer integrity beyond the structural contract.
  issues.push(...answerIntegrityIssues(q));

  // 3. Provenance integrity.
  if (!ctx.validChunkIds.length) issues.push("missing_source_provenance");
  if (!q.source_excerpt || cleanSourceText(q.source_excerpt).length < 15) issues.push("missing_source_excerpt");

  const generatedText = `${q.question_text}\n${q.explanation ?? ""}\n${q.calculation_check ?? ""}`;

  // 4. Grounding + math + fabrication.
  const grounding01 = computeGroundingScore({
    excerpt: q.source_excerpt,
    citedChunkIds: q.source_chunk_ids,
    validChunkIds: ctx.validChunkIds,
    chunkTexts: ctx.chunkTexts,
    generatedText,
  });
  const math = evaluateMathIntegrity(generatedText, ctx.chunkTexts);
  warnings.push(...math.warnings);
  warnings.push(...detectFabrication(generatedText).map((f) => `fabrication:${f}`));

  // 5. Numeric values in the question that appear nowhere in the source.
  warnings.push(...unsupportedNumberWarnings(q.question_text, ctx.chunkTexts));

  const quality = Math.round(scoreGeneratedQuestion(q, ctx.validChunkIds.length) * 100);
  const grounding = Math.round(grounding01 * 100);
  const confidence = typeof q.confidence === "number" && Number.isFinite(q.confidence)
    ? Math.max(0, Math.min(1, q.confidence))
    : null;

  return {
    valid: issues.length === 0,
    quality_score: quality,
    grounding_score: grounding,
    confidence,
    tier: issues.length ? "low" : resolveTier(quality, grounding, confidence),
    issues,
    warnings,
  };
}

function answerIntegrityIssues(q: CandidateQuestion): string[] {
  const issues: string[] = [];
  const answer = (q.correct_answer ?? "").trim();

  switch (q.question_type) {
    case "mcq_single":
    case "mcq_multiple":
    case "assertion_reason": {
      const entries = Object.entries(q.options ?? {});
      if (!entries.length) {
        issues.push("malformed_options");
        break;
      }
      const values = entries.map(([, v]) => cleanSourceText(String(v)).toLowerCase());
      if (values.some((v) => !v)) issues.push("empty_option_value");
      if (new Set(values).size !== values.length) issues.push("duplicate_option_values");
      const labels = entries.map(([k]) => k.trim().toUpperCase());
      const answers = answer.split(/[,\s]+/).map((a) => a.trim().toUpperCase()).filter(Boolean);
      if (!answers.length) issues.push("invalid_correct_answer");
      else if (answers.some((a) => !labels.includes(a))) issues.push("invalid_correct_answer");
      if (q.question_type === "mcq_multiple" && answers.length < 1) issues.push("invalid_correct_answer");
      if (q.question_type === "assertion_reason" && (!q.assertion || !q.reason)) {
        issues.push("missing_assertion_reason_structure");
      }
      break;
    }
    case "true_false":
      if (!["true", "false"].includes(answer.toLowerCase())) issues.push("invalid_correct_answer");
      break;
    case "numerical":
      if (!answer) issues.push("invalid_correct_answer");
      if (!q.calculation_check) issues.push("missing_calculation_check");
      if (!q.explanation) issues.push("missing_solution");
      break;
    case "conceptual":
      if (!answer && !q.explanation) issues.push("missing_solution");
      break;
    default:
      issues.push(`unsupported_question_type:${q.question_type}`);
  }

  return issues;
}

/** Flags numbers introduced by the model that do not occur in the cited source. */
function unsupportedNumberWarnings(text: string, chunkTexts: string[]): string[] {
  const source = chunkTexts.join(" ");
  if (!source) return [];
  const numbers = [...new Set((text.match(/\b\d+(?:\.\d+)?\b/g) ?? []))]
    // Small integers are ordinary prose ("two forces"), not claimed constants.
    .filter((n) => Number(n) > 10 || n.includes("."));
  const missing = numbers.filter((n) => !source.includes(n));
  return missing.length ? [`unsupported_numeric_values:${missing.slice(0, 5).join(",")}`] : [];
}

/* ------------------------------------------------------------------ */
/* Article evaluation                                                  */
/* ------------------------------------------------------------------ */

export interface ArticleEvalContext {
  chunkIds: Set<string>;
  chunkTexts: string[];
  validChunkIds: string[];
  documentIds: string[];
}

export function evaluateGeneratedArticle(a: CandidateArticle, ctx: ArticleEvalContext): EvaluationResult {
  const issues: string[] = [];
  const warnings: string[] = [];

  const structural = validateGeneratedArticle(a, ctx.chunkIds);
  if (!structural.ok) issues.push(structural.reason ?? "structural_validation_failed");

  if (!cleanSourceText(a.title)) issues.push("missing_title");
  if (!ctx.validChunkIds.length) issues.push("missing_source_provenance");
  if (!ctx.documentIds.length) issues.push("missing_source_documents");

  const body = a.content_markdown ?? "";
  const fabrication = detectFabrication(body);
  // Placeholder / model-meta text is objectively invalid in an article body.
  for (const f of fabrication) {
    if (f === "placeholder_text" || f === "model_meta_leak") issues.push(`fabrication:${f}`);
    else warnings.push(`fabrication:${f}`);
  }

  const math = evaluateMathIntegrity(body, ctx.chunkTexts);
  warnings.push(...math.warnings);

  if (!a.seo_title || !a.seo_description) warnings.push("incomplete_seo_fields");
  if (a.seo_title && a.seo_title.length > 70) warnings.push("seo_title_too_long");
  if (a.seo_description && a.seo_description.length > 180) warnings.push("seo_description_too_long");

  const grounding01 = computeGroundingScore({
    excerpt: a.excerpt,
    citedChunkIds: a.source_chunk_ids,
    validChunkIds: ctx.validChunkIds,
    chunkTexts: ctx.chunkTexts,
    generatedText: body,
  });

  // Source-coverage discipline: a long article on a thin source is padding.
  const sourceChars = ctx.chunkTexts.join(" ").length;
  if (sourceChars > 0 && body.length > sourceChars * 3) warnings.push("content_exceeds_source_coverage");

  const quality = Math.round(scoreGeneratedArticle(a, ctx.validChunkIds.length) * 100);
  const grounding = Math.round(grounding01 * 100);
  const confidence = typeof a.confidence === "number" && Number.isFinite(a.confidence)
    ? Math.max(0, Math.min(1, a.confidence))
    : null;

  return {
    valid: issues.length === 0,
    quality_score: quality,
    grounding_score: grounding,
    confidence,
    tier: issues.length ? "low" : resolveTier(quality, grounding, confidence),
    issues,
    warnings,
  };
}

/* ------------------------------------------------------------------ */
/* Article duplicate detection                                         */
/* ------------------------------------------------------------------ */

export type ArticleDuplicateDecision = "exact_duplicate" | "possible_duplicate" | "distinct";

export function classifyArticleDuplicate(
  candidate: { title: string; slug: string; content_markdown: string; concept_id: string | null },
  existing: Array<{ id: string; title: string; slug: string; content_markdown: string; concept_id: string | null }>,
): { decision: ArticleDuplicateDecision; matchId: string | null; similarity: number } {
  const norm = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();
  const candTokens = new Set(norm(candidate.content_markdown).split(" ").filter((t) => t.length > 3));

  let best = { id: "", score: 0 };
  for (const row of existing) {
    if (norm(row.title) === norm(candidate.title) || row.slug === candidate.slug) {
      return { decision: "exact_duplicate", matchId: row.id, similarity: 1 };
    }
    if (candidate.concept_id && row.concept_id && candidate.concept_id === row.concept_id) {
      const other = new Set(norm(row.content_markdown).split(" ").filter((t) => t.length > 3));
      let inter = 0;
      for (const t of candTokens) if (other.has(t)) inter++;
      const union = candTokens.size + other.size - inter;
      const score = union ? inter / union : 0;
      if (score > best.score) best = { id: row.id, score };
    }
  }

  // Same concept alone is never a duplicate — only near-identical prose is.
  if (best.score >= 0.85) return { decision: "possible_duplicate", matchId: best.id, similarity: best.score };
  return { decision: "distinct", matchId: null, similarity: best.score };
}

/* ------------------------------------------------------------------ */
/* Run accounting                                                      */
/* ------------------------------------------------------------------ */

export function reconcileCounters(input: {
  generated: number;
  accepted: number;
  rejected: number;
  duplicates: number;
}): { ok: boolean; note: string | null } {
  const sum = input.accepted + input.rejected + input.duplicates;
  if (sum === input.generated) return { ok: true, note: null };
  return {
    ok: false,
    note: `counter_mismatch generated=${input.generated} accepted+rejected+duplicates=${sum}`,
  };
}
