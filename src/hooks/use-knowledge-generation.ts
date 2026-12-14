import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

export interface GeneratedSource {
  id: string;
  document_id: string | null;
  chunk_id: string | null;
  page_number: number | null;
  source_excerpt: string | null;
  relevance_score: number | null;
}

export interface GeneratedQuestion {
  id: string;
  question_text: string;
  question_type: string;
  options_json: Record<string, string> | null;
  correct_answer: string | null;
  solution_markdown: string | null;
  calculation_check: string | null;
  difficulty: string | null;
  subject: string | null;
  language: string;
  origin: string;
  status: string;
  verification_status: string;
  quality_score: number | null;
  grounding_score: number | null;
  generation_confidence: number | null;
  source_document_id: string | null;
  source_chunk_ids: string[] | null;
  is_published: boolean | null;
  is_indexable: boolean | null;
  duplicate_of_id: string | null;
  duplicate_of_source_id: string | null;
  duplicate_warning: string | null;
  generation_run_id: string | null;
  created_at: string;
  knowledge_generated_question_sources: GeneratedSource[];
}

export interface ArticleSource {
  id: string;
  document_id: string | null;
  chunk_id: string | null;
  page_number: number | null;
  source_excerpt: string | null;
}

export interface GeneratedArticle {
  id: string;
  title: string;
  slug: string;
  excerpt: string | null;
  content_markdown: string;
  original_generated_content: string | null;
  seo_title: string | null;
  seo_description: string | null;
  subject: string | null;
  language: string;
  origin: string;
  status: string;
  verification_status: string;
  quality_score: number | null;
  grounding_score: number | null;
  generation_confidence: number | null;
  is_published: boolean | null;
  is_indexable: boolean | null;
  generation_run_id: string | null;
  created_at: string;
  knowledge_article_sources: ArticleSource[];
}

export interface GenerationRun {
  id: string;
  generation_type: string;
  status: string;
  model: string | null;
  requested_count: number;
  generated_count: number;
  accepted_count: number;
  duplicate_count: number;
  rejected_count: number;
  prompt_tokens: number | null;
  completion_tokens: number | null;
  error_message: string | null;
  prompt_version: string | null;
  generation_type_label?: string;
  started_at: string;
  completed_at: string | null;
}

export interface GenerationScope {
  exam_category_id?: string | null;
  chapter_id?: string | null;
  concept_id?: string | null;
  subject?: string | null;
  language?: string;
}

export interface QuestionGenerationResult {
  run_id: string;
  status: string;
  requested: number;
  generated: number;
  accepted: number;
  duplicates: number;
  rejected: number;
  model: string;
  source_chunks: number;
  errors: string[];
}

export interface ArticleGenerationResult {
  run_id: string;
  status: string;
  requested: number;
  generated: number;
  accepted: number;
  rejected: number;
  articles: Array<{ id: string; title: string; quality_score: number }>;
  model: string;
  source_chunks: number;
  errors: string[];
}

const GENERATED_QUESTION_FIELDS =
  "id, question_text, question_type, options_json, correct_answer, solution_markdown, calculation_check, difficulty, subject, language, origin, status, verification_status, quality_score, grounding_score, generation_confidence, source_document_id, source_chunk_ids, is_published, is_indexable, duplicate_of_id, duplicate_of_source_id, duplicate_warning, generation_run_id, created_at, knowledge_generated_question_sources(id, document_id, chunk_id, page_number, source_excerpt, relevance_score)";

const ARTICLE_FIELDS =
  "id, title, slug, excerpt, content_markdown, original_generated_content, seo_title, seo_description, subject, language, origin, status, verification_status, quality_score, grounding_score, generation_confidence, is_published, is_indexable, generation_run_id, created_at, knowledge_article_sources(id, document_id, chunk_id, page_number, source_excerpt)";

