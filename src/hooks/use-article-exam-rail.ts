/**
 * Resolves the ExamBriefs exam an article is about and the data the right-rail
 * "Continue Your Preparation" card needs. Read-only: nothing here writes.
 */
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import type { ExamMaster } from "@/hooks/use-exams";
import { EXAM_CATEGORIES, type ExamCategoryDef } from "@/pages/exambriefs/exam-categories";

const STALE = 5 * 60 * 1000;

export interface RailProgress {
  questionsAttempted: number;
  accuracy: number;
  weakestTopic: string | null;
}

export interface LatestUpdate {
  id: string;
  title: string;
  slug: string;
}

function normalize(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

/** True when the needle appears as a whole phrase in the haystack. */
function mentions(haystack: string, needle: string): boolean {
  const n = normalize(needle);
  if (n.length < 3) return false;
  return new RegExp(`(^| )${n}( |$)`).test(haystack);
}

/** Words that can be dropped from the end of an exam name without ambiguity. */
const TRAILING_GENERIC = [
  "constable",
  "exam",
  "exams",
  "recruitment",
  "officer",
  "assistant",
  "bharti",
];

/** Curated shorthands editors commonly use, keyed by exam slug. */
const EXAM_ALIASES: Record<string, string[]> = {
  "ssc-gd-constable": ["ssc gd", "gd constable", "ssc constable"],
  "rrb-ntpc": ["ntpc railway", "railway ntpc"],
  "ibps-po": ["ibps probationary officer"],
  "ibps-clerk": ["ibps clerical"],
  "sbi-po": ["sbi probationary officer"],
  "ssc-cgl": ["combined graduate level"],
  "ssc-chsl": ["combined higher secondary level"],
  "ssc-mts": ["multi tasking staff"],
  "ssc-cpo": ["ssc si", "ssc sub inspector"],
};

/** All phrases that should resolve to a given exam. */
function aliasesFor(exam: any): string[] {
  const out = new Set<string>();
  const name = normalize(exam?.exam_name || "");
  const slug = normalize((exam?.slug || "").replace(/-/g, " "));
  if (name) out.add(name);
  if (slug) out.add(slug);

  for (const base of [name, slug]) {
    if (!base) continue;
    const parts = base.split(" ");
    if (parts.length > 2 && TRAILING_GENERIC.includes(parts[parts.length - 1])) {
      out.add(parts.slice(0, -1).join(" "));
    }
  }

  for (const a of EXAM_ALIASES[exam?.slug] || []) out.add(normalize(a));
  return Array.from(out).filter((a) => a.length >= 3);
}

/**
 * Exam resolution: explicit editorial links first, then a tag/title match
 * against active exams. Returns null when nothing matches confidently.
 */
export function useArticleRailExam(articleId?: string, tags: string[] = []) {
  const tagKey = tags.slice(0, 12).join("|");
  return useQuery({
    queryKey: ["article-rail-exam", articleId, tagKey],
    enabled: !!articleId,
    staleTime: STALE,
    queryFn: async (): Promise<ExamMaster | null> => {
      const { data: links } = await supabase
        .from("exam_article_links")
        .select("exam_id, display_order")
        .eq("article_id", articleId!)
        .order("display_order", { ascending: false });

      if (links && links.length) {
        const { data: exams } = await supabase
          .from("exam_master")
          .select("*")
          .in("id", Array.from(new Set(links.map((l) => l.exam_id))))
          .eq("status", "active")
          .order("priority", { ascending: false })
          .limit(1);
        if (exams && exams.length) return exams[0] as unknown as ExamMaster;
      }

      // Fallback: match tags, then title, against active exams.
      const { data: article } = await supabase
        .from("articles")
        .select("title")
        .eq("id", articleId!)
        .maybeSingle();

      const { data: allExams } = await supabase
        .from("exam_master")
        .select("*")
        .eq("status", "active")
        .order("priority", { ascending: false });
      if (!allExams || !allExams.length) return null;

      const tagHay = normalize(tags.join(" "));
      const titleHay = normalize(article?.title || "");

      // Longest alias wins, so "SSC CGL" beats a bare "SSC".
      const candidates = (allExams as any[])
        .flatMap((e) => aliasesFor(e).map((alias) => ({ exam: e, alias })))
        .sort((a, b) => b.alias.length - a.alias.length);

      const matchIn = (hay: string) => {
        if (!hay) return null;
        for (const c of candidates) {
          if (mentions(hay, c.alias)) return c.exam as unknown as ExamMaster;
        }
        return null;
      };

      return matchIn(tagHay) || matchIn(titleHay) || null;
    },
  });
}

/**
 * Exam family fallback: when no single exam matches, work out which ExamBriefs
 * category the article belongs to from its tags and title.
 */
export function useArticleExamCategory(articleId?: string, tags: string[] = [], enabled = true) {
  const tagKey = tags.slice(0, 12).join("|");
  return useQuery({
    queryKey: ["article-rail-category", articleId, tagKey],
    enabled: !!articleId && enabled,
    staleTime: STALE,
    queryFn: async (): Promise<ExamCategoryDef | null> => {
      const { data: article } = await supabase
        .from("articles")
        .select("title")
        .eq("id", articleId!)
        .maybeSingle();

      const hay = normalize([...tags, article?.title || ""].join(" "));
      if (!hay) return null;

      let best: { def: ExamCategoryDef; len: number } | null = null;
      for (const def of EXAM_CATEGORIES) {
        for (const m of def.match) {
          const term = normalize(m);
          if (term.length < 3) continue;
          if (mentions(hay, term) && (!best || term.length > best.len)) {
            best = { def, len: term.length };
          }
        }
      }
      return best?.def || null;
    },
  });
}


/** Most recent published article linked to the exam, excluding the current one. */
export function useExamLatestUpdate(examId?: string, excludeArticleId?: string) {
  return useQuery({
    queryKey: ["exam-rail-latest", examId, excludeArticleId],
    enabled: !!examId,
    staleTime: STALE,
    queryFn: async (): Promise<LatestUpdate | null> => {
      const { data: links } = await supabase
        .from("exam_article_links")
        .select("article_id")
        .eq("exam_id", examId!);
      const ids = Array.from(
        new Set((links || []).map((l) => l.article_id).filter((id) => id !== excludeArticleId))
      );
      if (!ids.length) return null;

      const { data } = await supabase
        .from("articles")
        .select("id, title, slug")
        .in("id", ids)
        .eq("published", true)
        .order("published_at", { ascending: false })
        .limit(1);
      return (data && data[0]) || null;
    },
  });
}

/** Signed-in student's progress for this exam. Null when they have none. */
export function useExamRailProgress(examId?: string) {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["exam-rail-progress", user?.id, examId],
    enabled: !!user && !!examId,
    staleTime: 60 * 1000,
    queryFn: async (): Promise<RailProgress | null> => {
      const { data } = await supabase
        .from("exam_progress")
        .select("questions_attempted, correct_answers, average_accuracy, weakest_topic")
        .eq("user_id", user!.id)
        .eq("exam_id", examId!)
        .maybeSingle();

      if (data && data.questions_attempted > 0) {
        const accuracy =
          Number(data.average_accuracy) > 0
            ? Number(data.average_accuracy)
            : Math.round((data.correct_answers / data.questions_attempted) * 100);
        return {
          questionsAttempted: data.questions_attempted,
          accuracy: Math.round(accuracy),
          weakestTopic: data.weakest_topic,
        };
      }

      // No rolled-up row yet — aggregate finished attempts on this exam's papers.
      const { data: papers } = await supabase
        .from("exam_papers")
        .select("id")
        .eq("exam_id", examId!);
      const paperIds = (papers || []).map((p) => p.id);
      if (!paperIds.length) return null;

      const { data: attempts } = await supabase
        .from("exam_attempts")
        .select("total_questions, correct_answers")
        .eq("user_id", user!.id)
        .in("paper_id", paperIds)
        .limit(200);
      const rows = attempts || [];
      const total = rows.reduce((s, r: any) => s + (r.total_questions || 0), 0);
      if (!total) return null;
      const correct = rows.reduce((s, r: any) => s + (r.correct_answers || 0), 0);
      return {
        questionsAttempted: total,
        accuracy: Math.round((correct / total) * 100),
        weakestTopic: null,
      };
    },
  });
}
