/**
 * Source-grounded extraction against the Lovable AI Gateway.
 * The model is an information-structuring system: it may only restructure the
 * supplied chunk text. Everything it returns is schema-validated here before
 * any database write — malformed output never reaches Postgres.
 */

import { CONCEPT_KINDS, QUESTION_TYPES, cleanSourceText } from "./knowledge-normalization.ts";

const GATEWAY = "https://ai.gateway.lovable.dev/v1/chat/completions";
const EMBEDDINGS = "https://ai.gateway.lovable.dev/v1/embeddings";

export const EXTRACTION_MODELS = ["google/gemini-3.7-flash", "google/gemini-2.5-flash"];
export const EMBEDDING_MODEL = "openai/text-embedding-3-small";

export interface SourceChunk {
  id: string;
  page_number: number;
  chunk_index: number;
  content_chunk: string;
}

export interface ExtractedConcept {
  name: string;
  kind: string;
  description: string | null;
  latex: string | null;
  source_excerpt: string;
  page_number: number;
  confidence: number;
}

export interface ExtractedQuestion {
  question_text: string;
  question_type: string;
  options: Record<string, string> | null;
  correct_answer: string | null;
  solution: string | null;
  difficulty: string | null;
  exam_year: number | null;
  concept_name: string | null;
  source_excerpt: string;
  page_number: number;
  confidence: number;
}

export interface BatchResult {
  concepts: ExtractedConcept[];
  questions: ExtractedQuestion[];
  invalid: number;
}

const SYSTEM_PROMPT = `You are an academic document extraction system.

Rules you must follow without exception:
- Use ONLY the supplied source text. Never use outside knowledge.
- Do not invent missing information, formulas, options or answers.
- Do not rewrite source questions. Preserve the original wording, numbers and terminology. Only fix whitespace and obvious PDF line-break artefacts.
- Do not guess an answer. If the source does not state the answer, return correct_answer as null.
- Do not create a question unless a question is explicitly present in the source text.
- Do not write a solution unless the source provides one.
- Preserve mathematical notation, Greek letters, subscripts and superscripts. Use LaTeX for formulas.
- Every extracted item MUST include the source page number and a verbatim source excerpt copied from the supplied text.
- If you are uncertain about an item, still return it but with a low confidence value. Never guess to raise confidence.

Return STRICT JSON only, with this exact shape:
{
  "concepts": [
    {"name": "...", "kind": "topic|concept|formula|definition", "description": "...", "latex": null, "source_excerpt": "...", "page_number": 1, "confidence": 0.0}
  ],
  "questions": [
    {"question_text": "...", "question_type": "mcq|numerical|conceptual|assertion_reasoning|true_false|short_answer", "options": {"A": "...", "B": "..."}, "correct_answer": null, "solution": null, "difficulty": null, "exam_year": null, "concept_name": null, "source_excerpt": "...", "page_number": 1, "confidence": 0.0}
  ]
}
Use empty arrays when nothing of a kind is present. Options may have any number of keys, or be null for non-MCQ questions.`;

function buildUserPrompt(chunks: SourceChunk[], context: { subject?: string | null; chapter?: string | null }) {
  const header = [
    context.subject ? `Subject: ${context.subject}` : null,
    context.chapter ? `Chapter: ${context.chapter}` : null,
  ]
    .filter(Boolean)
    .join("\n");

  const body = chunks
    .map((c) => `--- PAGE ${c.page_number} (chunk ${c.chunk_index}) ---\n${c.content_chunk}`)
    .join("\n\n");

  return `${header ? `${header}\n\n` : ""}Extract concepts and any questions explicitly present in the source text below.\n\n${body}`;
}

export type GatewayResult =
  | { ok: true; content: string; usage: { prompt_tokens: number | null; completion_tokens: number | null } }
  | { ok: false; status: number; error: string };

/** 429 / 5xx / network timeouts are transient; 4xx (except 429) is terminal. */
export function isRetryableGatewayStatus(status: number): boolean {
  return status === 429 || status === 504 || (status >= 500 && status < 600);
}

const MAX_GATEWAY_ATTEMPTS = 3;
const BACKOFF_MS = [1_000, 4_000];

async function callGatewayOnce(
  apiKey: string,
  model: string,
  messages: unknown[],
  jsonMode: boolean,
): Promise<GatewayResult> {
  let res: Response;
  try {
    res = await fetch(GATEWAY, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
      // A hung provider call otherwise kills the whole worker with no error to show.
      signal: AbortSignal.timeout(110_000),
      body: JSON.stringify({
        model,
        messages,
        // GPT-5.6 models on /v1/chat/completions run with reasoning on unless told otherwise.
        ...(/^openai\/gpt-5\.6/.test(model) ? { reasoning_effort: "none" } : {}),
        ...(jsonMode ? { response_format: { type: "json_object" } } : {}),
      }),
    });
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    return { ok: false, status: 504, error: `Model call to ${model} did not complete: ${detail}` };
  }

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    return { ok: false, status: res.status, error: `${res.status} ${text.slice(0, 400)}` };
  }
  const data = await res.json().catch(() => null);
  const content = data?.choices?.[0]?.message?.content;
  if (typeof content !== "string" || !content.trim()) {
    return { ok: false, status: 502, error: "Gateway returned no content" };
  }
  return {
    ok: true,
    content,
    usage: {
      prompt_tokens: Number(data?.usage?.prompt_tokens) || null,
      completion_tokens: Number(data?.usage?.completion_tokens) || null,
    },
  };
}

