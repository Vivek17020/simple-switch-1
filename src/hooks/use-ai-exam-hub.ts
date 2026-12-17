import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";

export const FREE_DAILY_QUERIES = 5;

export interface ExamCategory {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  sort_order: number;
}

export interface Chapter {
  id: string;
  category_id: string;
  subject: string;
  title: string;
  slug: string;
  summary: string | null;
  notes_markdown: string | null;
  sort_order: number;
}

export interface PyqQuestion {
  id: string;
  chapter_id: string;
  question_latex: string;
  options_json: Record<string, string>;
  correct_option: string;
  solution_latex: string | null;
  exam_year: number | null;
  difficulty: string;
}

export function useExamCategories() {
  return useQuery({
    queryKey: ["aihub", "categories"],
    queryFn: async (): Promise<ExamCategory[]> => {
      const { data, error } = await supabase
        .from("exam_categories")
        .select("id, name, slug, description, sort_order")
        .order("sort_order");
      if (error) throw error;
      return data ?? [];
    },
    staleTime: 10 * 60 * 1000,
  });
}

export function useChapters(categoryId?: string) {
  return useQuery({
    queryKey: ["aihub", "chapters", categoryId],
    enabled: !!categoryId,
    queryFn: async (): Promise<Chapter[]> => {
      const { data, error } = await supabase
        .from("chapters_and_topics")
        .select("id, category_id, subject, title, slug, summary, notes_markdown, sort_order")
        .eq("category_id", categoryId!)
        .order("subject")
        .order("sort_order");
      if (error) throw error;
      return data ?? [];
    },
    staleTime: 5 * 60 * 1000,
  });
}

export function usePyqQuestions(chapterId?: string) {
  return useQuery({
    queryKey: ["aihub", "pyqs", chapterId],
    enabled: !!chapterId,
    queryFn: async (): Promise<PyqQuestion[]> => {
      const { data, error } = await supabase
        .from("pyq_questions")
        .select("id, chapter_id, question_latex, options_json, correct_option, solution_latex, exam_year, difficulty")
        .eq("chapter_id", chapterId!)
        .order("exam_year", { ascending: false });
      if (error) throw error;
      return (data ?? []).map((q) => ({
        ...q,
        options_json: (q.options_json ?? {}) as Record<string, string>,
      }));
    },
    staleTime: 5 * 60 * 1000,
  });
}

export interface AiQuota {
  used: number;
  limit: number;
  remaining: number;
  isPremium: boolean;
  bonusCredits: number;
}

export function useAiQuota() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["aihub", "quota", user?.id],
    enabled: !!user?.id,
    queryFn: async (): Promise<AiQuota> => {
      const { data, error } = await supabase
        .from("profiles")
        .select("daily_free_queries_used, free_queries_reset_on, is_premium, bonus_ai_credits")
        .eq("id", user!.id)
        .maybeSingle();
      if (error) throw error;
      const today = new Date().toISOString().slice(0, 10);
      const stale = !data || data.free_queries_reset_on !== today;
      const used = stale ? 0 : (data?.daily_free_queries_used ?? 0);
      const bonus = data?.bonus_ai_credits ?? 0;
      const isPremium = data?.is_premium ?? false;
      return {
        used,
        limit: FREE_DAILY_QUERIES,
        remaining: isPremium ? Infinity : Math.max(0, FREE_DAILY_QUERIES - used) + bonus,
        isPremium,
        bonusCredits: bonus,
      };
    },
    staleTime: 30 * 1000,
  });
}

export function useBookmarks() {
  const { user } = useAuth();
  const qc = useQueryClient();

  const query = useQuery({
    queryKey: ["aihub", "bookmarks", user?.id],
    enabled: !!user?.id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("pyq_bookmarks")
        .select("id, question_id, pyq_questions(id, question_latex, exam_year, difficulty)")
        .eq("user_id", user!.id);
      if (error) throw error;
      return data ?? [];
    },
  });

  const toggle = useMutation({
    mutationFn: async ({ questionId, bookmarked }: { questionId: string; bookmarked: boolean }) => {
      if (!user?.id) throw new Error("Sign in to bookmark questions");
      if (bookmarked) {
        const { error } = await supabase
          .from("pyq_bookmarks")
          .delete()
          .eq("user_id", user.id)
          .eq("question_id", questionId);
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from("pyq_bookmarks")
          .insert({ user_id: user.id, question_id: questionId });
        if (error) throw error;
      }
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["aihub", "bookmarks", user?.id] }),
  });

  return { ...query, toggle };
}

export function useUserPdfs() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["aihub", "pdfs", user?.id],
    enabled: !!user?.id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("user_pdf_documents")
        .select("id, file_name, storage_path, file_size, status, created_at")
        .eq("user_id", user!.id)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });
}
