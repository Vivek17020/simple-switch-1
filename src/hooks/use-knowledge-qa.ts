import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import {
  runArticleQa,
  runQuestionQa,
  type QaResult,
} from "@/lib/knowledge-qa";

export type QaContentType = "generated_question" | "article";

export interface QaSourceRow {
  id: string;
  document_id: string | null;
  chunk_id: string | null;
  concept_id: string | null;
  page_number: number | null;
  source_excerpt: string | null;
  relevance_score?: number | null;
}

export interface QaQuestionRow {
  id: string;
  question_text: string;
  question_type: string;
  options_json: Record<string, string> | null;
  correct_answer: string | null;
  solution_markdown: string | null;
  difficulty: string | null;
  language: string;
  subject: string | null;
  chapter_id: string | null;
  concept_id: string | null;
  exam_category_id: string | null;
  origin: string;
  status: string;
  verification_status: string;
  publication_status: string;
  quality_score: number | null;
  qa_score: number | null;
  qa_issues: unknown;
  quality_tier: string | null;
  grounding_score: number | null;
  generation_confidence: number | null;
  duplicate_warning: string | null;
  duplicate_of_id: string | null;
  duplicate_of_source_id: string | null;
  generation_run_id: string | null;
  created_at: string;
  knowledge_generated_question_sources: QaSourceRow[];
}

export interface QaArticleRow {
  id: string;
  title: string;
  slug: string;
  excerpt: string | null;
  content_markdown: string;
  original_generated_content: string | null;
  seo_title: string | null;
  seo_description: string | null;
  language: string;
  subject: string | null;
  chapter_id: string | null;
  concept_id: string | null;
  exam_category_id: string | null;
  origin: string;
  status: string;
  verification_status: string;
  publication_status: string;
  quality_score: number | null;
  qa_score: number | null;
  qa_issues: unknown;
  quality_tier: string | null;
  grounding_score: number | null;
  generation_confidence: number | null;
  generation_run_id: string | null;
  created_at: string;
  knowledge_article_sources: QaSourceRow[];
}

export interface QaQueueItem {
  contentType: QaContentType;
  id: string;
  title: string;
  createdAt: string;
  status: string;
  verificationStatus: string;
  publicationStatus: string;
  qualityScore: number | null;
  qualityTier: string | null;
  groundingScore: number | null;
  generationConfidence: number | null;
  qaIssues: { severity?: string; code?: string }[];
  subject: string | null;
  language: string;
  difficulty: string | null;
  generationRunId: string | null;
  qa: QaResult;
  question?: QaQuestionRow;
  article?: QaArticleRow;
}

export interface QaFilters {
  contentType: "all" | QaContentType;
  status: string;
  verificationStatus: string;
  publicationStatus: string;
  subject: string;
  difficulty: string;
  language: string;
  generationRunId: string;
  minQuality: number;
  createdAfter: string;
  search: string;
}

export const DEFAULT_QA_FILTERS: QaFilters = {
  contentType: "all",
  status: "all",
  verificationStatus: "all",
  publicationStatus: "all",
  subject: "all",
  difficulty: "all",
  language: "all",
  generationRunId: "all",
  minQuality: 0,
  createdAfter: "",
  search: "",
};

export interface QaMetrics {
  pendingReview: number;
  approved: number;
  rejected: number;
  duplicates: number;
  publicationReady: number;
  lowQuality: number;
  verificationRequired: number;
  questionsGenerated: number;
  articlesGenerated: number;
  runs: number;
  averageQuality: number | null;
  tierHigh: number;
  tierReview: number;
  tierLow: number;
  averageGrounding: number | null;
}

export interface GenerationRunRow {
  id: string;
  generation_type: string;
  status: string;
  model: string | null;
  subject: string | null;
  language: string;
  difficulty: string | null;
  question_type: string | null;
  requested_count: number;
  generated_count: number;
  accepted_count: number;
  rejected_count: number;
  duplicate_count: number;
  prompt_tokens: number | null;
  completion_tokens: number | null;
  error_message: string | null;
  started_at: string;
  completed_at: string | null;
  created_by: string | null;
}

