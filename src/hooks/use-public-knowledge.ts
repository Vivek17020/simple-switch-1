import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import {
  PUBLIC_CONCEPT_FIELDS,
  PUBLIC_LANGUAGE,
  PUBLIC_QUESTION_FIELDS,
  applyPublicConceptFilter,
  applyPublicQuestionFilter,
} from "@/lib/knowledge-publication";

/**
 * Public (anonymous) reads over published knowledge.
 *
 * Every filter runs server-side through the shared helpers, so RLS and the
 * predicate agree. Queries are batched by id list — never one request per row.
 */

export interface PublicExam {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  conceptCount: number;
  questionCount: number;
}

export interface PublicChapter {
  id: string;
  title: string;
  slug: string;
  subject: string | null;
  summary: string | null;
  category_id: string | null;
  seo_title: string | null;
  seo_description: string | null;
  updated_at: string | null;
  conceptCount: number;
}

export interface PublicConcept {
  id: string;
  slug: string;
  name: string;
  kind: string | null;
  description_markdown: string | null;
  latex: string | null;
  subject: string | null;
  exam_category_id: string | null;
  chapter_id: string | null;
  parent_id: string | null;
  published_at: string | null;
  updated_at: string | null;
}

export interface PublicQuestion {
  id: string;
  slug: string;
  question_text: string;
  question_type: string | null;
  options_json: Record<string, string> | null;
  correct_answer: string | null;
  solution_markdown: string | null;
  difficulty: string | null;
  exam_year: number | null;
  subject: string | null;
  seo_title: string | null;
  seo_description: string | null;
  canonical_url: string | null;
  published_at: string | null;
  updated_at: string | null;
  exam_category_id: string | null;
  chapter_id: string | null;
  concept_id: string | null;
}

const uniq = (values: (string | null | undefined)[]) =>
  Array.from(new Set(values.filter((v): v is string => typeof v === "string" && v.length > 0)));

function countBy(rows: { key: string | null }[]) {
  const map = new Map<string, number>();
  for (const row of rows) {
    if (!row.key) continue;
    map.set(row.key, (map.get(row.key) ?? 0) + 1);
  }
  return map;
}

/* --------------------------------------------------------------- /knowledge */

export function usePublicKnowledgeExams() {
  const [exams, setExams] = useState<PublicExam[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    (async () => {
      const [conceptRes, questionRes] = await Promise.all([
        applyPublicConceptFilter(
          supabase.from("knowledge_concepts").select("exam_category_id") as never,
        ) as never as Promise<{ data: { exam_category_id: string | null }[] | null }>,
        applyPublicQuestionFilter(
          supabase.from("knowledge_questions").select("exam_category_id") as never,
        ) as never as Promise<{ data: { exam_category_id: string | null }[] | null }>,
      ]);

      const conceptCounts = countBy((conceptRes.data ?? []).map((r) => ({ key: r.exam_category_id })));
      const questionCounts = countBy((questionRes.data ?? []).map((r) => ({ key: r.exam_category_id })));
      const ids = uniq([...conceptCounts.keys(), ...questionCounts.keys()]);

      if (ids.length === 0) {
        if (alive) {
          setExams([]);
          setLoading(false);
        }
        return;
      }

      const { data } = await supabase
        .from("exam_categories")
        .select("id, name, slug, description")
        .in("id", ids)
        .order("sort_order", { ascending: true });

      if (!alive) return;
      setExams(
        (data ?? [])
          .filter((e) => e.slug)
          .map((e) => ({
            id: e.id,
            name: e.name,
            slug: e.slug as string,
            description: e.description ?? null,
            conceptCount: conceptCounts.get(e.id) ?? 0,
            questionCount: questionCounts.get(e.id) ?? 0,
          })),
      );
      setLoading(false);
    })();
    return () => {
      alive = false;
    };
  }, []);

  return { exams, loading };
}

/* -------------------------------------------------------- /knowledge/:exam */