/**
 * Bounded retry: at most 3 attempts, only for transient provider failures.
 * Terminal statuses (400/401/402/403) and deterministic validation never retry.
 */
export async function callGateway(
  apiKey: string,
  model: string,
  messages: unknown[],
  jsonMode: boolean,
): Promise<GatewayResult> {
  let last: GatewayResult = { ok: false, status: 500, error: "Model call was never attempted" };
  for (let attempt = 0; attempt < MAX_GATEWAY_ATTEMPTS; attempt++) {
    last = await callGatewayOnce(apiKey, model, messages, jsonMode);
    if (last.ok) return last;
    if (!isRetryableGatewayStatus(last.status)) return last;
    const wait = BACKOFF_MS[attempt];
    if (wait === undefined) break;
    console.log(JSON.stringify({ event: "gateway_retry", model, status: last.status, attempt: attempt + 1 }));
    await new Promise((r) => setTimeout(r, wait));
  }
  return last;
}



export function parseJsonPayload(raw: string): unknown | null {
  const cleaned = raw.trim().replace(/^```(?:json)?/i, "").replace(/```$/, "").trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");
    if (start === -1 || end <= start) return null;
    try {
      return JSON.parse(cleaned.slice(start, end + 1));
    } catch {
      return null;
    }
  }
}

/** Small structured-output probe. Returns the first model that answers parseable JSON. */
export async function probeModel(apiKey: string, models = EXTRACTION_MODELS) {
  const notes: string[] = [];
  for (const model of models) {
    const result = await callGateway(
      apiKey,
      model,
      [
        { role: "system", content: 'Reply with strict JSON only: {"ok": true}' },
        { role: "user", content: "Return the JSON object." },
      ],
      true,
    );
    if (!result.ok) {
      notes.push(`${model}: ${result.error}`);
      continue;
    }
    const parsed = parseJsonPayload(result.content) as { ok?: boolean } | null;
    if (parsed && typeof parsed === "object") return { model, notes };
    notes.push(`${model}: unparseable probe response`);
  }
  return { model: null as string | null, notes };
}

const validPages = (chunks: SourceChunk[]) => new Set(chunks.map((c) => c.page_number));

function validateConceptItem(item: Record<string, unknown>, pages: Set<number>): ExtractedConcept | null {
  const name = typeof item.name === "string" ? cleanSourceText(item.name) : "";
  const kind = typeof item.kind === "string" ? item.kind.toLowerCase() : "";
  const excerpt = typeof item.source_excerpt === "string" ? cleanSourceText(item.source_excerpt) : "";
  const page = Number(item.page_number);
  if (!name || !CONCEPT_KINDS.includes(kind as never) || !excerpt || !pages.has(page)) return null;
  return {
    name,
    kind,
    description: typeof item.description === "string" && item.description.trim() ? cleanSourceText(item.description) : null,
    latex: typeof item.latex === "string" && item.latex.trim() ? item.latex.trim() : null,
    source_excerpt: excerpt.slice(0, 2000),
    page_number: page,
    confidence: clampConfidence(item.confidence),
  };
}

function validateQuestionItem(item: Record<string, unknown>, pages: Set<number>): ExtractedQuestion | null {
  const text = typeof item.question_text === "string" ? cleanSourceText(item.question_text) : "";
  const type = typeof item.question_type === "string" ? item.question_type.toLowerCase() : "";
  const excerpt = typeof item.source_excerpt === "string" ? cleanSourceText(item.source_excerpt) : "";
  const page = Number(item.page_number);
  if (text.length < 8 || !QUESTION_TYPES.includes(type as never) || !excerpt || !pages.has(page)) return null;

  let options: Record<string, string> | null = null;
  if (item.options && typeof item.options === "object" && !Array.isArray(item.options)) {
    const entries = Object.entries(item.options as Record<string, unknown>)
      .filter(([k, v]) => typeof k === "string" && typeof v === "string" && cleanSourceText(v).length > 0)
      .map(([k, v]) => [k.trim().toUpperCase().slice(0, 2), cleanSourceText(v as string)] as const);
    if (entries.length) options = Object.fromEntries(entries);
  }

  const answer =
    typeof item.correct_answer === "string" && item.correct_answer.trim() ? cleanSourceText(item.correct_answer) : null;

  return {
    question_text: text,
    question_type: type,
    options,
    // Never fabricate an option key that was not extracted.
    correct_answer: answer && options && !options[answer.toUpperCase()] && answer.length <= 2 ? null : answer,
    solution: typeof item.solution === "string" && item.solution.trim() ? cleanSourceText(item.solution) : null,
    difficulty: typeof item.difficulty === "string" && item.difficulty.trim() ? item.difficulty.trim().toLowerCase() : null,
    exam_year: Number.isInteger(item.exam_year) && (item.exam_year as number) > 1900 ? (item.exam_year as number) : null,
    concept_name: typeof item.concept_name === "string" && item.concept_name.trim() ? cleanSourceText(item.concept_name) : null,
    source_excerpt: excerpt.slice(0, 2000),
    page_number: page,
    confidence: clampConfidence(item.confidence),
  };
}

