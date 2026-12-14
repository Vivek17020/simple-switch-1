/**
 * Shared orchestration for the AI generation layer (questions + articles).
 *
 * Owns: prompt versioning, generation-run lifecycle (create / resume / finalize),
 * batch progress recording and the deterministic grounding metrics that both
 * generators store. AI provider access stays in _shared/ai-gateway.ts /
 * knowledge-extraction.ts — nothing here talks to a provider directly.
 *
 * Publication state is NEVER decided here: every generated row is written as
 * needs_review / unverified / not published / not indexable by the callers.
 */

import { jaccard, tokenSet } from "./knowledge-normalization.ts";

export const QUESTION_PROMPT_VERSION = "question-generation-2026-08-30.2";
export const ARTICLE_PROMPT_VERSION = "article-generation-2026-08-30.2";


// deno-lint-ignore no-explicit-any
type Db = any;

export interface RunScope {
  exam_category_id: string | null;
  chapter_id: string | null;
  concept_id: string | null;
  subject: string | null;
}

export interface RunRecord {
  id: string;
  processed_source_ids: string[];
  requested_count: number;
  generated_count: number;
  accepted_count: number;
  duplicate_count: number;
  rejected_count: number;
  resumed: boolean;
  /** True when a concurrent identical request was already processing and is returned instead. */
  reused: boolean;
}

/**
 * Deterministic fingerprint for a generation request. Two identical submissions
 * (double-click, browser retry, cron retry) produce the same fingerprint, and the
 * partial unique index on (request_fingerprint) WHERE status IN ('queued','processing')
 * makes the second insert fail instead of starting a parallel run.
 */
export function buildRequestFingerprint(input: {
  generationType: string;
  scope: RunScope;
  language: string;
  questionType?: string | null;
  difficulty?: string | null;
  requestedCount: number;
  model: string;
  promptVersion: string;
}): string {
  return [
    input.generationType,
    input.scope.exam_category_id ?? "-",
    input.scope.chapter_id ?? "-",
    input.scope.concept_id ?? "-",
    input.scope.subject ?? "-",
    input.language,
    input.questionType ?? "-",
    input.difficulty ?? "-",
    String(input.requestedCount),
    input.model,
    input.promptVersion,
  ].join("|");
}

const RETRYABLE_RUN_STATES = ["failed", "partial", "queued"];

/**
 * Creates a new generation run, or resumes an existing failed/partial one.
 * The database run is the single source of truth for resumability — the client
 * may only point at a run id, never at progress state.
 */
export async function createOrResumeRun(
  db: Db,
  input: {
    runId?: string | null;
    generationType: "questions" | "article";
    scope: RunScope;
    language: string;
    questionType?: string | null;
    difficulty?: string | null;
    requestedCount: number;
    targetLength?: number | null;
    model: string;
    promptVersion: string;
    userId: string | null;
  },
): Promise<RunRecord> {
  const fingerprint = buildRequestFingerprint(input);

  if (input.runId) {
    const { data: existing, error } = await db
      .from("knowledge_generation_runs")
      .select(
        "id, status, processed_source_ids, requested_count, generated_count, accepted_count, duplicate_count, rejected_count, model, prompt_version",
      )
      .eq("id", input.runId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!existing) throw new Error("Generation run not found");
    // State machine: only queued / partial / failed may move back into processing.
    if (!RETRYABLE_RUN_STATES.includes(existing.status)) {
      throw new Error(`Run ${input.runId} is ${existing.status} and cannot be retried`);
    }

    // Prompt/model metadata of the original run is preserved on retry.
    await db
      .from("knowledge_generation_runs")
      .update({ status: "processing", error_message: null, completed_at: null })
      .eq("id", existing.id);

    return {
      id: existing.id as string,
      processed_source_ids: (existing.processed_source_ids ?? []) as string[],
      requested_count: existing.requested_count ?? input.requestedCount,
      generated_count: existing.generated_count ?? 0,
      accepted_count: existing.accepted_count ?? 0,
      duplicate_count: existing.duplicate_count ?? 0,
      rejected_count: existing.rejected_count ?? 0,
      resumed: true,
      reused: false,
    };
  }

  const { data: run, error } = await db
    .from("knowledge_generation_runs")
    .insert({
      generation_type: input.generationType,
      exam_category_id: input.scope.exam_category_id,
      chapter_id: input.scope.chapter_id,
      concept_id: input.scope.concept_id,
      subject: input.scope.subject,
      question_type: input.questionType ?? null,
      difficulty: input.difficulty ?? null,
      language: input.language,
      requested_count: input.requestedCount,
      target_length: input.targetLength ?? null,
      status: "processing",
      model: input.model,
      prompt_version: input.promptVersion,
      request_fingerprint: fingerprint,
      created_by: input.userId,
    })
    .select("id")
    .single();

  if (error) {
    // Idempotency: an identical request is already in flight — return it, never duplicate.
    if (/duplicate key|unique constraint/i.test(error.message)) {
      const { data: inflight } = await db
        .from("knowledge_generation_runs")
        .select(
          "id, processed_source_ids, requested_count, generated_count, accepted_count, duplicate_count, rejected_count",
        )
        .eq("request_fingerprint", fingerprint)
        .in("status", ["queued", "processing"])
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (inflight) {
        return {
          id: inflight.id as string,
          processed_source_ids: (inflight.processed_source_ids ?? []) as string[],
          requested_count: inflight.requested_count ?? input.requestedCount,
          generated_count: inflight.generated_count ?? 0,
          accepted_count: inflight.accepted_count ?? 0,
          duplicate_count: inflight.duplicate_count ?? 0,
          rejected_count: inflight.rejected_count ?? 0,
          resumed: false,
          reused: true,
        };
      }
    }
    throw new Error(error.message);
  }

  return {
    id: run.id as string,
    processed_source_ids: [],
    requested_count: input.requestedCount,
    generated_count: 0,
    accepted_count: 0,
    duplicate_count: 0,
    rejected_count: 0,
    resumed: false,
    reused: false,
  };
}