export function usePublicExamKnowledge(examSlug?: string) {
  const [exam, setExam] = useState<PublicExam | null>(null);
  const [chapters, setChapters] = useState<PublicChapter[]>([]);
  const [looseConcepts, setLooseConcepts] = useState<PublicConcept[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!examSlug) return;
    let alive = true;
    (async () => {
      setLoading(true);
      const { data: examRow } = await supabase
        .from("exam_categories")
        .select("id, name, slug, description")
        .eq("slug", examSlug)
        .maybeSingle();

      if (!examRow) {
        if (alive) {
          setExam(null);
          setChapters([]);
          setLooseConcepts([]);
          setLoading(false);
        }
        return;
      }

      const { data: concepts } = (await applyPublicConceptFilter(
        supabase
          .from("knowledge_concepts")
          .select(PUBLIC_CONCEPT_FIELDS)
          .eq("exam_category_id", examRow.id) as never,
      )) as unknown as { data: PublicConcept[] | null };

      const rows = concepts ?? [];
      const chapterIds = uniq(rows.map((c) => c.chapter_id));
      const chapterCounts = countBy(rows.map((c) => ({ key: c.chapter_id })));

      let chapterRows: PublicChapter[] = [];
      if (chapterIds.length > 0) {
        const { data: chs } = await supabase
          .from("chapters_and_topics")
          .select("id, title, slug, subject, summary, category_id, seo_title, seo_description, updated_at, is_published, language")
          .in("id", chapterIds)
          .eq("is_published", true)
          .eq("language", PUBLIC_LANGUAGE)
          .order("sort_order", { ascending: true });
        chapterRows = (chs ?? [])
          .filter((c) => c.slug && c.title)
          .map((c) => ({
            id: c.id,
            title: c.title as string,
            slug: c.slug as string,
            subject: c.subject ?? null,
            summary: c.summary ?? null,
            category_id: c.category_id ?? null,
            seo_title: c.seo_title ?? null,
            seo_description: c.seo_description ?? null,
            updated_at: c.updated_at ?? null,
            conceptCount: chapterCounts.get(c.id) ?? 0,
          }))
          .filter((c) => c.conceptCount > 0);
      }

      const publishedChapterIds = new Set(chapterRows.map((c) => c.id));

      if (!alive) return;
      setExam({
        id: examRow.id,
        name: examRow.name,
        slug: examRow.slug as string,
        description: examRow.description ?? null,
        conceptCount: rows.length,
        questionCount: 0,
      });
      setChapters(chapterRows);
      setLooseConcepts(rows.filter((c) => !c.chapter_id || !publishedChapterIds.has(c.chapter_id)));
      setLoading(false);
    })();
    return () => {
      alive = false;
    };
  }, [examSlug]);

  return { exam, chapters, looseConcepts, loading };
}

/* ----------------------------------------------- /knowledge/:exam/:chapter */

export function usePublicChapterKnowledge(examSlug?: string, chapterSlug?: string) {
  const [exam, setExam] = useState<PublicExam | null>(null);
  const [chapter, setChapter] = useState<PublicChapter | null>(null);
  const [concepts, setConcepts] = useState<PublicConcept[]>([]);
  const [questions, setQuestions] = useState<PublicQuestion[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!examSlug || !chapterSlug) return;
    let alive = true;
    (async () => {
      setLoading(true);
      const [{ data: examRow }, { data: chapterRow }] = await Promise.all([
        supabase.from("exam_categories").select("id, name, slug, description").eq("slug", examSlug).maybeSingle(),
        supabase
          .from("chapters_and_topics")
          .select("id, title, slug, subject, summary, category_id, seo_title, seo_description, updated_at")
          .eq("slug", chapterSlug)
          .eq("is_published", true)
          .eq("language", PUBLIC_LANGUAGE)
          .maybeSingle(),
      ]);

      if (!examRow || !chapterRow) {
        if (alive) {
          setExam(null);
          setChapter(null);
          setConcepts([]);
          setQuestions([]);
          setLoading(false);
        }
        return;
      }

      const [conceptRes, questionRes] = await Promise.all([
        applyPublicConceptFilter(
          supabase
            .from("knowledge_concepts")
            .select(PUBLIC_CONCEPT_FIELDS)
            .eq("chapter_id", chapterRow.id) as never,
        ) as never as Promise<{ data: PublicConcept[] | null }>,
        applyPublicQuestionFilter(
          supabase
            .from("knowledge_questions")
            .select(PUBLIC_QUESTION_FIELDS)
            .eq("chapter_id", chapterRow.id)
            .limit(50) as never,
        ) as never as Promise<{ data: PublicQuestion[] | null }>,
      ]);

      if (!alive) return;
      const conceptRows = conceptRes.data ?? [];
      setExam({
        id: examRow.id,
        name: examRow.name,
        slug: examRow.slug as string,
        description: examRow.description ?? null,
        conceptCount: conceptRows.length,
        questionCount: (questionRes.data ?? []).length,
      });
      setChapter({
        id: chapterRow.id,
        title: chapterRow.title as string,
        slug: chapterRow.slug as string,
        subject: chapterRow.subject ?? null,
        summary: chapterRow.summary ?? null,
        category_id: chapterRow.category_id ?? null,
        seo_title: chapterRow.seo_title ?? null,
        seo_description: chapterRow.seo_description ?? null,
        updated_at: chapterRow.updated_at ?? null,
        conceptCount: conceptRows.length,
      });
      setConcepts(conceptRows);
      setQuestions(questionRes.data ?? []);
      setLoading(false);
    })();
    return () => {
      alive = false;
    };
  }, [examSlug, chapterSlug]);

  return { exam, chapter, concepts, questions, loading };
}

/* --------------------------------------- /knowledge/:exam/:chapter/:concept */

