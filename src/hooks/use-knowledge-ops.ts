import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

/**
 * Read-only operations view of the knowledge pipeline. Every number comes from a
 * live count query — nothing is cached or derived client-side, so the panel can
 * be trusted as a health signal. This hook never writes.
 */

export interface StageCount {
  key: string;
  count: number;
}

export interface KnowledgeOpsSnapshot {
  documents: StageCount[];
  extractionRuns: StageCount[];
  generationRuns: StageCount[];
  concepts: StageCount[];
  questions: StageCount[];
  published: { concepts: number; questions: number; articles: number };
  integrity: { label: string; count: number; ok: boolean }[];
  staleRuns: number;
  fetchedAt: string;
}

/** The generated Supabase types don't cover these knowledge tables, so query loosely. */
const db = supabase as unknown as {
  from: (table: string) => any;
};

async function countBy(table: string, column: string, values: string[]): Promise<StageCount[]> {
  const results = await Promise.all(
    values.map(async (value) => {
      const { count } = await db
        .from(table)
        .select("id", { count: "exact", head: true })
        .eq(column, value);
      return { key: value, count: (count as number | null) ?? 0 };
    }),
  );
  return results;
}

async function countWhere(build: () => Promise<{ count: number | null }>) {
  const { count } = await build();
  return count ?? 0;
}

export function useKnowledgeOps() {
  const [snapshot, setSnapshot] = useState<KnowledgeOpsSnapshot | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const staleCutoff = new Date(Date.now() - 30 * 60 * 1000).toISOString();

      const [
        documents,
        extractionRuns,
        generationRuns,
        concepts,
        questions,
        publishedConcepts,
        publishedQuestions,
        publishedArticles,
        orphanQuestionSources,
        publishedUnverifiedConcepts,
        publishedUnverifiedQuestions,
        publishedDuplicateQuestions,
        candidatesIndexable,
        staleRuns,
      ] = await Promise.all([
        countBy("user_pdf_documents", "processing_stage", [
          "registered",
          "extracting",
          "chunking",
          "awaiting_embedding",
          "embedding",
          "completed",
          "failed",
        ]),
        countBy("knowledge_extraction_runs", "status", ["queued", "processing", "partial", "completed", "failed"]),
        countBy("knowledge_generation_runs", "status", ["queued", "processing", "partial", "completed", "failed"]),
        countBy("knowledge_concepts", "status", ["needs_review", "approved", "published", "rejected", "duplicate"]),
        countBy("knowledge_questions", "status", ["needs_review", "approved", "published", "rejected", "duplicate"]),
        countWhere(() =>
          db.from("knowledge_concepts").select("id", { count: "exact", head: true }).eq("is_published", true),
        ),
        countWhere(() =>
          db.from("knowledge_questions").select("id", { count: "exact", head: true }).eq("is_indexable", true),
        ),
        countWhere(() =>
          db.from("knowledge_articles").select("id", { count: "exact", head: true }).eq("is_published", true),
        ),
        countWhere(() =>
          db.from("knowledge_question_sources").select("id", { count: "exact", head: true }).is("question_id", null),
        ),
        countWhere(() =>
          db
            .from("knowledge_concepts")
            .select("id", { count: "exact", head: true })
            .eq("is_published", true)
            .neq("verification_status", "verified"),
        ),
        countWhere(() =>
          db
            .from("knowledge_questions")
            .select("id", { count: "exact", head: true })
            .eq("is_indexable", true)
            .neq("verification_status", "verified"),
        ),
        countWhere(() =>
          db
            .from("knowledge_questions")
            .select("id", { count: "exact", head: true })
            .eq("is_indexable", true)
            .not("duplicate_of_id", "is", null),
        ),
        countWhere(() =>
          db
            .from("knowledge_generated_questions")
            .select("id", { count: "exact", head: true })
            .eq("status", "published"),
        ),
        countWhere(() =>
          db
            .from("knowledge_generation_runs")
            .select("id", { count: "exact", head: true })
            .in("status", ["queued", "processing"])
            .lt("created_at", staleCutoff),
        ),
      ]);

      setSnapshot({
        documents,
        extractionRuns,
        generationRuns,
        concepts,
        questions,
        published: {
          concepts: publishedConcepts,
          questions: publishedQuestions,
          articles: publishedArticles,
        },
        integrity: [
          { label: "Orphan question sources", count: orphanQuestionSources, ok: orphanQuestionSources === 0 },
          { label: "Published but unverified concepts", count: publishedUnverifiedConcepts, ok: publishedUnverifiedConcepts === 0 },
          { label: "Indexable but unverified questions", count: publishedUnverifiedQuestions, ok: publishedUnverifiedQuestions === 0 },
          { label: "Indexable duplicates", count: publishedDuplicateQuestions, ok: publishedDuplicateQuestions === 0 },
          { label: "Candidates marked published", count: candidatesIndexable, ok: candidatesIndexable === 0 },
        ],
        staleRuns,
        fetchedAt: new Date().toISOString(),
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load operations snapshot");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  return { snapshot, loading, error, refresh };
}
