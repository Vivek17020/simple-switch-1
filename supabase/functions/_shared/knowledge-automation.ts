/**
 * Pure planner for the knowledge automation worker.
 *
 * The worker may only move corpus material FORWARD to the review desk:
 * embed → extract → queue generation. It can never approve, verify, publish or
 * index anything — the action union below has no such member by construction,
 * so a future edit that tries to add one fails to compile.
 *
 * No network, no database, no clock of its own: everything is derived from the
 * snapshot + `now` that the caller passes in, which makes the whole policy
 * deterministic and unit-testable.
 */

export const AUTOMATION_CAPS = {
  /** Documents inspected per pass (bounded so one pass can never sweep the corpus). */
  documentsPerPass: 8,
  embedActionsPerPass: 3,
  extractActionsPerPass: 2,
  generateActionsPerPass: 1,
  /** A failed stage is never retried more often than this. */
  minRetryIntervalMinutes: 30,
  /** A failed stage is abandoned (left for a human) after this many attempts. */
  maxAttemptsPerStage: 3,
  /** Questions requested when the worker queues generation. */
  generationRequestedCount: 10,
} as const;

export type AutomationActionKind = "embed" | "extract" | "generate";

export interface AutomationAction {
  kind: AutomationActionKind;
  document_id: string;
  reason: string;
  payload: Record<string, unknown>;
}

export interface RunSnapshot {
  status: string;
  updated_at: string | null;
  attempts?: number;
}

export interface DocumentSnapshot {
  id: string;
  ownership_type: string;
  tenant_id: string | null;
  processing_stage: string | null;
  status: string | null;
  chunks_count: number | null;
  embedded_chunks_count: number | null;
  exam_category_id: string | null;
  chapter_id: string | null;
  /** Most recent extraction run for this document, if any. */
  extraction: RunSnapshot | null;
  /** Number of extracted concepts currently attached to this document's scope. */
  concepts_extracted: number;
  /** True when any generation run already exists for this document's scope. */
  has_generation_run: boolean;
  /** Last time the worker touched this document (any stage). */
  last_attempt_at: string | null;
  /** Worker attempts already spent on this document. */
  attempts: number;
}

export interface AutomationSnapshot {
  documents: DocumentSnapshot[];
}

function minutesSince(iso: string | null, now: Date): number {
  if (!iso) return Number.POSITIVE_INFINITY;
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return Number.POSITIVE_INFINITY;
  return (now.getTime() - t) / 60000;
}

/** True when the worker is allowed to touch this document again right now. */
function retryWindowOpen(doc: DocumentSnapshot, now: Date): boolean {
  if (doc.attempts >= AUTOMATION_CAPS.maxAttemptsPerStage) return false;
  return minutesSince(doc.last_attempt_at, now) >= AUTOMATION_CAPS.minRetryIntervalMinutes;
}

/** Admin corpus only — student and tenant documents are out of scope, always. */
export function isAutomatable(doc: DocumentSnapshot): boolean {
  return doc.ownership_type === "admin_corpus" && doc.tenant_id === null;
}

function needsEmbedding(doc: DocumentSnapshot): boolean {
  const chunks = doc.chunks_count ?? 0;
  const embedded = doc.embedded_chunks_count ?? 0;
  if (chunks <= 0) return false;
  if (embedded >= chunks) return false;
  return (
    doc.processing_stage === "awaiting_embedding" ||
    doc.processing_stage === "embedding" ||
    doc.status === "failed"
  );
}

function embeddingComplete(doc: DocumentSnapshot): boolean {
  const chunks = doc.chunks_count ?? 0;
  return chunks > 0 && (doc.embedded_chunks_count ?? 0) >= chunks;
}

function needsExtraction(doc: DocumentSnapshot): boolean {
  if (!embeddingComplete(doc)) return false;
  const run = doc.extraction;
  if (!run) return true;
  if (run.status === "completed") return false;
  // queued/processing runs are left alone until they go stale.
  if (run.status === "queued" || run.status === "processing") return false;
  return run.status === "partial" || run.status === "failed";
}

function needsGeneration(doc: DocumentSnapshot): boolean {
  if (doc.extraction?.status !== "completed") return false;
  if (doc.concepts_extracted <= 0) return false;
  if (doc.has_generation_run) return false;
  // Generation must be scoped; an unscoped document is left for a human.
  return Boolean(doc.exam_category_id || doc.chapter_id);
}

/**
 * Decides what the worker should do this pass. Result is ordered
 * embed → extract → generate and hard-capped per stage.
 */
export function planAutomation(snapshot: AutomationSnapshot, now: Date = new Date()): AutomationAction[] {
  const docs = snapshot.documents
    .filter(isAutomatable)
    .slice(0, AUTOMATION_CAPS.documentsPerPass)
    .filter((d) => retryWindowOpen(d, now));

  const embeds: AutomationAction[] = [];
  const extracts: AutomationAction[] = [];
  const generates: AutomationAction[] = [];

  for (const doc of docs) {
    if (needsEmbedding(doc) && embeds.length < AUTOMATION_CAPS.embedActionsPerPass) {
      embeds.push({
        kind: "embed",
        document_id: doc.id,
        reason: `${doc.embedded_chunks_count ?? 0}/${doc.chunks_count ?? 0} chunks embedded`,
        payload: { document_id: doc.id },
      });
      continue;
    }
    if (needsExtraction(doc) && extracts.length < AUTOMATION_CAPS.extractActionsPerPass) {
      extracts.push({
        kind: "extract",
        document_id: doc.id,
        reason: doc.extraction ? `extraction ${doc.extraction.status} — resuming` : "no extraction run yet",
        // force is never set: the worker only ever resumes, never re-extracts.
        payload: { document_id: doc.id },
      });
      continue;
    }
    if (needsGeneration(doc) && generates.length < AUTOMATION_CAPS.generateActionsPerPass) {
      generates.push({
        kind: "generate",
        document_id: doc.id,
        reason: `${doc.concepts_extracted} extracted concept(s), no generation run yet`,
        payload: {
          exam_category_id: doc.exam_category_id,
          chapter_id: doc.chapter_id,
          count: AUTOMATION_CAPS.generationRequestedCount,
        },
      });
    }
  }

  return [...embeds, ...extracts, ...generates];
}
