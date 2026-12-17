import { assertEquals, assert } from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  classifyArticleDuplicate,
  evaluateGeneratedArticle,
  evaluateGeneratedQuestion,
  reconcileCounters,
} from "./knowledge-generation-evaluation.ts";

const CHUNK_ID = "11111111-1111-1111-1111-111111111111";
const SOURCE =
  "Angular velocity ω relates to linear velocity by v = rω. Torque τ equals I times angular acceleration. The moment of inertia of a disc is 0.5MR^2 and the measured value was 42.5 units.";

function questionCtx() {
  return {
    chunkIds: new Set([CHUNK_ID]),
    conceptNames: new Set(["rotational motion"]),
    chunkTexts: [SOURCE],
    validChunkIds: [CHUNK_ID],
  };
}

function goodQuestion() {
  return {
    question_text: "A disc rotates with angular velocity ω. What is the linear velocity at radius r?",
    question_type: "mcq_single",
    options: { A: "v = rω", B: "v = ω/r", C: "v = r/ω", D: "v = r + ω" },
    correct_answer: "A",
    explanation: "For rigid body rotation, v = rω follows directly from the definition of angular velocity.",
    difficulty: "medium",
    concept_name: "Rotational Motion",
    source_chunk_ids: [CHUNK_ID],
    source_excerpt: "Angular velocity ω relates to linear velocity by v = rω.",
    confidence: 0.8,
  } as never;
}

Deno.test("accepts a grounded, well-formed MCQ", () => {
  const r = evaluateGeneratedQuestion(goodQuestion(), questionCtx());
  assert(r.valid, `expected valid, issues: ${r.issues.join(",")}`);
  assert(r.quality_score > 0);
  assert(["high", "review", "low"].includes(r.tier), `unexpected tier: ${r.tier}`);
});

Deno.test("rejects an MCQ whose correct answer is not among the options", () => {
  const q = { ...(goodQuestion() as Record<string, unknown>), correct_answer: "E" };
  const r = evaluateGeneratedQuestion(q as never, questionCtx());
  assertEquals(r.valid, false);
  assert(r.issues.length > 0);
});

Deno.test("rejects a question with no valid provenance", () => {
  const r = evaluateGeneratedQuestion(goodQuestion(), {
    ...questionCtx(),
    validChunkIds: [],
    chunkTexts: [],
  });
  assertEquals(r.valid, false);
});

Deno.test("warns on numbers absent from the cited source", () => {
  const q = {
    ...(goodQuestion() as Record<string, unknown>),
    question_text: "A disc rotates at 987.6 rad/s. What is the linear velocity at radius r?",
  };
  const r = evaluateGeneratedQuestion(q as never, questionCtx());
  assert(r.warnings.some((w) => w.startsWith("unsupported_numeric_values")));
});

Deno.test("rejects an article containing placeholder text", () => {
  const article = {
    title: "Rotational Motion",
    excerpt: "Overview of rotational motion.",
    content_markdown: "## Intro\nLorem ipsum dolor sit amet. TODO: finish this section.",
    seo_title: "Rotational Motion",
    seo_description: "Rotational motion basics.",
    source_chunk_ids: [CHUNK_ID],
    confidence: 0.7,
  } as never;
  const r = evaluateGeneratedArticle(article, {
    chunkIds: new Set([CHUNK_ID]),
    chunkTexts: [SOURCE],
    validChunkIds: [CHUNK_ID],
    documentIds: ["22222222-2222-2222-2222-222222222222"],
  });
  assertEquals(r.valid, false);
});

Deno.test("classifies an identical title as an exact duplicate", () => {
  const res = classifyArticleDuplicate(
    { title: "Rotational Motion", slug: "a", content_markdown: "body", concept_id: null },
    [{ id: "x", title: "rotational  motion", slug: "b", content_markdown: "body", concept_id: null }],
  );
  assertEquals(res.decision, "exact_duplicate");
  assertEquals(res.matchId, "x");
});

Deno.test("reconcileCounters flags a mismatch", () => {
  assertEquals(reconcileCounters({ generated: 5, accepted: 3, rejected: 1, duplicates: 1 }).ok, true);
  assertEquals(reconcileCounters({ generated: 5, accepted: 1, rejected: 1, duplicates: 1 }).ok, false);
});
