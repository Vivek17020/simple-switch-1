/**
 * AI question generation grounded strictly in approved + verified knowledge.
 * The model never sees anything but the approved source block, and everything it
 * returns is validated deterministically before a single row is written.
 */

import { callGateway, parseJsonPayload } from "./knowledge-extraction.ts";
import { cleanSourceText } from "./knowledge-normalization.ts";
import { renderSourceBlock, type ApprovedContext } from "./knowledge-context.ts";
import type { CandidateQuestion } from "./generation-validation.ts";

export const GENERATION_MODEL = "openai/gpt-5.6-sol";
export const MAX_QUESTIONS_PER_REQUEST = 50;
export const QUESTION_BATCH_SIZE = 5;

const SYSTEM_PROMPT = `You are a source-grounded exam question generator.

Absolute rules:
- Use ONLY the supplied approved source material. Never use outside knowledge.
- Do not invent facts, formulas, constants or definitions.
- Do not change the meaning of any formula. Preserve mathematical notation, Greek letters, subscripts and superscripts (LaTeX).
- Every answer and every explanation must be fully supported by the supplied source.
- Never create trick questions that rely on unstated assumptions.
- If the source is insufficient for a valid question, return fewer questions. Returning an empty list is correct and preferred over inventing anything.
- Every question MUST cite the chunk id(s) it was derived from and include a verbatim excerpt copied from those chunks.
- For numerical questions: use only formulas explicitly present in the source, introduce all numeric values inside the question text itself, and make the answer deterministically calculable. Provide the calculation in "calculation_check".

Return STRICT JSON only, with this exact shape:
{
  "questions": [
    {
      "question_text": "...",
      "question_type": "mcq_single|mcq_multiple|true_false|numerical|assertion_reason|conceptual",
      "options": {"A": "...", "B": "...", "C": "...", "D": "..."},
      "correct_answer": "B",
      "explanation": "...",
      "calculation_check": null,
      "difficulty": "easy|medium|hard",
      "concept_name": "...",
      "source_chunk_ids": ["<chunk id from the source block>"],
      "source_excerpt": "verbatim text copied from the cited chunk",
      "assertion": null,
      "reason": null,
      "confidence": 0.0
    }
  ]
}
Use "options": null for true_false, numerical and conceptual questions. MCQ options may use labels A to E; four is preferred but not required.
For "assertion_reason": fill "assertion" and "reason" with the two statements, repeat both inside "question_text", and supply the standard relation options (A-D) with a single correct label.
For "conceptual": give the expected answer as free text in "correct_answer" and a full explanation.
Only generate a question type the source actually supports: no numerical question without numbers/formulas in the source, no assertion_reason unless the source states a relationship that can be reasoned about.
"confidence" is your own 0-1 estimate of how fully the question and its answer are supported by the supplied source.`;

export interface GenerationRequest {
  count: number;
  difficulty: string;
  questionType: string;
  language: string;
}

export interface GenerationBatchResult {
  candidates: CandidateQuestion[];
  malformed: number;
  usage: { prompt_tokens: number | null; completion_tokens: number | null };
  error?: string;
}

export function buildQuestionPrompt(ctx: ApprovedContext, req: GenerationRequest, batchCount: number, avoid: string[]) {
  const avoidBlock = avoid.length
    ? `\n\nDo NOT repeat or paraphrase any of these already-generated questions:\n${
      avoid.slice(-20).map((q) => `- ${q.slice(0, 180)}`).join("\n")
    }`
    : "";

  return `${renderSourceBlock(ctx)}

TASK
Generate at most ${batchCount} ${req.difficulty} ${req.questionType} question(s) in language "${req.language}" using ONLY the source above.
Prefer fewer, fully supported questions over more, weakly supported ones.${avoidBlock}`;
}

/** One model call. Returns validated-shape candidates; content validation happens separately. */
export async function generateQuestionBatch(
  apiKey: string,
  ctx: ApprovedContext,
  req: GenerationRequest,
  batchCount: number,
  avoid: string[],
): Promise<GenerationBatchResult> {
  const result = await callGateway(
    apiKey,
    GENERATION_MODEL,
    [
      { role: "system", content: SYSTEM_PROMPT },
      { role: "user", content: buildQuestionPrompt(ctx, req, batchCount, avoid) },
    ],
    true,
  );

  if (!result.ok) {
    return { candidates: [], malformed: 0, usage: { prompt_tokens: null, completion_tokens: null }, error: result.error };
  }

  const payload = parseJsonPayload(result.content) as { questions?: unknown } | null;
  if (!payload || typeof payload !== "object" || !Array.isArray(payload.questions)) {
    return { candidates: [], malformed: 1, usage: result.usage, error: "Model returned malformed JSON" };
  }

  const candidates: CandidateQuestion[] = [];
  let malformed = 0;

  for (const raw of payload.questions) {
    if (!raw || typeof raw !== "object") {
      malformed++;
      continue;
    }
    const item = raw as Record<string, unknown>;
    const text = typeof item.question_text === "string" ? cleanSourceText(item.question_text) : "";
    if (!text) {
      malformed++;
      continue;
    }

    let options: Record<string, string> | null = null;
    if (item.options && typeof item.options === "object" && !Array.isArray(item.options)) {
      const entries = Object.entries(item.options as Record<string, unknown>)
        .filter(([k, v]) => typeof k === "string" && typeof v === "string")
        .map(([k, v]) => [k.trim().toUpperCase().slice(0, 1), cleanSourceText(v as string)] as const);
      if (entries.length) options = Object.fromEntries(entries);
    }

    candidates.push({
      question_text: text,
      question_type: typeof item.question_type === "string" ? item.question_type.trim().toLowerCase() : "",
      options,
      correct_answer:
        typeof item.correct_answer === "string" && item.correct_answer.trim() ? item.correct_answer.trim() : null,
      explanation: typeof item.explanation === "string" ? cleanSourceText(item.explanation) : null,
      calculation_check:
        typeof item.calculation_check === "string" && item.calculation_check.trim()
          ? cleanSourceText(item.calculation_check)
          : null,
      difficulty: typeof item.difficulty === "string" ? item.difficulty.trim().toLowerCase() : null,
      concept_name: typeof item.concept_name === "string" && item.concept_name.trim() ? item.concept_name.trim() : null,
      source_chunk_ids: Array.isArray(item.source_chunk_ids)
        ? (item.source_chunk_ids as unknown[]).filter((id): id is string => typeof id === "string")
        : [],
      source_excerpt: typeof item.source_excerpt === "string" ? cleanSourceText(item.source_excerpt) : null,
      assertion: typeof item.assertion === "string" && item.assertion.trim() ? cleanSourceText(item.assertion) : null,
      reason: typeof item.reason === "string" && item.reason.trim() ? cleanSourceText(item.reason) : null,
      confidence: typeof item.confidence === "number" ? item.confidence : null,
    });
  }

  return { candidates, malformed, usage: result.usage };
}
