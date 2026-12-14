/**
 * Prompt 10 — failure-injection tests.
 *
 * Every case pushes a real failure mode through the real pure paths and asserts
 * two things: the failure is contained (a recoverable state, never a silent
 * accept) and nothing that already succeeded is mutated or published.
 */

import { assert, assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  isRetryableGatewayStatus,
  parseJsonPayload,
  selectPendingChunks,
  validatePayload,
  type SourceChunk,
} from "./knowledge-extraction.ts";
import { validateGeneratedArticle, validateGeneratedQuestion, type CandidateQuestion } from "./generation-validation.ts";
import { reconcileCounters } from "./knowledge-generation-evaluation.ts";
import { resolveRunStatus, safeErrorMessage } from "./knowledge-generation.ts";
import { normalizePageText } from "./corpus-text.ts";
import { planAutomation, type DocumentSnapshot } from "./knowledge-automation.ts";

const chunks: SourceChunk[] = [
  { id: "c1", page_number: 1, chunk_index: 0, content_chunk: "Torque equals I times alpha." },
];

const goodQuestion: CandidateQuestion = {
  question_text: "Which quantity equals the moment of inertia times angular acceleration?",
  question_type: "mcq_single",
  options: { A: "Torque", B: "Momentum", C: "Work", D: "Power" },
  correct_answer: "A",
  explanation: "Torque is defined as I multiplied by angular acceleration.",
  calculation_check: null,
  difficulty: "medium",
  concept_name: null,
  source_chunk_ids: ["c1"],
  source_excerpt: "Torque equals I times alpha.",
  confidence: 0.8,
};

const ctx = { chunkIds: new Set(["c1"]), conceptNames: new Set<string>() };

/* --------------------------- model failures --------------------------- */

Deno.test("malformed model response parses to null instead of throwing", () => {
  assertEquals(parseJsonPayload("not json at all"), null);
  assertEquals(parseJsonPayload(""), null);
  assertEquals(parseJsonPayload("```json\n{\"concepts\": []}\n```"), { concepts: [] });
});

Deno.test("a malformed payload yields zero items and an invalid count, never a partial accept", () => {
  const result = validatePayload(null, chunks);
  assertEquals(result.concepts.length, 0);
  assertEquals(result.questions.length, 0);
  assert(result.invalid >= 1);

  const junk = validatePayload({ concepts: [{ name: "" }, 42], questions: ["nope"] }, chunks);
  assertEquals(junk.concepts.length, 0);
  assertEquals(junk.questions.length, 0);
  assertEquals(junk.invalid, 3);
});

Deno.test("model timeout and provider outage are retryable; a bad request is not", () => {
  assert(isRetryableGatewayStatus(429));
  assert(isRetryableGatewayStatus(500));
  assert(isRetryableGatewayStatus(503));
  assert(!isRetryableGatewayStatus(400));
  assert(!isRetryableGatewayStatus(401));
  assert(!isRetryableGatewayStatus(402));
  assert(!isRetryableGatewayStatus(403));
});

Deno.test("embedding provider unavailable leaves the document resumable, not corrupted", () => {
  // Batch 1 embedded and recorded, batch 2 failed: the next pass retries only batch 2.
  const all = [{ id: "c1" }, { id: "c2" }, { id: "c3" }, { id: "c4" }];
  const history = [{ id: "r1", status: "failed", processed_chunk_ids: ["c1", "c2"] }];
  const { pending, resumeRun } = selectPendingChunks(all, history, false);
  assertEquals(pending.map((c) => c.id), ["c3", "c4"]);
  assertEquals(resumeRun?.id, "r1");
});

Deno.test("partial batch failure reports partial, keeping accepted work", () => {
  assertEquals(resolveRunStatus(10, 6, true), "partial");
  // Nothing accepted at all is a failure the operator can retry.
  assertEquals(resolveRunStatus(10, 0, true), "failed");
});

Deno.test("counter reconciliation catches a run whose accounting does not add up", () => {
  assert(reconcileCounters({ generated: 10, accepted: 7, rejected: 2, duplicates: 1 }).ok);
  const bad = reconcileCounters({ generated: 10, accepted: 7, rejected: 2, duplicates: 0 });
  assert(!bad.ok);
  assert(bad.note?.includes("counter_mismatch"));
});

/* --------------------------- content failures --------------------------- */

Deno.test("a question citing an unknown chunk is rejected, never stored", () => {
  const verdict = validateGeneratedQuestion({ ...goodQuestion, source_chunk_ids: ["ghost"] }, ctx);
  assertEquals(verdict.ok, false);
  assert(/provenance/.test(verdict.reason ?? ""));
});

Deno.test("a numerical question with no calculation check is rejected", () => {
  const verdict = validateGeneratedQuestion({
    ...goodQuestion,
    question_type: "numerical",
    options: null,
    correct_answer: "42",
    calculation_check: null,
  }, ctx);
  assertEquals(verdict.ok, false);
});

Deno.test("a missing or out-of-range confidence is rejected", () => {
  assertEquals(validateGeneratedQuestion({ ...goodQuestion, confidence: null }, ctx).ok, false);
  assertEquals(validateGeneratedQuestion({ ...goodQuestion, confidence: 1.7 }, ctx).ok, false);
  assertEquals(validateGeneratedQuestion(goodQuestion, ctx).ok, true);
});

Deno.test("an article with an empty or placeholder section is rejected", () => {
  const verdict = validateGeneratedArticle({
    title: "Rotational Motion",
    summary: "A short summary of rotational motion for exam revision purposes.",
    sections: [{ heading: "Overview", body: "TODO" }],
    source_chunk_ids: ["c1"],
    // deno-lint-ignore no-explicit-any
  } as any, new Set(["c1"]));
  assertEquals(verdict.ok, false);
});

Deno.test("corrupt PDF text is normalised to nothing instead of poisoning a chunk", () => {
  const corrupt = "\u0000\u0001\u0002   \ufeff";
  assertEquals(normalizePageText(corrupt).trim(), "");
});

/* --------------------------- safety invariants --------------------------- */

Deno.test("error messages never leak credentials to the client", () => {
  const raw = "failed: Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.abcdefghijkl and sk-abcdefgh12345";
  const safe = safeErrorMessage(raw);
  assert(!safe.includes("eyJhbGciOiJIUzI1NiJ9"));
  assert(!safe.includes("sk-abcdefgh12345"));
});

Deno.test("the automation worker never emits an approve or publish action on any failure state", () => {
  const base: DocumentSnapshot = {
    id: "doc-1",
    ownership_type: "admin_corpus",
    tenant_id: null,
    processing_stage: "failed",
    status: "failed",
    chunks_count: 10,
    embedded_chunks_count: 4,
    exam_category_id: "exam-1",
    chapter_id: "chap-1",
    extraction: { status: "failed", updated_at: null },
    concepts_extracted: 5,
    has_generation_run: false,
    last_attempt_at: null,
    attempts: 0,
  };

  const actions = planAutomation({
    documents: [
      base,
      { ...base, id: "doc-2", processing_stage: "completed", embedded_chunks_count: 10 },
      { ...base, id: "doc-3", ownership_type: "student", tenant_id: "t1" },
    ],
  }, new Date("2026-09-01T12:00:00Z"));

  for (const action of actions) {
    assert(["embed", "extract", "generate"].includes(action.kind), `unexpected action ${action.kind}`);
    const payload = JSON.stringify(action.payload);
    assert(!/publish|approve|verified|indexable/i.test(payload), payload);
  }
  // Student-owned documents are never touched by the worker.
  assert(!actions.some((a) => a.document_id === "doc-3"));
});
