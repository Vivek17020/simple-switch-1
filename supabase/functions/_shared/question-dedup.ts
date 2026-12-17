/**
 * Conservative question-identity resolution.
 *
 * Stage 1 exact normalized match -> same canonical question.
 * Stage 2 candidate retrieval scoped to exam / chapter / subject / question type.
 * Stage 3 lexical then semantic comparison of those candidates only.
 * Stage 4 three outcomes: same | possible | new.
 *
 * Two questions that merely test the same concept are NOT duplicates: the
 * comparison is on question identity, and the thresholds are deliberately high.
 *
 * The same resolver serves source-extracted questions (knowledge_questions) and
 * AI-derived questions (knowledge_generated_questions): pass the table set to
 * compare against. Rows are never modified here — the caller decides.
 */

import { cosine, jaccard, normalizeQuestionText, tokenSet } from "./knowledge-normalization.ts";
import { embedTexts } from "./knowledge-extraction.ts";

export type DedupDecision = "same" | "possible" | "new";

export interface DedupResult {
  decision: DedupDecision;
  matchId: string | null;
  matchTable: string | null;
  similarity: number;
}

const LEXICAL_SAME = 0.92;
const LEXICAL_SHORTLIST = 0.5;
const SEMANTIC_SAME = 0.965;
const SEMANTIC_POSSIBLE = 0.9;
const MAX_CANDIDATES = 150;

interface Candidate {
  id: string;
  table: string;
  question_text: string;
  normalized_text: string;
}

// deno-lint-ignore no-explicit-any
type Db = any;

export async function resolveQuestionIdentity(
  db: Db,
  apiKey: string | null,
  scope: {
    exam_category_id: string | null;
    chapter_id: string | null;
    subject: string | null;
    question_type: string;
    language: string;
  },
  normalizedText: string,
  questionText: string,
  options: { tables?: string[]; includePyq?: boolean } = {},
): Promise<DedupResult> {
  const tables = options.tables ?? ["knowledge_questions"];

  // --- Stage 1: exact normalized identity ---
  for (const table of tables) {
    let exactQuery = db
      .from(table)
      .select("id")
      .eq("normalized_text", normalizedText)
      .eq("language", scope.language)
      .limit(1);
    exactQuery = scope.exam_category_id
      ? exactQuery.eq("exam_category_id", scope.exam_category_id)
      : exactQuery.is("exam_category_id", null);

    const { data: exact } = await exactQuery;
    if (exact?.length) return { decision: "same", matchId: exact[0].id, matchTable: table, similarity: 1 };
  }

  // --- Stage 2: bounded candidate retrieval ---
  const list: Candidate[] = [];
  for (const table of tables) {
    let candidateQuery = db
      .from(table)
      .select("id, question_text, normalized_text")
      .eq("language", scope.language)
      .eq("question_type", scope.question_type)
      .neq("status", "rejected")
      .limit(MAX_CANDIDATES);
    candidateQuery = scope.exam_category_id
      ? candidateQuery.eq("exam_category_id", scope.exam_category_id)
      : candidateQuery.is("exam_category_id", null);
    if (scope.chapter_id) candidateQuery = candidateQuery.eq("chapter_id", scope.chapter_id);
    if (scope.subject) candidateQuery = candidateQuery.eq("subject", scope.subject);

    const { data: candidates } = await candidateQuery;
    for (const c of candidates ?? []) list.push({ ...c, table });
  }

  // --- Authentic PYQ rows: compared against, NEVER written to or modified. ---
  if (options.includePyq) {
    let pyqQuery = db
      .from("pyq_questions")
      .select("id, question_latex, chapter_id, language")
      .limit(MAX_CANDIDATES);
    if (scope.chapter_id) pyqQuery = pyqQuery.eq("chapter_id", scope.chapter_id);
    const { data: pyqRows } = await pyqQuery;
    for (const row of pyqRows ?? []) {
      const text = row.question_latex ?? "";
      if (!text) continue;
      const normalized = normalizeQuestionText(text);
      if (normalized === normalizedText) {
        return { decision: "same", matchId: row.id, matchTable: "pyq_questions", similarity: 1 };
      }
      list.push({ id: row.id, table: "pyq_questions", question_text: text, normalized_text: normalized });
    }
  }

  if (!list.length) return { decision: "new", matchId: null, matchTable: null, similarity: 0 };

  // --- Stage 3a: lexical ---
  const target = tokenSet(normalizedText);
  const scored = list
    .map((c) => ({ c, score: jaccard(target, tokenSet(c.normalized_text ?? "")) }))
    .sort((a, b) => b.score - a.score);

  const best = scored[0];
  if (best.score >= LEXICAL_SAME) {
    return { decision: "same", matchId: best.c.id, matchTable: best.c.table, similarity: best.score };
  }

  const shortlist = scored.filter((s) => s.score >= LEXICAL_SHORTLIST).slice(0, 8);
  if (!shortlist.length || !apiKey) {
    return { decision: "new", matchId: null, matchTable: null, similarity: best.score };
  }

  // --- Stage 3b: semantic, only over the shortlist ---
  const vectors = await embedTexts(apiKey, [questionText, ...shortlist.map((s) => s.c.question_text)]);
  if (!vectors || vectors.length !== shortlist.length + 1) {
    // Embedding unavailable: stay conservative rather than guessing.
    const possible = best.score >= 0.75;
    return {
      decision: possible ? "possible" : "new",
      matchId: possible ? best.c.id : null,
      matchTable: possible ? best.c.table : null,
      similarity: best.score,
    };
  }

  let top = { id: "", table: "", score: 0 };
  for (let i = 0; i < shortlist.length; i++) {
    const score = cosine(vectors[0], vectors[i + 1]);
    if (score > top.score) top = { id: shortlist[i].c.id, table: shortlist[i].c.table, score };
  }

  // --- Stage 4 ---
  if (top.score >= SEMANTIC_SAME) {
    return { decision: "same", matchId: top.id, matchTable: top.table, similarity: top.score };
  }
  if (top.score >= SEMANTIC_POSSIBLE) {
    return { decision: "possible", matchId: top.id, matchTable: top.table, similarity: top.score };
  }
  return { decision: "new", matchId: null, matchTable: null, similarity: top.score };
}
