import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import {
  AttemptState,
  DEFAULT_EXAM_SETTINGS,
  ExamSettings,
  PracticeMode,
  ScoredQuestion,
  scoreAttempt,
} from "@/lib/exam-scoring";
import type { ExamMaster } from "@/hooks/use-exams";
import { recordDailyActivity } from "@/hooks/use-exam-workspace";
import { trackFunnelStep } from "@/lib/exam-funnel";

const STALE = 5 * 60 * 1000;

export interface PracticeQuestion {
  id: string;
  question_number: number;
  question_text: string;
  option_a: string;
  option_b: string;
  option_c: string;
  option_d: string;
  correct_option: string | null;
  explanation: string | null;
  shortcut: string | null;
  formula_used: string | null;
  subject: string | null;
  topic: string | null;
  difficulty: string | null;
  paper_id: string | null;
}

const QUESTION_FIELDS =
  "id, question_number, question_text, option_a, option_b, option_c, option_d, correct_option, explanation, shortcut, formula_used, subject, topic, difficulty, paper_id";

/** Papers belonging to an ExamBriefs exam, resolved through the legacy exam_list ids. */
export function useExamPaperIds(exam?: ExamMaster | null) {
  return useQuery({
    queryKey: ["exam-paper-ids", exam?.id],
    enabled: !!exam,
    queryFn: async () => {
      const { data: legacy } = await supabase
        .from("exam_list")
        .select("id")
        .or(`slug.eq.${exam!.slug},exam_name.eq.${exam!.exam_name}`);
      const ids = (legacy || []).map((l) => l.id);
      if (ids.length === 0) return [] as string[];
      const { data, error } = await supabase
        .from("exam_papers")
        .select("id")
        .in("exam_id", ids);
      if (error) throw error;
      return (data || []).map((p) => p.id);
    },
    staleTime: STALE,
  });
}

export function usePaper(paperId?: string) {
  return useQuery({
    queryKey: ["exam-paper", paperId],
    enabled: !!paperId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("exam_papers")
        .select("id, exam_id, exam_title, year, tier, file_url, questions_count, download_count, parsing_status")
        .eq("id", paperId!)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
    staleTime: STALE,
  });
}

/** Approved questions for a paper — the review gate is never bypassed. */
export function usePaperQuestions(paperId?: string) {
  return useQuery({
    queryKey: ["exam-paper-questions", paperId],
    enabled: !!paperId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("exam_questions")
        .select(QUESTION_FIELDS)
        .eq("paper_id", paperId!)
        .eq("status", "approved")
        .order("question_number", { ascending: true });
      if (error) throw error;
      return (data || []) as PracticeQuestion[];
    },
    staleTime: STALE,
  });
}

export function useExamSettings(examId?: string) {
  return useQuery({
    queryKey: ["exam-settings", examId],
    enabled: !!examId,
    queryFn: async (): Promise<ExamSettings> => {
      const { data, error } = await supabase
        .from("exam_settings")
        .select("*")
        .eq("exam_id", examId!)
        .maybeSingle();
      if (error) throw error;
      if (!data) return DEFAULT_EXAM_SETTINGS;
      return {
        marks_per_question: Number(data.marks_per_question ?? 1),
        negative_marking: Number(data.negative_marking ?? 0),
        partial_marking: !!data.partial_marking,
        sections: data.sections ?? [],
        section_timer: !!data.section_timer,
        shuffle_questions: !!data.shuffle_questions,
        shuffle_options: !!data.shuffle_options,
        passing_marks: data.passing_marks == null ? null : Number(data.passing_marks),
        default_duration_minutes: data.default_duration_minutes ?? null,
      };
    },
    staleTime: STALE,
  });
}

/** An unfinished attempt on this paper, if the signed-in student has one. */
export function useResumableAttempt(paperId?: string) {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["exam-resumable-attempt", paperId, user?.id],
    enabled: !!paperId && !!user,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("exam_attempts")
        .select("id, started_at, total_questions, time_spent_seconds")
        .eq("paper_id", paperId!)
        .eq("user_id", user!.id)
        .eq("is_completed", false)
        .order("started_at", { ascending: false })
        .limit(1);
      if (error) throw error;
      return data?.[0] || null;
    },
    staleTime: 0,
  });
}

export function usePastAttempts(paperId?: string) {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["exam-past-attempts", paperId, user?.id],
    enabled: !!paperId && !!user,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("exam_attempts")
        .select("id, score, total_questions, correct_answers, completed_at, is_completed")
        .eq("paper_id", paperId!)
        .eq("user_id", user!.id)
        .eq("is_completed", true)
        .order("completed_at", { ascending: false })
        .limit(5);
      if (error) throw error;
      return data || [];
    },
    staleTime: STALE,
  });
}

export interface StartAttemptInput {
  paperId: string;
  examId?: string | null;
  mode: PracticeMode;
  filters?: Record<string, unknown>;
  questionIds: string[];
}

