/**
 * Deterministic gate that every generated item must pass BEFORE any database write.
 * No LLM involved: the same payload always produces the same verdict.
 */

import { cleanSourceText } from "./knowledge-normalization.ts";

export const GENERATED_QUESTION_TYPES = [
  "mcq_single",
  "mcq_multiple",
  "true_false",
  "numerical",
  "assertion_reason",
  "conceptual",
] as const;
export type GeneratedQuestionType = (typeof GENERATED_QUESTION_TYPES)[number];

export const DIFFICULTIES = ["easy", "medium", "hard"] as const;

export interface CandidateQuestion {
  question_text: string;
  question_type: string;
  options: Record<string, string> | null;
  correct_answer: string | null;
  explanation: string | null;
  calculation_check: string | null;
  difficulty: string | null;
  concept_name: string | null;
  source_chunk_ids: string[];
  source_excerpt: string | null;
  assertion?: string | null;
  reason?: string | null;
  confidence?: number | null;
}

export interface Verdict {
  ok: boolean;
  reason?: string;
}

const MIN_TEXT = 15;

export function validateGeneratedQuestion(
  q: CandidateQuestion,
  ctx: { chunkIds: Set<string>; conceptNames: Set<string> },
): Verdict {
  const text = cleanSourceText(q.question_text);
  if (!text) return { ok: false, reason: "empty question text" };
  if (text.length < MIN_TEXT) return { ok: false, reason: "question text too short" };
  if (!GENERATED_QUESTION_TYPES.includes(q.question_type as GeneratedQuestionType)) {
    return { ok: false, reason: `unsupported question type: ${q.question_type}` };
  }

  // Assertion/Reason questions are graded like an MCQ over the standard A–D relations,
  // so they share the option/answer contract and add their own structural requirements.
  if (q.question_type === "assertion_reason") {
    if (!q.assertion || cleanSourceText(q.assertion).length < 10) return { ok: false, reason: "missing assertion" };
    if (!q.reason || cleanSourceText(q.reason).length < 10) return { ok: false, reason: "missing reason" };
  }

  const isMcq = q.question_type === "mcq_single" || q.question_type === "mcq_multiple" ||
    q.question_type === "assertion_reason";
  if (isMcq) {
    const entries = Object.entries(q.options ?? {});
    if (entries.length < 2) return { ok: false, reason: "MCQ has fewer than 2 options" };
    if (entries.length > 5) return { ok: false, reason: "MCQ has more than 5 options" };
    const labels = entries.map(([k]) => k.trim().toUpperCase());
    if (new Set(labels).size !== labels.length) return { ok: false, reason: "duplicate option labels" };
    if (labels.some((l) => !/^[A-E]$/.test(l))) return { ok: false, reason: "option labels must be A–E" };
    if (entries.some(([, v]) => !cleanSourceText(v))) return { ok: false, reason: "empty option value" };

    const answers = (q.correct_answer ?? "")
      .split(/[,\s]+/)
      .map((a) => a.trim().toUpperCase())
      .filter(Boolean);
    if (!answers.length) return { ok: false, reason: "missing correct answer" };
    if ((q.question_type === "mcq_single" || q.question_type === "assertion_reason") && answers.length !== 1) {
      return { ok: false, reason: "single-answer MCQ has multiple answers" };
    }
    if (answers.some((a) => !labels.includes(a))) {
      return { ok: false, reason: "correct answer does not match an option label" };
    }
  } else {
    if (!q.correct_answer || !cleanSourceText(q.correct_answer)) return { ok: false, reason: "missing correct answer" };
    if (q.question_type === "true_false") {
      const a = cleanSourceText(q.correct_answer).toLowerCase();
      if (!["true", "false"].includes(a)) return { ok: false, reason: "true/false answer must be true or false" };
    }
    // Numerical answers must be calculable from the source, not asserted.
    if (q.question_type === "numerical" && !q.calculation_check) {
      return { ok: false, reason: "numerical question has no calculation check" };
    }
  }

  // Model-reported confidence is mandatory and must be a real probability.
  if (q.confidence === null || q.confidence === undefined) return { ok: false, reason: "missing confidence" };
  if (!Number.isFinite(q.confidence) || q.confidence < 0 || q.confidence > 1) {
    return { ok: false, reason: "confidence out of range" };
  }

  if (!q.explanation || cleanSourceText(q.explanation).length < 10) {
    return { ok: false, reason: "missing explanation" };
  }

  const chunkIds = q.source_chunk_ids.filter((id) => ctx.chunkIds.has(id));
  if (!chunkIds.length) return { ok: false, reason: "missing or unknown source chunk provenance" };
  if (!q.source_excerpt || cleanSourceText(q.source_excerpt).length < 15) {
    return { ok: false, reason: "missing source excerpt" };
  }

  if (q.concept_name && ctx.conceptNames.size && !ctx.conceptNames.has(q.concept_name.trim().toLowerCase())) {
    return { ok: false, reason: `referenced concept not in approved set: ${q.concept_name}` };
  }

  if (q.difficulty && !DIFFICULTIES.includes(q.difficulty as (typeof DIFFICULTIES)[number])) {
    return { ok: false, reason: "invalid difficulty" };
  }

  return { ok: true };
}