/** Reads the edge function's own error message out of a non-2xx response body. */
async function unwrapInvokeError(error: unknown): Promise<string> {
  const err = error as { message?: string; context?: Response };
  let detail = err?.message ?? "Request failed";
  const res = err?.context;
  if (res && typeof res.text === "function") {
    const raw = await res.text().catch(() => "");
    try {
      const parsed = JSON.parse(raw);
      if (parsed?.error) detail = `${res.status}: ${parsed.error}`;
    } catch {
      if (raw) detail = `${res.status}: ${raw.slice(0, 300)}`;
    }
  }
  return detail;
}

/**
 * The two generation functions are hosted on Deno Deploy (the Supabase edge
 * function limit for this project is reached). When the URLs are configured we
 * call them directly with the caller's Supabase session token; otherwise we
 * fall back to the Supabase edge function of the same name.
 */
const EXTERNAL_FN_URLS: Record<string, string | undefined> = {
  "knowledge-question-generate": import.meta.env.VITE_KNOWLEDGE_QUESTION_FN_URL,
  "knowledge-article-generate": import.meta.env.VITE_KNOWLEDGE_ARTICLE_FN_URL,
};

async function invokeGenerationFn<T>(name: string, body: Record<string, unknown>): Promise<T> {
  const url = EXTERNAL_FN_URLS[name];
  if (!url) {
    const { data, error } = await supabase.functions.invoke(name, { body });
    if (error) throw new Error(await unwrapInvokeError(error));
    const detail = (data as { error?: string } | null)?.error;
    if (detail) throw new Error(detail);
    return data as T;
  }

  const { data: sessionData } = await supabase.auth.getSession();
  const token = sessionData.session?.access_token;
  if (!token) throw new Error("Sign in required");

  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify(body),
  });
  const raw = await res.text();
  let parsed: unknown = null;
  try {
    parsed = raw ? JSON.parse(raw) : null;
  } catch {
    if (!res.ok) throw new Error(`${res.status}: ${raw.slice(0, 300)}`);
    throw new Error("Malformed response from the generation service");
  }
  const detail = (parsed as { error?: string } | null)?.error;
  if (!res.ok) throw new Error(`${res.status}: ${detail ?? raw.slice(0, 300)}`);
  if (detail) throw new Error(detail);
  return parsed as T;
}



