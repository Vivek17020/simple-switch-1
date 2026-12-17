import { useCallback } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ExamLinkSelection,
  fetchArticleLinks,
  syncExamArticleLinks,
} from "@/lib/exam-links";

/** Current link rows for an article (admin editing surface). */
export function useArticleExamLinks(articleId?: string) {
  return useQuery({
    queryKey: ["article-exam-links", articleId],
    enabled: !!articleId,
    queryFn: () => fetchArticleLinks(articleId!),
    staleTime: 30 * 1000,
  });
}

/**
 * Syncs `exam_article_links` and invalidates every cache that renders them, so
 * a freshly published article shows up in its hub immediately.
 */
export function useSyncExamArticleLinks() {
  const queryClient = useQueryClient();

  return useCallback(
    async (articleId: string, selections: ExamLinkSelection[], isPublished: boolean) => {
      const examIds = await syncExamArticleLinks(articleId, selections, isPublished);

      queryClient.invalidateQueries({ queryKey: ["article-exams", articleId] });
      queryClient.invalidateQueries({ queryKey: ["article-exam-links", articleId] });
      queryClient.invalidateQueries({ queryKey: ["exam-article-links-admin"] });
      examIds.forEach((examId) => {
        queryClient.invalidateQueries({ queryKey: ["exam-articles", examId] });
        queryClient.invalidateQueries({ queryKey: ["exam-hub-sections", examId] });
      });

      return examIds;
    },
    [queryClient],
  );
}