/** 0.0 – 1.0. Mechanical: completeness + provenance breadth + reasoning support. */
export function scoreGeneratedQuestion(q: CandidateQuestion, validChunkCount: number): number {
  let score = 0.2;
  const text = cleanSourceText(q.question_text);
  score += text.length >= 40 ? 0.2 : 0.12;
  if (q.options && Object.keys(q.options).length >= 4) score += 0.12;
  else if (q.question_type !== "mcq_single" && q.question_type !== "mcq_multiple") score += 0.1;
  if (q.correct_answer) score += 0.15;
  if (q.explanation && cleanSourceText(q.explanation).length >= 60) score += 0.15;
  if (validChunkCount >= 1) score += 0.1;
  if (q.calculation_check) score += 0.05;
  return Math.round(Math.max(0, Math.min(1, score)) * 100) / 100;
}

export interface CandidateArticle {
  title: string;
  excerpt: string | null;
  content_markdown: string;
  seo_title: string | null;
  seo_description: string | null;
  source_chunk_ids: string[];
  confidence?: number | null;
}

export function validateGeneratedArticle(a: CandidateArticle, chunkIds: Set<string>): Verdict {
  if (!cleanSourceText(a.title)) return { ok: false, reason: "missing title" };
  const body = String(a.content_markdown ?? "");
  if (cleanSourceText(body).length < 400) return { ok: false, reason: "article body too short to be useful" };
  if (!/^#{1,2}\s/m.test(body)) return { ok: false, reason: "article has no markdown headings" };
  const valid = a.source_chunk_ids.filter((id) => chunkIds.has(id));
  if (!valid.length) return { ok: false, reason: "missing or unknown source chunk provenance" };
  // Obvious generation artifacts / placeholders never reach the review queue.
  if (/(lorem ipsum|\[insert|TODO:|as an AI language model|\bTBD\b)/i.test(body)) {
    return { ok: false, reason: "article contains placeholder or generation artifact text" };
  }
  if (/^##\s.+\n+(?=##\s|$)/m.test(body)) return { ok: false, reason: "article has an empty section" };
  return { ok: true };
}

export function scoreGeneratedArticle(a: CandidateArticle, validChunkCount: number): number {
  let score = 0.3;
  const len = cleanSourceText(a.content_markdown).length;
  score += len >= 2500 ? 0.25 : len >= 1200 ? 0.18 : 0.1;
  const sections = (a.content_markdown.match(/^##\s/gm) ?? []).length;
  score += sections >= 4 ? 0.2 : sections >= 2 ? 0.12 : 0.05;
  if (a.excerpt) score += 0.05;
  if (a.seo_title && a.seo_description) score += 0.05;
  score += Math.min(validChunkCount, 5) * 0.03;
  return Math.round(Math.max(0, Math.min(1, score)) * 100) / 100;
}