export function useStartAttempt() {
  const { user } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: StartAttemptInput) => {
      if (!user) throw new Error("SIGN_IN_REQUIRED");
      const { data: attempt, error } = await supabase
        .from("exam_attempts")
        .insert({
          user_id: user.id,
          paper_id: input.paperId,
          started_at: new Date().toISOString(),
          total_questions: input.questionIds.length,
          correct_answers: 0,
          wrong_answers: 0,
          skipped_answers: input.questionIds.length,
          score: 0,
          time_spent_seconds: 0,
          is_completed: false,
        })
        .select("id")
        .single();
      if (error) throw error;

      const { error: metaErr } = await supabase.from("exam_attempt_meta").insert({
        attempt_id: attempt.id,
        user_id: user.id,
        exam_id: input.examId ?? null,
        mode: input.mode,
        filters: (input.filters ?? {}) as never,
        state: "in_progress",
        question_ids: input.questionIds,
        started_at: new Date().toISOString(),
        device: typeof navigator !== "undefined" ? navigator.userAgent.slice(0, 200) : null,
      });
      if (metaErr) throw metaErr;

      qc.invalidateQueries({ queryKey: ["exam-resumable-attempt"] });
      return attempt.id as string;
    },
  });
}

/** Everything the player and the result screen need for one attempt. */
export function useAttemptBundle(attemptId?: string) {
  return useQuery({
    queryKey: ["exam-attempt-bundle", attemptId],
    enabled: !!attemptId && attemptId !== "guest",
    queryFn: async () => {
      const { data: attempt, error } = await supabase
        .from("exam_attempts")
        .select("*")
        .eq("id", attemptId!)
        .maybeSingle();
      if (error) throw error;
      if (!attempt) return null;

      const { data: meta } = await supabase
        .from("exam_attempt_meta")
        .select("*")
        .eq("attempt_id", attemptId!)
        .maybeSingle();

      const ids = (meta?.question_ids as string[] | null) || [];
      let questions: PracticeQuestion[] = [];
      if (ids.length) {
        const { data: qs, error: qErr } = await supabase
          .from("exam_questions")
          .select(QUESTION_FIELDS)
          .in("id", ids);
        if (qErr) throw qErr;
        const byId = new Map((qs || []).map((q) => [q.id, q as PracticeQuestion]));
        questions = ids.map((id) => byId.get(id)).filter(Boolean) as PracticeQuestion[];
      }

      const { data: answers } = await supabase
        .from("exam_user_answers")
        .select("question_id, selected_option, is_correct, time_spent_seconds")
        .eq("attempt_id", attemptId!);

      return { attempt, meta, questions, answers: answers || [] };
    },
    staleTime: 0,
  });
}

export function useSaveAnswer() {
  return useMutation({
    mutationFn: async (input: {
      attemptId: string;
      questionId: string;
      selectedOption: string | null;
      isCorrect: boolean;
      timeSpentSeconds: number;
    }) => {
      const { error } = await supabase.from("exam_user_answers").upsert(
        {
          attempt_id: input.attemptId,
          question_id: input.questionId,
          selected_option: input.selectedOption,
          is_correct: input.isCorrect,
          time_spent_seconds: input.timeSpentSeconds,
        },
        { onConflict: "attempt_id,question_id" }
      );
      if (error) throw error;
    },
  });
}

export function usePauseAttempt() {
  return useMutation({
    mutationFn: async (input: { attemptId: string; state: AttemptState; timeSpent: number }) => {
      await supabase
        .from("exam_attempt_meta")
        .update({ state: input.state })
        .eq("attempt_id", input.attemptId);
      await supabase
        .from("exam_attempts")
        .update({ time_spent_seconds: input.timeSpent })
        .eq("id", input.attemptId);
    },
  });
}

