/**
 * Prompt 10 — automation worker safety tests.
 *
 * These run the real planner. They exist to prove the worker can only advance
 * material to the review desk and can never approve, verify or publish.
 */

import { assert, assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { AUTOMATION_CAPS, type DocumentSnapshot, planAutomation } from "./knowledge-automation.ts";

const base: DocumentSnapshot = {
  id: "doc-1",
  ownership_type: "admin_corpus",
  tenant_id: null,
  processing_stage: "awaiting_embedding",
  status: "processing",
  chunks_count: 10,
  embedded_chunks_count: 0,
  exam_category_id: "exam-1",
  chapter_id: "chap-1",
  extraction: null,
  concepts_extracted: 0,
  has_generation_run: false,
  last_attempt_at: null,
  attempts: 0,
};

const doc = (patch: Partial<DocumentSnapshot>): DocumentSnapshot => ({ ...base, ...patch, id: patch.id ?? base.id });
const now = new Date("2026-09-01T12:00:00Z");

Deno.test("unembedded document is scheduled for embedding", () => {
  const actions = planAutomation({ documents: [doc({})] }, now);
  assertEquals(actions.map((a) => a.kind), ["embed"]);
});

Deno.test("fully embedded document with no extraction run is scheduled for extraction, never forced", () => {
  const actions = planAutomation({ documents: [doc({ embedded_chunks_count: 10, processing_stage: "completed" })] }, now);
  assertEquals(actions.map((a) => a.kind), ["extract"]);
  assertEquals(actions[0].payload.force, undefined);
});

Deno.test("completed extraction with concepts queues scoped generation", () => {
  const actions = planAutomation({
    documents: [
      doc({
        embedded_chunks_count: 10,
        processing_stage: "completed",
        extraction: { status: "completed", updated_at: null },
        concepts_extracted: 7,
      }),
    ],
  }, now);
  assertEquals(actions.map((a) => a.kind), ["generate"]);
  assertEquals(actions[0].payload.count, AUTOMATION_CAPS.generationRequestedCount);
  assert(actions[0].payload.exam_category_id || actions[0].payload.chapter_id);
});

Deno.test("no action is ever an approval or publication", () => {
  const documents = [
    doc({ id: "a" }),
    doc({ id: "b", embedded_chunks_count: 10, extraction: { status: "completed", updated_at: null }, concepts_extracted: 3 }),
    doc({ id: "c", embedded_chunks_count: 10, extraction: { status: "failed", updated_at: null } }),
  ];
  for (const action of planAutomation({ documents }, now)) {
    assert(["embed", "extract", "generate"].includes(action.kind));
    const payload = JSON.stringify(action.payload);
    for (const forbidden of ["is_published", "is_indexable", "verification_status", "approved", "published_at"]) {
      assert(!payload.includes(forbidden), `payload leaked ${forbidden}`);
    }
  }
});

Deno.test("student and tenant documents are never touched", () => {
  const documents = [
    doc({ id: "student", ownership_type: "student" }),
    doc({ id: "tenant", tenant_id: "t-1" }),
  ];
  assertEquals(planAutomation({ documents }, now), []);
});

Deno.test("in-flight extraction runs are left alone", () => {
  for (const status of ["queued", "processing"]) {
    const actions = planAutomation({
      documents: [doc({ embedded_chunks_count: 10, extraction: { status, updated_at: null } })],
    }, now);
    assertEquals(actions, []);
  }
});

Deno.test("a document that already failed too often is abandoned to a human", () => {
  const actions = planAutomation({
    documents: [doc({ attempts: AUTOMATION_CAPS.maxAttemptsPerStage })],
  }, now);
  assertEquals(actions, []);
});

Deno.test("recent attempts respect the retry interval", () => {
  const recent = new Date(now.getTime() - 5 * 60_000).toISOString();
  assertEquals(planAutomation({ documents: [doc({ last_attempt_at: recent })] }, now), []);
  const old = new Date(now.getTime() - 120 * 60_000).toISOString();
  assertEquals(planAutomation({ documents: [doc({ last_attempt_at: old })] }, now).length, 1);
});

Deno.test("per-stage caps bound a single pass", () => {
  const documents = Array.from({ length: 20 }, (_, i) => doc({ id: `d${i}` }));
  const actions = planAutomation({ documents }, now);
  assert(actions.length <= AUTOMATION_CAPS.embedActionsPerPass);
  assert(documents.length > AUTOMATION_CAPS.documentsPerPass);
});

Deno.test("unscoped documents are never sent to generation", () => {
  const actions = planAutomation({
    documents: [
      doc({
        exam_category_id: null,
        chapter_id: null,
        embedded_chunks_count: 10,
        extraction: { status: "completed", updated_at: null },
        concepts_extracted: 5,
      }),
    ],
  }, now);
  assertEquals(actions, []);
});