export interface RevisionRow {
  id: string;
  content_type: string;
  content_id: string;
  revision_number: number;
  previous_content: unknown;
  new_content: unknown;
  changed_by: string | null;
  change_reason: string | null;
  created_at: string;
}

export interface QaReviewRow {
  id: string;
  content_type: string;
  content_id: string;
  checklist: Record<string, boolean>;
  reviewer_notes: string | null;
  reviewed_by: string | null;
  reviewed_at: string;
}

const QUESTION_FIELDS =
  "id, question_text, question_type, options_json, correct_answer, solution_markdown, difficulty, language, subject, chapter_id, concept_id, exam_category_id, origin, status, verification_status, publication_status, quality_score, qa_score, qa_issues, quality_tier, grounding_score, generation_confidence, duplicate_warning, duplicate_of_id, duplicate_of_source_id, generation_run_id, created_at, knowledge_generated_question_sources(id, document_id, chunk_id, concept_id, page_number, source_excerpt, relevance_score)";

const ARTICLE_FIELDS =
  "id, title, slug, excerpt, content_markdown, original_generated_content, seo_title, seo_description, language, subject, chapter_id, concept_id, exam_category_id, origin, status, verification_status, publication_status, quality_score, qa_score, qa_issues, quality_tier, grounding_score, generation_confidence, generation_run_id, created_at, knowledge_article_sources(id, document_id, chunk_id, concept_id, page_number, source_excerpt)";

const RUN_FIELDS =
  "id, generation_type, status, model, subject, language, difficulty, question_type, requested_count, generated_count, accepted_count, rejected_count, duplicate_count, prompt_tokens, completion_tokens, error_message, started_at, completed_at, created_by";

/** qa_issues is stored as jsonb; read it defensively for display only. */
function parseQaIssues(value: unknown): { severity?: string; code?: string }[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((entry) => {
      if (typeof entry === "string") return { severity: "error", code: entry };
      if (entry && typeof entry === "object") {
        const rec = entry as Record<string, unknown>;
        return {
          severity: typeof rec.severity === "string" ? rec.severity : undefined,
          code: typeof rec.code === "string" ? rec.code : undefined,
        };
      }
      return null;
    })
    .filter((e) => Boolean(e && e.code)) as { severity?: string; code?: string }[];
}

function questionItem(q: QaQuestionRow): QaQueueItem {
  const qa = runQuestionQa({
    ...q,
    sources: q.knowledge_generated_question_sources ?? [],
  });
  return {
    contentType: "generated_question",
    id: q.id,
    title: q.question_text,
    createdAt: q.created_at,
    status: q.status,
    verificationStatus: q.verification_status,
    publicationStatus: q.publication_status,
    qualityScore: q.quality_score,
    qualityTier: q.quality_tier,
    groundingScore: q.grounding_score,
    generationConfidence: q.generation_confidence,
    qaIssues: parseQaIssues(q.qa_issues),
    subject: q.subject,
    language: q.language,
    difficulty: q.difficulty,
    generationRunId: q.generation_run_id,
    qa,
    question: q,
  };
}

function articleItem(a: QaArticleRow): QaQueueItem {
  const qa = runArticleQa({ ...a, sources: a.knowledge_article_sources ?? [] });
  return {
    contentType: "article",
    id: a.id,
    title: a.title,
    createdAt: a.created_at,
    status: a.status,
    verificationStatus: a.verification_status,
    publicationStatus: a.publication_status,
    qualityScore: a.quality_score,
    qualityTier: a.quality_tier,
    groundingScore: a.grounding_score,
    generationConfidence: a.generation_confidence,
    qaIssues: parseQaIssues(a.qa_issues),
    subject: a.subject,
    language: a.language,
    difficulty: null,
    generationRunId: a.generation_run_id,
    qa,
    article: a,
  };
}

const TABLE: Record<QaContentType, "knowledge_generated_questions" | "knowledge_articles"> = {
  generated_question: "knowledge_generated_questions",
  article: "knowledge_articles",
};