/** Admin-only AI generation layer over approved knowledge. Nothing here publishes. */
export function useKnowledgeGeneration() {
  const [generatedQuestions, setGeneratedQuestions] = useState<GeneratedQuestion[]>([]);
  const [articles, setArticles] = useState<GeneratedArticle[]>([]);
  const [runs, setRuns] = useState<GenerationRun[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    setLoading(true);
    const [qRes, aRes, rRes] = await Promise.all([
      supabase
        .from("knowledge_generated_questions")
        .select(GENERATED_QUESTION_FIELDS)
        .in("status", ["needs_review", "generated", "duplicate"])
        .order("created_at", { ascending: false })
        .limit(200),
      supabase
        .from("knowledge_articles")
        .select(ARTICLE_FIELDS)
        .in("status", ["needs_review", "generated"])
        .order("created_at", { ascending: false })
        .limit(50),
      supabase
        .from("knowledge_generation_runs")
        .select(
          "id, generation_type, status, model, requested_count, generated_count, accepted_count, duplicate_count, rejected_count, prompt_tokens, completion_tokens, error_message, prompt_version, started_at, completed_at",
        )
        .order("started_at", { ascending: false })
        .limit(20),
    ]);

    setGeneratedQuestions((qRes.data as unknown as GeneratedQuestion[]) || []);
    setArticles((aRes.data as unknown as GeneratedArticle[]) || []);
    setRuns((rRes.data as unknown as GenerationRun[]) || []);
    setLoading(false);
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const generateQuestions = useCallback(
    async (
      input: GenerationScope & { question_type: string; difficulty: string; count: number },
    ): Promise<QuestionGenerationResult> => {
      setBusy(true);
      try {
        const data = await invokeGenerationFn<QuestionGenerationResult>(
          "knowledge-question-generate",
          input as unknown as Record<string, unknown>,
        );
        await refresh();
        return data;

      } finally {
        setBusy(false);
      }
    },
    [refresh],
  );

  const generateArticle = useCallback(
    async (input: GenerationScope & { length: string; count?: number }): Promise<ArticleGenerationResult> => {
      setBusy(true);
      try {
        const data = await invokeGenerationFn<ArticleGenerationResult>(
          "knowledge-article-generate",
          input as unknown as Record<string, unknown>,
        );
        await refresh();
        return data;

      } finally {
        setBusy(false);
      }
    },
    [refresh],
  );

  /** Approval sets review state only — never published / indexable. */
  const decideGeneratedQuestion = useCallback(
    async (id: string, decision: "approve" | "reject" | "duplicate", duplicateOfId?: string | null) => {
      const patch =
        decision === "approve"
          ? { status: "approved", verification_status: "verified" }
          : decision === "reject"
            ? { status: "rejected", verification_status: "unverified" }
            : { status: "duplicate", verification_status: "unverified", duplicate_of_id: duplicateOfId ?? null };
      const { error } = await supabase.from("knowledge_generated_questions").update(patch).eq("id", id);
      if (error) throw new Error(error.message);
      await refresh();
    },
    [refresh],
  );

  /** Edits keep provenance, run link and original_generated_content untouched. */
  const saveGeneratedQuestion = useCallback(
    async (id: string, patch: Partial<GeneratedQuestion>) => {
      const { error } = await supabase
        .from("knowledge_generated_questions")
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

  const decideArticle = useCallback(
    async (id: string, decision: "approve" | "reject") => {
      const patch =
        decision === "approve"
          ? { status: "approved", verification_status: "verified" }
          : { status: "rejected", verification_status: "unverified" };
      const { error } = await supabase.from("knowledge_articles").update(patch).eq("id", id);
      if (error) throw new Error(error.message);
      await refresh();
    },
    [refresh],
  );

  const saveArticle = useCallback(
    async (id: string, patch: Partial<GeneratedArticle>) => {
      const { error } = await supabase
        .from("knowledge_articles")
        .update({
          title: patch.title,
          excerpt: patch.excerpt,
          content_markdown: patch.content_markdown,
          seo_title: patch.seo_title,
          seo_description: patch.seo_description,
        })
        .eq("id", id);
      if (error) throw new Error(error.message);
      await refresh();
    },
    [refresh],
  );

  /** Reads one run's live progress. The DB run is the source of truth. */
  const pollRun = useCallback(async (runId: string): Promise<GenerationRun | null> => {
    const { data } = await supabase
      .from("knowledge_generation_runs")
      .select(
        "id, generation_type, status, model, requested_count, generated_count, accepted_count, duplicate_count, rejected_count, prompt_tokens, completion_tokens, error_message, prompt_version, started_at, completed_at",
      )
      .eq("id", runId)
      .maybeSingle();
    const run = (data as unknown as GenerationRun) ?? null;
    if (run) setRuns((prev) => prev.map((r) => (r.id === run.id ? run : r)));
    return run;
  }, []);

  /**
   * Retries a partial/failed run. Only the run id travels to the server; the
   * function resumes from its own recorded progress.
   */
  const retryRun = useCallback(
    async (run: GenerationRun, input: Record<string, unknown>) => {
      setBusy(true);
      try {
        const fn = run.generation_type === "article" ? "knowledge-article-generate" : "knowledge-question-generate";
        const data = await invokeGenerationFn<QuestionGenerationResult | ArticleGenerationResult>(fn, {
          ...input,
          run_id: run.id,
        });
        await refresh();
        return data;

      } finally {
        setBusy(false);
      }
    },
    [refresh],
  );

  /** Regeneration always creates a new candidate — approved records are never overwritten. */
  const regenerateArticle = useCallback(
    async (article: GeneratedArticle, length = "medium") =>
      generateArticle({
        subject: article.subject,
        language: article.language,
        length,
        count: 1,
      }),
    [generateArticle],
  );

  return {
    generatedQuestions,
    articles,
    runs,
    loading,
    busy,
    refresh,
    generateQuestions,
    generateArticle,
    decideGeneratedQuestion,
    saveGeneratedQuestion,
    decideArticle,
    saveArticle,
    pollRun,
    retryRun,
    regenerateArticle,
  };
}
