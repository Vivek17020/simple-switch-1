import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export interface ExamMaster {
  id: string;
  slug: string;
  exam_name: string;
  category: string;
  organization: string | null;
  exam_level: string | null;
  official_url: string | null;
  frequency: string | null;
  mode: string | null;
  duration_minutes: number | null;
  negative_marking: string | null;
  total_marks: number | null;
  subjects: string[] | null;
  logo_url: string | null;
  short_description: string | null;
  theme_color: string | null;
  priority: number;
  status: string;
  seo_title: string | null;
  seo_description: string | null;
  updated_at: string;
}

const STALE = 5 * 60 * 1000;

export function useExams() {
  return useQuery({
    queryKey: ["exam-master-list"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("exam_master")
        .select("*")
        .eq("status", "active")
        .order("priority", { ascending: false })
        .order("exam_name", { ascending: true });
      if (error) throw error;
      return (data || []) as unknown as ExamMaster[];
    },
    staleTime: STALE,
  });
}

export function useExam(slug?: string) {
  return useQuery({
    queryKey: ["exam-master", slug],
    enabled: !!slug,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("exam_master")
        .select("*")
        .eq("slug", slug!)
        .maybeSingle();
      if (error) throw error;
      return (data as unknown as ExamMaster) || null;
    },
    staleTime: STALE,
  });
}

export function useExamHubSections(examId?: string) {
  return useQuery({
    queryKey: ["exam-hub-sections", examId],
    enabled: !!examId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("exam_hub_sections")
        .select("id, section_key, title, content, display_order")
        .eq("exam_id", examId!)
        .eq("is_published", true)
        .order("display_order", { ascending: true });
      if (error) throw error;
      return data || [];
    },
    staleTime: STALE,
  });
}

export function useExamImportantDates(examId?: string) {
  return useQuery({
    queryKey: ["exam-important-dates", examId],
    enabled: !!examId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("exam_important_dates")
        .select("id, label, event_date, date_text, status, display_order")
        .eq("exam_id", examId!)
        .order("display_order", { ascending: true });
      if (error) throw error;
      return data || [];
    },
    staleTime: STALE,
  });
}

export interface LinkedArticle {
  content_type: string;
  article: {
    id: string;
    title: string;
    slug: string;
    excerpt: string | null;
    published_at: string | null;
  };
}

/** Articles linked to an exam through the join table. Articles themselves are never modified. */
export function useExamArticles(examId?: string) {
  return useQuery({
    queryKey: ["exam-articles", examId],
    enabled: !!examId,
    queryFn: async (): Promise<LinkedArticle[]> => {
      const { data: links, error } = await supabase
        .from("exam_article_links")
        .select("article_id, content_type, display_order")
        .eq("exam_id", examId!);
      if (error) throw error;
      if (!links || links.length === 0) return [];

      const ids = Array.from(new Set(links.map((l) => l.article_id)));
      const { data: articles, error: aErr } = await supabase
        .from("articles")
        .select("id, title, slug, excerpt, published_at")
        .in("id", ids)
        .eq("published", true);
      if (aErr) throw aErr;

      const byId = new Map((articles || []).map((a) => [a.id, a]));
      return links
        .map((l) => ({
          content_type: l.content_type,
          display_order: l.display_order ?? 0,
          article: byId.get(l.article_id),
        }))
        .filter((x) => !!x.article)
        // display_order is an editorial pin; recency is the primary sort.
        .sort((a, b) => {
          if (b.display_order !== a.display_order) return b.display_order - a.display_order;
          return (
            new Date(b.article!.published_at || 0).getTime() -
            new Date(a.article!.published_at || 0).getTime()
          );
        })
        .map(({ content_type, article }) => ({ content_type, article })) as LinkedArticle[];

    },
    staleTime: STALE,
  });
}

/** Exams linked to a given article id. Returns [] when the article has no links. */
export function useArticleExams(articleId?: string) {
  return useQuery({
    queryKey: ["article-exams", articleId],
    enabled: !!articleId,
    queryFn: async () => {
      const { data: links, error } = await supabase
        .from("exam_article_links")
        .select("exam_id")
        .eq("article_id", articleId!);
      if (error) throw error;
      if (!links || links.length === 0) return [] as ExamMaster[];

      const { data: exams, error: eErr } = await supabase
        .from("exam_master")
        .select("*")
        .in("id", Array.from(new Set(links.map((l) => l.exam_id))))
        .eq("status", "active");
      if (eErr) throw eErr;
      return (exams || []) as unknown as ExamMaster[];
    },
    staleTime: STALE,
  });
}
