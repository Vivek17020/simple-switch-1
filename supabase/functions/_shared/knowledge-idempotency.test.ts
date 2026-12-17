/**
 * Prompt 10 — idempotency tests.
 *
 * These exercise the real helpers with in-memory fakes: no network, no database.
 * They prove that a repeated request never duplicates work and that a retry
 * never mutates the run it retries.
 */

import { assert, assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  buildRequestFingerprint,
  createOrResumeRun,
  recordProcessedSources,
  resolveRunStatus,
} from "./knowledge-generation.ts";
import { selectPendingChunks } from "./knowledge-extraction.ts";

/* ------------------------------------------------------------------ */
/* Minimal in-memory stand-in for the PostgREST client surface we use. */
/* ------------------------------------------------------------------ */

interface Row {
  id: string;
  status: string;
  request_fingerprint: string;
  processed_source_ids: string[];
  requested_count: number;
  generated_count: number;
  accepted_count: number;
  duplicate_count: number;
  rejected_count: number;
  [k: string]: unknown;
}

function fakeDb(rows: Row[]) {
  let seq = rows.length;
  const inserts: Row[] = [];

  const builder = (filters: Array<(r: Row) => boolean>) => {
    const api = {
      select: () => api,
      eq: (col: string, value: unknown) => builder([...filters, (r) => r[col] === value]),
      in: (col: string, values: unknown[]) => builder([...filters, (r) => values.includes(r[col])]),
      neq: (col: string, value: unknown) => builder([...filters, (r) => r[col] !== value]),
      is: (col: string, value: unknown) => builder([...filters, (r) => r[col] === value]),
      order: () => api,
      limit: () => api,
      maybeSingle: () => Promise.resolve({ data: rows.filter((r) => filters.every((f) => f(r)))[0] ?? null, error: null }),
      single: () => Promise.resolve({ data: rows.filter((r) => filters.every((f) => f(r)))[0] ?? null, error: null }),
      update: (patch: Record<string, unknown>) => ({
        eq: (col: string, value: unknown) => {
          for (const r of rows) if (r[col] === value) Object.assign(r, patch);
          return Promise.resolve({ data: null, error: null });
        },
      }),
      then: (resolve: (v: { data: Row[]; error: null }) => void) =>
        resolve({ data: rows.filter((r) => filters.every((f) => f(r))), error: null }),
    };
    return api;
    // deno-lint-ignore no-explicit-any
  };

  return {
    inserts,
    from: () => ({
      // deno-lint-ignore no-explicit-any
      select: (..._a: any[]) => builder([]).select(),
      eq: (col: string, value: unknown) => builder([]).eq(col, value),
      update: (patch: Record<string, unknown>) => builder([]).update(patch),
      insert: (values: Record<string, unknown>) => {
        const fingerprint = values.request_fingerprint as string;
        // Partial unique index on (request_fingerprint) WHERE status IN ('queued','processing').
        const conflict = rows.some(
          (r) => r.request_fingerprint === fingerprint && ["queued", "processing"].includes(r.status),
        );
        return {
          select: () => ({
            single: () => {
              if (conflict) {
                return Promise.resolve({ data: null, error: { message: "duplicate key value violates unique constraint" } });
              }
              const row: Row = {
                id: `run-${++seq}`,
                status: "processing",
                request_fingerprint: fingerprint,
                processed_source_ids: [],
                requested_count: (values.requested_count as number) ?? 0,
                generated_count: 0,
                accepted_count: 0,
                duplicate_count: 0,
                rejected_count: 0,
                ...values,
              };
              rows.push(row);
              inserts.push(row);
              return Promise.resolve({ data: { id: row.id }, error: null });
            },
          }),
        };
      },
    }),
    rows,
  };
}

const request = {
  generationType: "questions" as const,
  scope: { exam_category_id: "exam-1", chapter_id: "chap-1", concept_id: null, subject: "Physics" },
  language: "en",
  questionType: "mcq_single",
  difficulty: "medium",
  requestedCount: 10,
  model: "openai/gpt-5.6-sol",
  promptVersion: "question-generation-test",
  userId: "admin-1",
};

/* ------------------------------ tests ------------------------------ */

Deno.test("fingerprint is stable across identical requests and changes with any scope field", () => {
  const a = buildRequestFingerprint(request);
  const b = buildRequestFingerprint({ ...request });
  assertEquals(a, b);

  const different = buildRequestFingerprint({ ...request, requestedCount: 11 });
  assert(different !== a);
  const otherScope = buildRequestFingerprint({
    ...request,
    scope: { ...request.scope, chapter_id: "chap-2" },
  });
  assert(otherScope !== a);
});

Deno.test("a duplicate submission returns the in-flight run instead of creating a second", async () => {
  const db = fakeDb([]);
  const first = await createOrResumeRun(db, request);
  assertEquals(first.reused, false);
  assertEquals(db.inserts.length, 1);

  const second = await createOrResumeRun(db, request);
  assertEquals(second.reused, true);
  assertEquals(second.id, first.id);
  // No second run row was created.
  assertEquals(db.rows.length, 1);
});