function clampConfidence(value: unknown): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0.5;
  return Math.max(0, Math.min(1, n));
}

/** Validates a raw model payload. Invalid items are dropped and counted. */
export function validatePayload(payload: unknown, chunks: SourceChunk[]): BatchResult {
  const pages = validPages(chunks);
  const concepts: ExtractedConcept[] = [];
  const questions: ExtractedQuestion[] = [];
  let invalid = 0;

  const root = payload as { concepts?: unknown; questions?: unknown } | null;
  if (!root || typeof root !== "object") return { concepts, questions, invalid: 1 };

  for (const raw of Array.isArray(root.concepts) ? root.concepts : []) {
    const item = raw && typeof raw === "object" ? validateConceptItem(raw as Record<string, unknown>, pages) : null;
    if (item) concepts.push(item);
    else invalid++;
  }
  for (const raw of Array.isArray(root.questions) ? root.questions : []) {
    const item = raw && typeof raw === "object" ? validateQuestionItem(raw as Record<string, unknown>, pages) : null;
    if (item) questions.push(item);
    else invalid++;
  }

  return { concepts, questions, invalid };
}

export async function extractBatch(
  apiKey: string,
  model: string,
  chunks: SourceChunk[],
  context: { subject?: string | null; chapter?: string | null },
): Promise<{ ok: true; result: BatchResult } | { ok: false; error: string }> {
  const result = await callGateway(
    apiKey,
    model,
    [
      { role: "system", content: SYSTEM_PROMPT },
      { role: "user", content: buildUserPrompt(chunks, context) },
    ],
    true,
  );
  if (!result.ok) return { ok: false, error: result.error };

  const parsed = parseJsonPayload(result.content);
  if (parsed === null) return { ok: false, error: "Model returned malformed JSON" };

  return { ok: true, result: validatePayload(parsed, chunks) };
}

/** Embeds short texts for semantic duplicate comparison. Returns null on failure. */
export async function embedTexts(apiKey: string, texts: string[]): Promise<number[][] | null> {
  if (!texts.length) return [];
  const res = await fetch(EMBEDDINGS, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({ model: EMBEDDING_MODEL, input: texts.map((t) => t.slice(0, 4000)) }),
  });
  if (!res.ok) return null;
  const data = await res.json().catch(() => null);
  const rows = data?.data;
  if (!Array.isArray(rows)) return null;
  const out: number[][] = [];
  for (const row of rows) {
    if (!Array.isArray(row?.embedding)) return null;
    out[row.index ?? out.length] = row.embedding;
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Extraction idempotency                                              */
/* ------------------------------------------------------------------ */

export interface ExtractionRunSnapshot {
  id: string;
  status: string;
  processed_chunk_ids: string[] | null;
}

const RESUMABLE_EXTRACTION_STATES = ["processing", "partial", "failed", "queued"];

/**
 * Decides which chunks still need extraction for a document.
 *
 * Chunk-level idempotency spans EVERY run for the document, not just the latest
 * one: a second click on a completed document must be a no-op, otherwise the
 * model's non-deterministic phrasing manufactures near-duplicate concepts.
 * `force` deliberately re-processes everything, but still reuses an open run so
 * source occurrences attach to one run instead of multiplying.
 */
export function selectPendingChunks<T extends { id: string }>(
  chunks: T[],
  runHistory: ExtractionRunSnapshot[],
  force: boolean,
): { pending: T[]; resumeRun: ExtractionRunSnapshot | null; processed: string[] } {
  const processed = new Set<string>();
  if (!force) {
    for (const prior of runHistory) {
      for (const id of prior.processed_chunk_ids ?? []) processed.add(id);
    }
  }

  const resumeRun = runHistory.find((r) => RESUMABLE_EXTRACTION_STATES.includes(r.status)) ?? null;
  if (resumeRun) for (const id of resumeRun.processed_chunk_ids ?? []) processed.add(id);

  return {
    pending: chunks.filter((c) => !processed.has(c.id)),
    resumeRun,
    processed: [...processed],
  };
}
