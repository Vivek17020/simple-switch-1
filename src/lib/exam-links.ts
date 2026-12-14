/**
 * ExamBriefs ↔ article linking helpers.
 *
 * Principle: articles are never duplicated. `exam_article_links` stores only a
 * pointer (exam + content type) to the canonical article, which keeps its URL.
 */
import { supabase } from "@/integrations/supabase/client";

export interface ExamLinkSelection {
  exam_id: string;
  content_type: string;
}

/** Display order of hub sections. Also the order offered in the admin selector. */
export const CONTENT_TYPE_ORDER = [
  "notification",
  "admit_card",
  "result",
  "answer_key",
  "cutoff",
  "syllabus",
  "news",
] as const;

/** Warn the admin above this many exams per article to avoid artificial link networks. */
export const MAX_RECOMMENDED_EXAMS = 3;

const draftKey = (articleId?: string) => `exambriefs-links:${articleId || "new"}`;

export function loadDraftSelections(articleId?: string): ExamLinkSelection[] | null {
  try {
    const raw = localStorage.getItem(draftKey(articleId));
    return raw ? (JSON.parse(raw) as ExamLinkSelection[]) : null;
  } catch {
    return null;
  }
}

export function saveDraftSelections(articleId: string | undefined, selections: ExamLinkSelection[]) {
  try {
    localStorage.setItem(draftKey(articleId), JSON.stringify(selections));
  } catch {
    /* storage unavailable — selection simply isn't remembered */
  }
}

export function clearDraftSelections(articleId?: string) {
  try {
    localStorage.removeItem(draftKey(articleId));
  } catch {
    /* ignore */
  }
}

export async function fetchArticleLinks(articleId: string): Promise<ExamLinkSelection[]> {
  const { data, error } = await supabase
    .from("exam_article_links")
    .select("exam_id, content_type")
    .eq("article_id", articleId);
  if (error) throw error;
  return (data || []) as ExamLinkSelection[];
}

/**
 * Diff-based sync. Link rows exist ONLY for published articles, so drafts and
 * unpublished articles never leak into hub queries or analytics.
 *
 * Returns the exam ids touched, so callers can invalidate the right hub caches.
 */
export async function syncExamArticleLinks(
  articleId: string,
  selections: ExamLinkSelection[],
  isPublished: boolean,
): Promise<string[]> {
  const existing = await fetchArticleLinks(articleId);
  const touched = new Set<string>([...existing.map((e) => e.exam_id)]);

  if (!isPublished) {
    if (existing.length > 0) {
      const { error } = await supabase.from("exam_article_links").delete().eq("article_id", articleId);
      if (error) throw error;
    }
    return Array.from(touched);
  }

  const key = (s: ExamLinkSelection) => `${s.exam_id}::${s.content_type}`;
  const wanted = new Map(selections.map((s) => [key(s), s]));
  const current = new Map(existing.map((s) => [key(s), s]));

  const toInsert = Array.from(wanted.values()).filter((s) => !current.has(key(s)));
  const toDelete = Array.from(current.values()).filter((s) => !wanted.has(key(s)));

  selections.forEach((s) => touched.add(s.exam_id));

  if (toInsert.length > 0) {
    const { error } = await supabase.from("exam_article_links").insert(
      toInsert.map((s) => ({ article_id: articleId, exam_id: s.exam_id, content_type: s.content_type })),
    );
    if (error) throw error;
  }

  for (const s of toDelete) {
    const { error } = await supabase
      .from("exam_article_links")
      .delete()
      .eq("article_id", articleId)
      .eq("exam_id", s.exam_id)
      .eq("content_type", s.content_type);
    if (error) throw error;
  }

  return Array.from(touched);
}