/** Admin-only Knowledge QA queue, metrics, decisions and revision writes. */
export function useKnowledgeQa() {
  const [questions, setQuestions] = useState<QaQuestionRow[]>([]);
  const [articles, setArticles] = useState<QaArticleRow[]>([]);
  const [runs, setRuns] = useState<GenerationRunRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [filters, setFilters] = useState<QaFilters>(DEFAULT_QA_FILTERS);

  const refresh = useCallback(async () => {
    setLoading(true);
    const [qRes, aRes, rRes] = await Promise.all([
      supabase
        .from("knowledge_generated_questions")
        .select(QUESTION_FIELDS)
        .eq("origin", "ai_derived")
        .order("created_at", { ascending: false })
        .limit(500),
      supabase
        .from("knowledge_articles")
        .select(ARTICLE_FIELDS)
        .order("created_at", { ascending: false })
        .limit(500),
      supabase
        .from("knowledge_generation_runs")
        .select(RUN_FIELDS)
        .order("started_at", { ascending: false })
        .limit(50),
    ]);

    setQuestions((qRes.data as unknown as QaQuestionRow[]) || []);
    setArticles((aRes.data as unknown as QaArticleRow[]) || []);
    setRuns((rRes.data as unknown as GenerationRunRow[]) || []);
    setLoading(false);
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const allItems = useMemo(
    () => [...questions.map(questionItem), ...articles.map(articleItem)],
    [questions, articles],
  );

  const items = useMemo(() => {
    return allItems.filter((item) => {
      if (filters.contentType !== "all" && item.contentType !== filters.contentType) return false;
      if (filters.status !== "all" && item.status !== filters.status) return false;
      if (filters.verificationStatus !== "all" && item.verificationStatus !== filters.verificationStatus) return false;
      if (filters.publicationStatus !== "all" && item.publicationStatus !== filters.publicationStatus) return false;
      if (filters.subject !== "all" && (item.subject ?? "") !== filters.subject) return false;
      if (filters.difficulty !== "all" && (item.difficulty ?? "") !== filters.difficulty) return false;
      if (filters.language !== "all" && item.language !== filters.language) return false;
      if (filters.generationRunId !== "all" && (item.generationRunId ?? "") !== filters.generationRunId) return false;
      if (filters.minQuality > 0 && (item.qualityScore ?? 0) * 100 < filters.minQuality) return false;
      if (filters.createdAfter && item.createdAt < filters.createdAfter) return false;
      if (filters.search && !item.title.toLowerCase().includes(filters.search.toLowerCase())) return false;
      return true;
    });
  }, [allItems, filters]);

  const metrics: QaMetrics = useMemo(() => {
    const quality = allItems.map((i) => i.qualityScore).filter((v): v is number => typeof v === "number");
    const grounding = allItems.map((i) => i.groundingScore).filter((v): v is number => typeof v === "number");
    const tier = (name: string) => allItems.filter((i) => i.qualityTier === name).length;
    return {
      tierHigh: tier("high"),
      tierReview: tier("review"),
      tierLow: tier("low"),
      averageGrounding: grounding.length ? grounding.reduce((a, b) => a + b, 0) / grounding.length : null,
      pendingReview: allItems.filter((i) => ["needs_review", "generated"].includes(i.status)).length,
      approved: allItems.filter((i) => i.status === "approved").length,
      rejected: allItems.filter((i) => i.status === "rejected").length,
      duplicates: allItems.filter((i) => i.status === "duplicate").length,
      publicationReady: allItems.filter((i) => i.publicationStatus === "ready").length,
      lowQuality: allItems.filter((i) => i.qa.score < 60).length,
      verificationRequired: allItems.filter((i) => i.verificationStatus !== "verified").length,
      questionsGenerated: questions.length,
      articlesGenerated: articles.length,
      runs: runs.length,
      averageQuality: quality.length ? quality.reduce((a, b) => a + b, 0) / quality.length : null,
    };
  }, [allItems, questions.length, articles.length, runs.length]);

  const facets = useMemo(() => {
    const uniq = (values: (string | null)[]) =>
      Array.from(new Set(values.filter((v): v is string => Boolean(v)))).sort();
    return {
      subjects: uniq(allItems.map((i) => i.subject)),
      languages: uniq(allItems.map((i) => i.language)),
      difficulties: uniq(allItems.map((i) => i.difficulty)),
      runs,
    };
  }, [allItems, runs]);

  const writeRevision = useCallback(
    async (
      contentType: QaContentType,
      contentId: string,
      previous: unknown,
      next: unknown,
      reason: string,
    ) => {
      const { data: last } = await supabase
        .from("knowledge_content_revisions")
        .select("revision_number")
        .eq("content_type", contentType)
        .eq("content_id", contentId)
        .order("revision_number", { ascending: false })
        .limit(1)
        .maybeSingle();

      const { data: auth } = await supabase.auth.getUser();

      await supabase.from("knowledge_content_revisions").insert({
        content_type: contentType,
        content_id: contentId,
        revision_number: ((last?.revision_number as number | undefined) ?? 0) + 1,
        previous_content: previous as never,
        new_content: next as never,
        change_reason: reason,
        changed_by: auth.user?.id ?? null,
      });
    },
    [],
  );

  /** Edits never touch origin, generation_run_id, provenance or the original AI output. */
  const saveQuestion = useCallback(
    async (id: string, patch: Partial<QaQuestionRow>, reason = "Admin edit") => {
      const current = questions.find((q) => q.id === id);
      setBusy(true);
      try {
        const update = {
          question_text: patch.question_text,
          options_json: patch.options_json as never,
          correct_answer: patch.correct_answer,
          solution_markdown: patch.solution_markdown,
          difficulty: patch.difficulty,
        };
        const { error } = await supabase.from("knowledge_generated_questions").update(update).eq("id", id);
        if (error) throw new Error(error.message);
        await writeRevision("generated_question", id, current ?? null, { ...current, ...update }, reason);
        await refresh();
      } finally {
        setBusy(false);
      }
    },
    [questions, refresh, writeRevision],
  );

  const saveArticle = useCallback(
    async (id: string, patch: Partial<QaArticleRow>, reason = "Admin edit") => {
      const current = articles.find((a) => a.id === id);
      setBusy(true);
      try {
        const update = {
          title: patch.title,
          excerpt: patch.excerpt,
          content_markdown: patch.content_markdown,
          seo_title: patch.seo_title,
          seo_description: patch.seo_description,
        };
        const { error } = await supabase.from("knowledge_articles").update(update).eq("id", id);
        if (error) throw new Error(error.message);
        await writeRevision("article", id, current ?? null, { ...current, ...update }, reason);
        await refresh();
      } finally {
        setBusy(false);
      }
    },
    [articles, refresh, writeRevision],
  );

  const decide = useCallback(
    async (
      contentType: QaContentType,
      id: string,
      decision: "approve" | "reject" | "duplicate" | "request_review",
      duplicateOfId?: string | null,
    ) => {
      const patch =
        decision === "approve"
          ? { status: "approved", verification_status: "verified" }
          : decision === "reject"
            ? { status: "rejected", verification_status: "unverified", publication_status: "not_ready" }
            : decision === "duplicate"
              ? {
                  status: "duplicate",
                  verification_status: "unverified",
                  publication_status: "not_ready",
                  ...(contentType === "generated_question" ? { duplicate_of_id: duplicateOfId ?? null } : {}),
                }
              : { status: "needs_review", verification_status: "unverified", publication_status: "not_ready" };

      setBusy(true);
      try {
        const { error } = await supabase.from(TABLE[contentType]).update(patch as never).eq("id", id);
        if (error) throw new Error(error.message);
      } finally {
        setBusy(false);
      }
    },
    [],
  );

  /** Marks an item publication-ready. The DB trigger is the final guard. */
  const markPublicationReady = useCallback(
    async (item: QaQueueItem) => {
      if (!item.qa.passesRequired) throw new Error("QA checks block publication readiness");
      const { data: auth } = await supabase.auth.getUser();
      const { error } = await supabase
        .from(TABLE[item.contentType])
        .update({
          publication_status: "ready",
          qa_score: item.qa.score,
          qa_issues: [...item.qa.errors, ...item.qa.warnings].map((c) => ({
            key: c.key,
            label: c.label,
            severity: c.severity,
            detail: c.detail ?? null,
          })) as never,
          publication_ready_at: new Date().toISOString(),
          publication_ready_by: auth.user?.id ?? null,
        } as never)
        .eq("id", item.id);
      if (error) throw new Error(error.message);
    },
    [],
  );

  const clearPublicationReady = useCallback(async (item: QaQueueItem) => {
    const { error } = await supabase
      .from(TABLE[item.contentType])
      .update({
        publication_status: "not_ready",
        publication_ready_at: null,
        publication_ready_by: null,
      } as never)
      .eq("id", item.id);
    if (error) throw new Error(error.message);
  }, []);

  const bulkAction = useCallback(
    async (
      selected: QaQueueItem[],
      action: "approve" | "reject" | "duplicate" | "request_review" | "mark_ready",
    ) => {
      setBusy(true);
      const failures: string[] = [];
      try {
        for (const item of selected) {
          try {
            if (action === "mark_ready") await markPublicationReady(item);
            else await decide(item.contentType, item.id, action);
          } catch (e) {
            failures.push(`${item.title.slice(0, 40)}: ${(e as Error).message}`);
          }
        }
        await refresh();
      } finally {
        setBusy(false);
      }
      return failures;
    },
    [decide, markPublicationReady, refresh],
  );

  const decideAndRefresh = useCallback(
    async (
      contentType: QaContentType,
      id: string,
      decision: "approve" | "reject" | "duplicate" | "request_review",
      duplicateOfId?: string | null,
    ) => {
      await decide(contentType, id, decision, duplicateOfId);
      await refresh();
    },
    [decide, refresh],
  );

  const setReady = useCallback(
    async (item: QaQueueItem) => {
      await markPublicationReady(item);
      await refresh();
    },
    [markPublicationReady, refresh],
  );

  const unsetReady = useCallback(
    async (item: QaQueueItem) => {
      await clearPublicationReady(item);
      await refresh();
    },
    [clearPublicationReady, refresh],
  );

  const loadRevisions = useCallback(async (contentType: QaContentType, contentId: string) => {
    const { data } = await supabase
      .from("knowledge_content_revisions")
      .select("id, content_type, content_id, revision_number, previous_content, new_content, changed_by, change_reason, created_at")
      .eq("content_type", contentType)
      .eq("content_id", contentId)
      .order("revision_number", { ascending: false });
    return (data as unknown as RevisionRow[]) || [];
  }, []);

  const loadQaReview = useCallback(async (contentType: QaContentType, contentId: string) => {
    const { data } = await supabase
      .from("knowledge_qa_reviews")
      .select("id, content_type, content_id, checklist, reviewer_notes, reviewed_by, reviewed_at")
      .eq("content_type", contentType)
      .eq("content_id", contentId)
      .order("reviewed_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    return (data as unknown as QaReviewRow | null) ?? null;
  }, []);

  const saveQaReview = useCallback(
    async (
      contentType: QaContentType,
      contentId: string,
      checklist: Record<string, boolean>,
      notes: string,
      existingId?: string | null,
    ) => {
      const { data: auth } = await supabase.auth.getUser();
      const payload = {
        content_type: contentType,
        content_id: contentId,
        checklist: checklist as never,
        reviewer_notes: notes || null,
        reviewed_by: auth.user?.id ?? null,
        reviewed_at: new Date().toISOString(),
      };
      const { error } = existingId
        ? await supabase.from("knowledge_qa_reviews").update(payload).eq("id", existingId)
        : await supabase.from("knowledge_qa_reviews").insert(payload);
      if (error) throw new Error(error.message);
    },
    [],
  );

  return {
    loading,
    busy,
    items,
    allItems,
    metrics,
    facets,
    filters,
    setFilters,
    runs,
    refresh,
    saveQuestion,
    saveArticle,
    decide: decideAndRefresh,
    setReady,
    unsetReady,
    bulkAction,
    loadRevisions,
    loadQaReview,
    saveQaReview,
  };
}