export function usePublicConcept(examSlug?: string, chapterSlug?: string, conceptSlug?: string) {
  const [exam, setExam] = useState<PublicExam | null>(null);
  const [chapter, setChapter] = useState<PublicChapter | null>(null);
  const [concept, setConcept] = useState<PublicConcept | null>(null);
  const [children, setChildren] = useState<PublicConcept[]>([]);
  const [questions, setQuestions] = useState<PublicQuestion[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!examSlug || !chapterSlug || !conceptSlug) return;
    let alive = true;
    (async () => {
      setLoading(true);
      const { data: conceptRow } = (await applyPublicConceptFilter(
        supabase.from("knowledge_concepts").select(PUBLIC_CONCEPT_FIELDS).eq("slug", conceptSlug).limit(1) as never,
      )) as unknown as { data: PublicConcept[] | null };

      const found = conceptRow?.[0] ?? null;
      if (!found) {
        if (alive) {
          setConcept(null);
          setLoading(false);
        }
        return;
      }

      const [examRes, chapterRes, childRes, questionRes] = await Promise.all([
        supabase.from("exam_categories").select("id, name, slug, description").eq("slug", examSlug).maybeSingle(),
        supabase
          .from("chapters_and_topics")
          .select("id, title, slug, subject, summary, category_id, seo_title, seo_description, updated_at")
          .eq("slug", chapterSlug)
          .eq("is_published", true)
          .maybeSingle(),
        applyPublicConceptFilter(
          supabase.from("knowledge_concepts").select(PUBLIC_CONCEPT_FIELDS).eq("parent_id", found.id) as never,
        ) as never as Promise<{ data: PublicConcept[] | null }>,
        applyPublicQuestionFilter(
          supabase
            .from("knowledge_questions")
            .select(PUBLIC_QUESTION_FIELDS)
            .eq("concept_id", found.id)
            .limit(25) as never,
        ) as never as Promise<{ data: PublicQuestion[] | null }>,
      ]);

      if (!alive) return;
      const examRow = examRes.data;
      const chapterRow = chapterRes.data;
      setExam(
        examRow
          ? {
              id: examRow.id,
              name: examRow.name,
              slug: examRow.slug as string,
              description: examRow.description ?? null,
              conceptCount: 0,
              questionCount: 0,
            }
          : null,
      );
      setChapter(
        chapterRow
          ? {
              id: chapterRow.id,
              title: chapterRow.title as string,
              slug: chapterRow.slug as string,
              subject: chapterRow.subject ?? null,
              summary: chapterRow.summary ?? null,
              category_id: chapterRow.category_id ?? null,
              seo_title: chapterRow.seo_title ?? null,
              seo_description: chapterRow.seo_description ?? null,
              updated_at: chapterRow.updated_at ?? null,
              conceptCount: 0,
            }
          : null,
      );
      setConcept(found);
      setChildren(childRes.data ?? []);
      setQuestions(questionRes.data ?? []);
      setLoading(false);
    })();
    return () => {
      alive = false;
    };
  }, [examSlug, chapterSlug, conceptSlug]);

  return { exam, chapter, concept, children, questions, loading };
}

/* -------------------------------------------- /knowledge/questions/:slug --- */

export function usePublicQuestion(questionSlug?: string) {
  const [question, setQuestion] = useState<PublicQuestion | null>(null);
  const [related, setRelated] = useState<PublicQuestion[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!questionSlug) return;
    setLoading(true);
    const { data } = (await applyPublicQuestionFilter(
      supabase.from("knowledge_questions").select(PUBLIC_QUESTION_FIELDS).eq("slug", questionSlug).limit(1) as never,
    )) as unknown as { data: PublicQuestion[] | null };

    const found = data?.[0] ?? null;
    setQuestion(found);

    if (!found) {
      setRelated([]);
      setLoading(false);
      return;
    }

    // Same concept first, then chapter, then exam — capped at 6, no duplicates.
    const collected: PublicQuestion[] = [];
    const seen = new Set([found.id]);
    const scopes: [string, string | null][] = [
      ["concept_id", found.concept_id],
      ["chapter_id", found.chapter_id],
      ["exam_category_id", found.exam_category_id],
    ];

    for (const [column, value] of scopes) {
      if (!value || collected.length >= 6) continue;
      const base = supabase.from("knowledge_questions").select(PUBLIC_QUESTION_FIELDS) as never as {
        eq: (c: string, v: unknown) => never;
      };
      const { data: rows } = (await applyPublicQuestionFilter(
        (base.eq(column, value) as never as { limit: (n: number) => never }).limit(12),
      )) as unknown as { data: PublicQuestion[] | null };
      for (const row of rows ?? []) {
        if (seen.has(row.id) || collected.length >= 6) continue;
        seen.add(row.id);
        collected.push(row);
      }
    }

    setRelated(collected);
    setLoading(false);
  }, [questionSlug]);

  useEffect(() => {
    void load();
  }, [load]);

  return { question, related, loading };
}