/** Structured, secret-free log line for observability. */
export function logGenerationEvent(event: string, fields: Record<string, unknown>) {
  const safe: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(fields)) {
    if (typeof v === "string") safe[k] = safeErrorMessage(v).slice(0, 300);
    else safe[k] = v;
  }
  console.log(JSON.stringify({ event, ...safe }));
}


/** Records batch progress so a crash after this point never regenerates the same source. */
export async function recordProcessedSources(db: Db, runId: string, processed: string[]) {
  await db
    .from("knowledge_generation_runs")
    .update({ processed_source_ids: processed })
    .eq("id", runId);
}

export type RunStatus = "completed" | "partial" | "failed";

export function resolveRunStatus(requested: number, accepted: number, hadErrors: boolean): RunStatus {
  if (accepted === 0) return "failed";
  if (accepted < requested || hadErrors) return "partial";
  return "completed";
}

export async function finalizeRun(
  db: Db,
  runId: string,
  patch: Record<string, unknown>,
) {
  await db
    .from("knowledge_generation_runs")
    .update({ ...patch, completed_at: new Date().toISOString() })
    .eq("id", runId);
}

/** Redacts anything that could leak credentials or provider internals to the browser. */
export function safeErrorMessage(message: string): string {
  return message
    .replace(/(?:eyJ[A-Za-z0-9_-]{10,}\.){1,2}[A-Za-z0-9_-]{10,}/g, "[redacted-token]")
    .replace(/sk-[A-Za-z0-9_-]{8,}/g, "[redacted-key]")
    .replace(/Bearer\s+\S+/gi, "Bearer [redacted]")
    .slice(0, 1000);
}

const NOTATION = /[α-ωΑ-Ω∑∫√±×·°⁰¹²³⁴⁵⁶⁷⁸⁹₀₁₂₃₄₅₆₇₈₉]|\\frac|\\sqrt|\\omega|\\alpha|\\tau|\^|_\{/;

/**
 * 0–1 deterministic grounding signal: provenance breadth + how much of the cited
 * excerpt actually appears in the cited chunks + notation preservation.
 */
export function computeGroundingScore(input: {
  excerpt: string | null;
  citedChunkIds: string[];
  validChunkIds: string[];
  chunkTexts: string[];
  generatedText: string;
}): number {
  const { excerpt, citedChunkIds, validChunkIds, chunkTexts, generatedText } = input;
  if (!validChunkIds.length) return 0;

  let score = 0.25;

  // Every cited chunk resolving to a real approved chunk is the strongest signal.
  const citeRatio = citedChunkIds.length ? validChunkIds.length / citedChunkIds.length : 0;
  score += 0.25 * citeRatio;

  // Excerpt fidelity: is the quoted text really in the cited source?
  if (excerpt) {
    const needle = excerpt.trim().toLowerCase();
    const verbatim = chunkTexts.some((t) => t.toLowerCase().includes(needle.slice(0, 60)));
    if (verbatim) score += 0.25;
    else {
      const overlap = Math.max(
        0,
        ...chunkTexts.map((t) => jaccard(tokenSet(needle), tokenSet(t.toLowerCase()))),
      );
      score += Math.min(0.2, overlap * 0.4);
    }
  }

  // Notation preservation: if the source carries math notation, the output should too.
  const sourceHasNotation = chunkTexts.some((t) => NOTATION.test(t));
  if (!sourceHasNotation) score += 0.15;
  else if (NOTATION.test(generatedText)) score += 0.25;

  return Math.round(Math.max(0, Math.min(1, score)) * 100) / 100;
}

/** Model-reported confidence, clamped. Never trusted as a quality guarantee. */
export function clampConfidence(value: unknown): number | null {
  const n = Number(value);
  if (!Number.isFinite(n)) return null;
  return Math.round(Math.max(0, Math.min(1, n)) * 100) / 100;
}
