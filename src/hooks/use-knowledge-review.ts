import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

export interface ReviewSource {
  id: string;
  document_id: string;
  page_number: number | null;
  chunk_id: string | null;
  source_excerpt: string | null;
  extraction_confidence: number | null;
}

export interface ReviewQuestion {
  id: string;
  question_text: string;
  question_type: string;
  options_json: Record<string, string> | null;
  correct_answer: string | null;
  solution_markdown: string | null;
  difficulty: string | null;
  exam_year: number | null;
  subject: string | null;
  chapter_id: string | null;
  concept_id: string | null;
  status: string;
  verification_status: string;
  quality_score: number | null;
  origin: string;
  duplicate_of_id: string | null;
  created_at: string;
  knowledge_question_sources: ReviewSource[];
}

export interface ReviewConcept {
  id: string;
  name: string;
  kind: string;
  description_markdown: string | null;
  latex: string | null;
  subject: string | null;
  status: string;
  verification_status: string;
  source_page: number | null;
  source_excerpt: string | null;
  source_document_id: string | null;
  created_at: string;
}

export interface ExtractionRun {
  id: string;
  document_id: string;
  status: string;
  model: string | null;
  total_chunks: number;
  processed_chunks: number;
  concepts_extracted: number;
  questions_extracted: number;
  duplicates_detected: number;
  invalid_items: number;
  error_message: string | null;
  started_at: string;
  completed_at: string | null;
}

const QUESTION_FIELDS =
  "id, question_text, question_type, options_json, correct_answer, solution_markdown, difficulty, exam_year, subject, chapter_id, concept_id, status, verification_status, quality_score, origin, duplicate_of_id, created_at, knowledge_question_sources(id, document_id, page_number, chunk_id, source_excerpt, extraction_confidence)";

const CONCEPT_FIELDS =
  "id, name, kind, description_markdown, latex, subject, status, verification_status, source_page, source_excerpt, source_document_id, created_at";

/** Admin-only review queue over extracted, unpublished knowledge items. */
export function useKnowledgeReview(documentId?: string | null) {
  const [questions, setQuestions] = useState<ReviewQuestion[]>([]);
  const [concepts, setConcepts] = useState<ReviewConcept[]>([]);
  const [runs, setRuns] = useState<ExtractionRun[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    setLoading(true);

    let q = supabase
      .from("knowledge_questions")
      .select(QUESTION_FIELDS)
      .in("status", ["needs_review", "extracted", "normalized"])
      .order("quality_score", { ascending: false })
      .limit(200);

    let c = supabase
      .from("knowledge_concepts")
      .select(CONCEPT_FIELDS)
      .in("status", ["needs_review", "extracted", "normalized"])
      .order("created_at", { ascending: false })
      .limit(200);

    let r = supabase
      .from("knowledge_extraction_runs")
      .select(
        "id, document_id, status, model, total_chunks, processed_chunks, concepts_extracted, questions_extracted, duplicates_detected, invalid_items, error_message, started_at, completed_at",
      )
      .order("started_at", { ascending: false })
      .limit(20);

    if (documentId) {
      c = c.eq("source_document_id", documentId);
      r = r.eq("document_id", documentId);
    }

    const [qRes, cRes, rRes] = await Promise.all([q, c, r]);

    let rows = (qRes.data as unknown as ReviewQuestion[]) || [];
    if (documentId) {
      rows = rows.filter((row) => row.knowledge_question_sources?.some((s) => s.document_id === documentId));
    }

    setQuestions(rows);
    setConcepts((cRes.data as unknown as ReviewConcept[]) || []);
    setRuns((rRes.data as unknown as ExtractionRun[]) || []);
    setLoading(false);
  }, [documentId]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  /** Runs source-grounded extraction for one admin corpus document. */
  const runExtraction = useCallback(
    async (docId: string) => {
      setBusy(true);
      try {
        const { data, error } = await supabase.functions.invoke("corpus-extract", {
          body: { document_id: docId },
        });

        if (error) {
          // supabase-js hides the function's own message behind a generic
          // "Edge Function returned a non-2xx status code" — read the body.
          let detail = error.message;
          const res = (error as { context?: Response }).context;
          if (res && typeof res.text === "function") {
            const raw = await res.text().catch(() => "");
            try {
              const parsed = JSON.parse(raw);
              if (parsed?.error) detail = `${res.status}: ${parsed.error}`;
            } catch {
              if (raw) detail = `${res.status}: ${raw.slice(0, 300)}`;
            }
          }
          throw new Error(detail);
        }

        const detail = (data as { error?: string } | null)?.error;
        if (detail) throw new Error(detail);

        await refresh();
        return data as {
          status: string;
          processed_chunks: number;
          total_chunks: number;
          concepts_extracted: number;
          questions_extracted: number;
          duplicates_detected: number;
          invalid_items: number;
        };
      } finally {
        setBusy(false);
      }
    },
    [refresh],
  );


  /** Edits preserve provenance: origin stays 'source', source rows are untouched. */
  const saveQuestion = useCallback(
    async (id: string, patch: Partial<ReviewQuestion>) => {
      const { error } = await supabase
        .from("knowledge_questions")
        .update({
          question_text: patch.question_text,
          options_json: patch.options_json,
          correct_answer: patch.correct_answer,
          solution_markdown: patch.solution_markdown,
          difficulty: patch.difficulty,
        })
        .eq("id", id);
      if (error) throw new Error(error.message);
      await refresh();
    },
    [refresh],
  );

  const decideQuestion = useCallback(
    async (id: string, decision: "approve" | "reject" | "duplicate", duplicateOfId?: string | null) => {
      const patch =
        decision === "approve"
          ? { status: "approved", verification_status: "verified" }
          : decision === "reject"
            ? { status: "rejected", verification_status: "unverified" }
            : { status: "duplicate", verification_status: "unverified", duplicate_of_id: duplicateOfId ?? null };

      const { error } = await supabase.from("knowledge_questions").update(patch).eq("id", id);
      if (error) throw new Error(error.message);
      await refresh();
    },
    [refresh],
  );

  const decideConcept = useCallback(
    async (id: string, decision: "approve" | "reject") => {
      const patch =
        decision === "approve"
          ? { status: "approved", verification_status: "verified" }
          : { status: "rejected", verification_status: "unverified" };
      const { error } = await supabase.from("knowledge_concepts").update(patch).eq("id", id);
      if (error) throw new Error(error.message);
      await refresh();
    },
    [refresh],
  );

  const saveConcept = useCallback(
    async (id: string, patch: Partial<ReviewConcept>) => {
      const { error } = await supabase
        .from("knowledge_concepts")
        .update({
          name: patch.name,
          description_markdown: patch.description_markdown,
          latex: patch.latex,
        })
        .eq("id", id);
      if (error) throw new Error(error.message);
      await refresh();
    },
    [refresh],
  );

  return {
    questions,
    concepts,
    runs,
    loading,
    busy,
    refresh,
    runExtraction,
    saveQuestion,
    decideQuestion,
    saveConcept,
    decideConcept,
  };
}