export function useSubmitAttempt() {
  const { user } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      attemptId: string;
      examId?: string | null;
      settings: ExamSettings;
      scored: ScoredQuestion[];
      timeSpent: number;
    }) => {
      const result = scoreAttempt(input.scored, input.settings);

      const { error } = await supabase
        .from("exam_attempts")
        .update({
          score: Math.round(result.marks),
          total_questions: result.total,
          correct_answers: result.correct,
          wrong_answers: result.wrong,
          skipped_answers: result.skipped,
          time_spent_seconds: input.timeSpent,
          is_completed: true,
          completed_at: new Date().toISOString(),
        })
        .eq("id", input.attemptId);
      if (error) throw error;

      await supabase
        .from("exam_attempt_meta")
        .update({ state: "submitted", submitted_at: new Date().toISOString() })
        .eq("attempt_id", input.attemptId);

      // Roll up progress so dashboards never recompute from raw answers.
      if (user && input.examId) {
        const { data: existing } = await supabase
          .from("exam_progress")
          .select("*")
          .eq("user_id", user.id)
          .eq("exam_id", input.examId)
          .maybeSingle();

        const questionsAttempted = (existing?.questions_attempted || 0) + result.correct + result.wrong;
        const correctAnswers = (existing?.correct_answers || 0) + result.correct;
        await supabase.from("exam_progress").upsert(
          {
            id: existing?.id,
            user_id: user.id,
            exam_id: input.examId,
            papers_attempted: (existing?.papers_attempted || 0) + 1,
            questions_attempted: questionsAttempted,
            correct_answers: correctAnswers,
            average_accuracy: questionsAttempted
              ? Math.round((correctAnswers / questionsAttempted) * 100)
              : 0,
            weakest_topic: result.weakTopics[0]?.name ?? existing?.weakest_topic ?? null,
            last_practiced_at: new Date().toISOString(),
          },
          { onConflict: "user_id,exam_id" }
        );
      }

      // Phase 3: roll today's numbers into the workspace goal + streak tracker.
      if (user) {
        await recordDailyActivity(user.id, {
          questions: result.correct + result.wrong,
          correct: result.correct,
          seconds: input.timeSpent,
        });
        trackFunnelStep({ step: "practice_submit", userId: user.id, examId: input.examId ?? null });
      }

      qc.invalidateQueries({ queryKey: ["exam-attempt-bundle", input.attemptId] });
      qc.invalidateQueries({ queryKey: ["exam-resumable-attempt"] });
      qc.invalidateQueries({ queryKey: ["exam-daily-activity"] });
      qc.invalidateQueries({ queryKey: ["exam-workspace"] });
      return result;
    },
  });
}

export function useQuestionBookmarks(questionIds: string[]) {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["exam-bookmarks", user?.id, questionIds.length],
    enabled: !!user && questionIds.length > 0,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("exam_bookmarks")
        .select("id, question_id")
        .eq("user_id", user!.id)
        .in("question_id", questionIds);
      if (error) throw error;
      return new Set((data || []).map((b) => b.question_id as string));
    },
    staleTime: 0,
  });
}

export function useToggleBookmark() {
  const { user } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { questionId: string; examId?: string | null; bookmarked: boolean }) => {
      if (!user) throw new Error("SIGN_IN_REQUIRED");
      if (input.bookmarked) {
        const { error } = await supabase
          .from("exam_bookmarks")
          .delete()
          .eq("user_id", user.id)
          .eq("question_id", input.questionId);
        if (error) throw error;
      } else {
        const { error } = await supabase.from("exam_bookmarks").insert({
          user_id: user.id,
          question_id: input.questionId,
          exam_id: input.examId ?? null,
        });
        if (error) throw error;
      }
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["exam-bookmarks"] }),
  });
}

/** Question pools for the non-full-paper practice modes. */
export function usePracticePool(
  mode: PracticeMode,
  paperIds: string[],
  filters: { subject?: string; topic?: string } = {}
) {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["exam-practice-pool", mode, paperIds.join(","), filters.subject, filters.topic, user?.id],
    enabled: mode !== "full_paper" && (paperIds.length > 0 || mode === "bookmarks"),
    queryFn: async (): Promise<PracticeQuestion[]> => {
      if (mode === "bookmarks") {
        if (!user) return [];
        const { data: bm } = await supabase
          .from("exam_bookmarks")
          .select("question_id")
          .eq("user_id", user.id)
          .not("question_id", "is", null);
        const ids = (bm || []).map((b) => b.question_id as string);
        if (!ids.length) return [];
        const { data } = await supabase
          .from("exam_questions")
          .select(QUESTION_FIELDS)
          .in("id", ids)
          .eq("status", "approved");
        return (data || []) as PracticeQuestion[];
      }

      if (mode === "mistakes") {
        if (!user) return [];
        const { data: attempts } = await supabase
          .from("exam_attempts")
          .select("id")
          .eq("user_id", user.id)
          .in("paper_id", paperIds);
        const attemptIds = (attempts || []).map((a) => a.id);
        if (!attemptIds.length) return [];
        const { data: wrong } = await supabase
          .from("exam_user_answers")
          .select("question_id")
          .in("attempt_id", attemptIds)
          .eq("is_correct", false);
        const ids = Array.from(new Set((wrong || []).map((w) => w.question_id as string)));
        if (!ids.length) return [];
        const { data } = await supabase
          .from("exam_questions")
          .select(QUESTION_FIELDS)
          .in("id", ids)
          .eq("status", "approved");
        return (data || []) as PracticeQuestion[];
      }

      let query = supabase
        .from("exam_questions")
        .select(QUESTION_FIELDS)
        .in("paper_id", paperIds)
        .eq("status", "approved")
        .limit(100);
      if (filters.subject) query = query.eq("subject", filters.subject);
      if (filters.topic) query = query.eq("topic", filters.topic);
      const { data, error } = await query;
      if (error) throw error;
      return (data || []) as PracticeQuestion[];
    },
    staleTime: 0,
  });
}
