/**
 * Lightweight funnel tracking for the ExamBriefs student journey.
 * Fire-and-forget: a failed insert must never break a page render.
 */
import { supabase } from "@/integrations/supabase/client";

export const FUNNEL_STEPS = [
  "article",
  "exam_hub",
  "papers",
  "practice_start",
  "practice_submit",
  "result",
  "dashboard",
] as const;

export type FunnelStep = (typeof FUNNEL_STEPS)[number];

export const FUNNEL_STEP_LABELS: Record<FunnelStep, string> = {
  article: "News article",
  exam_hub: "Exam hub",
  papers: "Papers list",
  practice_start: "Practice started",
  practice_submit: "Practice submitted",
  result: "Result viewed",
  dashboard: "Dashboard",
};

const SESSION_KEY = "eb_funnel_session";

export function getFunnelSessionId(): string {
  if (typeof window === "undefined") return "server";
  try {
    let id = sessionStorage.getItem(SESSION_KEY);
    if (!id) {
      id = `s_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
      sessionStorage.setItem(SESSION_KEY, id);
    }
    return id;
  } catch {
    return "no_storage";
  }
}

export interface FunnelPayload {
  step: FunnelStep;
  userId?: string | null;
  examId?: string | null;
  articleId?: string | null;
  paperId?: string | null;
}

/** Records one journey step. Never throws. */
export async function trackFunnelStep(payload: FunnelPayload): Promise<void> {
  try {
    await supabase.from("exam_funnel_events").insert({
      session_id: getFunnelSessionId(),
      step: payload.step,
      user_id: payload.userId ?? null,
      exam_id: payload.examId ?? null,
      article_id: payload.articleId ?? null,
      paper_id: payload.paperId ?? null,
    });
  } catch {
    /* analytics must stay silent */
  }
}