Deno.test("retrying a failed run resumes it and preserves its accounting", async () => {
  const fingerprint = buildRequestFingerprint(request);
  const original: Row = {
    id: "run-1",
    status: "failed",
    request_fingerprint: fingerprint,
    processed_source_ids: ["chunk-a", "chunk-b"],
    requested_count: 10,
    generated_count: 4,
    accepted_count: 3,
    duplicate_count: 1,
    rejected_count: 0,
    model: "openai/gpt-5.6-sol",
    prompt_version: "question-generation-test",
  };
  const db = fakeDb([original]);

  const resumed = await createOrResumeRun(db, { ...request, runId: "run-1" });
  assertEquals(resumed.resumed, true);
  assertEquals(resumed.id, "run-1");
  // Prior progress is carried forward, never reset.
  assertEquals(resumed.processed_source_ids, ["chunk-a", "chunk-b"]);
  assertEquals(resumed.accepted_count, 3);
  assertEquals(resumed.duplicate_count, 1);
  // Model and prompt metadata of the original run stay immutable.
  assertEquals(db.rows[0].model, "openai/gpt-5.6-sol");
  assertEquals(db.rows[0].prompt_version, "question-generation-test");
  assertEquals(db.rows[0].status, "processing");
  assertEquals(db.inserts.length, 0);
});

Deno.test("a completed run can never be retried", async () => {
  const db = fakeDb([{
    id: "run-1",
    status: "completed",
    request_fingerprint: "x",
    processed_source_ids: [],
    requested_count: 10,
    generated_count: 10,
    accepted_count: 10,
    duplicate_count: 0,
    rejected_count: 0,
  }]);

  let message = "";
  try {
    await createOrResumeRun(db, { ...request, runId: "run-1" });
  } catch (err) {
    message = err instanceof Error ? err.message : String(err);
  }
  assert(/cannot be retried/.test(message), message);
});

Deno.test("processed source ids are replaced with the union, never appended twice", async () => {
  const db = fakeDb([{
    id: "run-1",
    status: "processing",
    request_fingerprint: "x",
    processed_source_ids: ["chunk-a"],
    requested_count: 5,
    generated_count: 0,
    accepted_count: 0,
    duplicate_count: 0,
    rejected_count: 0,
  }]);

  await recordProcessedSources(db, "run-1", ["chunk-a", "chunk-b"]);
  await recordProcessedSources(db, "run-1", ["chunk-a", "chunk-b"]);
  assertEquals(db.rows[0].processed_source_ids, ["chunk-a", "chunk-b"]);
});

Deno.test("run status resolution is deterministic", () => {
  assertEquals(resolveRunStatus(10, 10, false), "completed");
  assertEquals(resolveRunStatus(10, 10, true), "partial");
  assertEquals(resolveRunStatus(10, 4, false), "partial");
  assertEquals(resolveRunStatus(10, 0, false), "failed");
});

/* ------------------- extraction: run / no-op / force ------------------- */

const chunks = [{ id: "c1" }, { id: "c2" }, { id: "c3" }];

Deno.test("first extraction processes every chunk", () => {
  const { pending, resumeRun } = selectPendingChunks(chunks, [], false);
  assertEquals(pending.map((c) => c.id), ["c1", "c2", "c3"]);
  assertEquals(resumeRun, null);
});

Deno.test("re-running a completed extraction is a no-op", () => {
  const history = [{ id: "r1", status: "completed", processed_chunk_ids: ["c1", "c2", "c3"] }];
  const { pending } = selectPendingChunks(chunks, history, false);
  assertEquals(pending.length, 0);
});

Deno.test("no-op spans all prior runs, not just the latest", () => {
  const history = [
    { id: "r2", status: "completed", processed_chunk_ids: ["c3"] },
    { id: "r1", status: "completed", processed_chunk_ids: ["c1", "c2"] },
  ];
  assertEquals(selectPendingChunks(chunks, history, false).pending.length, 0);
});

Deno.test("force re-extracts everything", () => {
  const history = [{ id: "r1", status: "completed", processed_chunk_ids: ["c1", "c2", "c3"] }];
  const { pending } = selectPendingChunks(chunks, history, true);
  assertEquals(pending.map((c) => c.id), ["c1", "c2", "c3"]);
});

Deno.test("an interrupted run is resumed on only its unprocessed chunks", () => {
  const history = [{ id: "r1", status: "partial", processed_chunk_ids: ["c1"] }];
  const { pending, resumeRun } = selectPendingChunks(chunks, history, false);
  assertEquals(pending.map((c) => c.id), ["c2", "c3"]);
  assertEquals(resumeRun?.id, "r1");
});

Deno.test("force still reuses an open run so source occurrences do not multiply", () => {
  const history = [{ id: "r1", status: "partial", processed_chunk_ids: ["c1"] }];
  const { pending, resumeRun } = selectPendingChunks(chunks, history, true);
  assertEquals(resumeRun?.id, "r1");
  // c1 belongs to the open run, so it is not re-processed twice inside one pass.
  assertEquals(pending.map((c) => c.id), ["c2", "c3"]);
});
