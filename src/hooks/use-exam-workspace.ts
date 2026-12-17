/**
 * Data layer for the ExamBriefs Student Workspace (Phase 3).
 * Every query is scoped to the signed-in student; nothing here touches
 * the existing News / UPSC / Web3 tables.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import type { ExamMaster } from "@/hooks/use-exams";

const STALE = 2 * 60 * 1000;

export function todayISO(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/* ------------------------------------------------------------------ */
/* Exam preferences (onboarding)                                       */
/* ------------------------------------------------------------------ */

export interface ExamPreference {
  id: string;
  exam_id: string;
  priority: number;
  is_primary: boolean;
  exam: ExamMaster | null;
}

export function useExamPreferences() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["exam-preferences", user?.id],
    enabled: !!user,
    queryFn: async (): Promise<ExamPreference[]> => {
      const { data, error } = await supabase
        .from("exam_user_preferences")
        .select("id, exam_id, priority, is_primary")
        .eq("user_id", user!.id)
        .order("priority", { ascending: false });
      if (error) throw error;
      const rows = data || [];
      if (!rows.length) return [];

      const { data: exams } = await supabase
        .from("exam_master")
        .select("*")
        .in("id", rows.map((r) => r.exam_id));
      const byId = new Map((exams || []).map((e) => [e.id, e as unknown as ExamMaster]));
      return rows.map((r) => ({ ...r, exam: byId.get(r.exam_id) ?? null }));
    },
    staleTime: STALE,
  });
}

export function useSaveExamPreferences() {
  const { user } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { examIds: string[]; primaryId?: string | null }) => {
      if (!user) throw new Error("SIGN_IN_REQUIRED");
      await supabase.from("exam_user_preferences").delete().eq("user_id", user.id);
      if (!input.examIds.length) return;
      const rows = input.examIds.map((examId, i) => ({
        user_id: user.id,
        exam_id: examId,
        priority: input.examIds.length - i,
        is_primary: input.primaryId ? examId === input.primaryId : i === 0,
      }));
      const { error } = await supabase.from("exam_user_preferences").insert(rows);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["exam-preferences"] });
      qc.invalidateQueries({ queryKey: ["exam-workspace"] });
    },
  });
}

/* ------------------------------------------------------------------ */
/* Daily goals + activity                                              */
/* ------------------------------------------------------------------ */

export interface DailyGoal {
  questions_target: number;
  minutes_target: number;
  accuracy_target: number;
}

export const DEFAULT_GOAL: DailyGoal = {
  questions_target: 30,
  minutes_target: 60,
  accuracy_target: 80,
};

export function useDailyGoal() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["exam-daily-goal", user?.id],
    enabled: !!user,
    queryFn: async (): Promise<DailyGoal> => {
      const { data, error } = await supabase
        .from("exam_daily_goals")
        .select("questions_target, minutes_target, accuracy_target")
        .eq("user_id", user!.id)
        .maybeSingle();
      if (error) throw error;
      return data ?? DEFAULT_GOAL;
    },
    staleTime: STALE,
  });
}

export function useSaveDailyGoal() {
  const { user } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (goal: DailyGoal) => {
      if (!user) throw new Error("SIGN_IN_REQUIRED");
      const { error } = await supabase
        .from("exam_daily_goals")
        .upsert({ user_id: user.id, ...goal }, { onConflict: "user_id" });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["exam-daily-goal"] }),
  });
}

export interface ActivityRow {
  activity_date: string;
  questions_answered: number;
  correct_answers: number;
  minutes_practised: number;
  attempts_completed: number;
}

/** Last 30 days of activity, newest first. Backs the goal card and the streak. */
export function useRecentActivity() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["exam-daily-activity", user?.id],
    enabled: !!user,
    queryFn: async (): Promise<ActivityRow[]> => {
      const since = new Date();
      since.setDate(since.getDate() - 30);
      const { data, error } = await supabase
        .from("exam_daily_activity")
        .select("activity_date, questions_answered, correct_answers, minutes_practised, attempts_completed")
        .eq("user_id", user!.id)
        .gte("activity_date", since.toISOString().slice(0, 10))
        .order("activity_date", { ascending: false });
      if (error) throw error;
      return (data || []) as ActivityRow[];
    },
    staleTime: 30 * 1000,
  });
}

export function computeStreak(rows: ActivityRow[]): number {
  const done = new Set(rows.filter((r) => r.questions_answered > 0).map((r) => r.activity_date));
  let streak = 0;
  const cursor = new Date();
  // A day only breaks the streak once it is over, so today counts as optional.
  if (!done.has(cursor.toISOString().slice(0, 10))) cursor.setDate(cursor.getDate() - 1);
  for (;;) {
    const key = cursor.toISOString().slice(0, 10);
    if (!done.has(key)) break;
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

/** Adds one finished attempt into today's activity row. Never throws. */
export async function recordDailyActivity(
  userId: string,
  delta: { questions: number; correct: number; seconds: number }
): Promise<void> {
  try {
    const date = todayISO();
    const { data: existing } = await supabase
      .from("exam_daily_activity")
      .select("id, questions_answered, correct_answers, minutes_practised, attempts_completed")
      .eq("user_id", userId)
      .eq("activity_date", date)
      .maybeSingle();

    await supabase.from("exam_daily_activity").upsert(
      {
        id: existing?.id,
        user_id: userId,
        activity_date: date,
        questions_answered: (existing?.questions_answered || 0) + delta.questions,
        correct_answers: (existing?.correct_answers || 0) + delta.correct,
        minutes_practised: (existing?.minutes_practised || 0) + Math.round(delta.seconds / 60),
        attempts_completed: (existing?.attempts_completed || 0) + 1,
      },
      { onConflict: "user_id,activity_date" }
    );
  } catch {
    /* progress tracking must never block a submission */
  }
}

/* ------------------------------------------------------------------ */
/* Daily mix                                                           */
/* ------------------------------------------------------------------ */

export interface DailyMixConfig {
  id: string;
  total_questions: number;
  weak_topics_weight: number;
  mistakes_weight: number;
  bookmarks_weight: number;
  random_revision_weight: number;
}

export const FALLBACK_MIX: DailyMixConfig = {
  id: "fallback",
  total_questions: 10,
  weak_topics_weight: 5,
  mistakes_weight: 3,
  bookmarks_weight: 2,
  random_revision_weight: 0,
};

export function useDailyMixConfig() {
  return useQuery({
    queryKey: ["exam-daily-mix-config"],
    queryFn: async (): Promise<DailyMixConfig> => {
      const { data, error } = await supabase
        .from("exam_daily_mix_config")
        .select("id, total_questions, weak_topics_weight, mistakes_weight, bookmarks_weight, random_revision_weight")
        .eq("is_active", true)
        .order("created_at", { ascending: true })
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      return (data as DailyMixConfig) ?? FALLBACK_MIX;
    },
    staleTime: STALE,
  });
}

/** Resolves the exam_papers ids that belong to a set of ExamBriefs exams. */
async function resolvePaperIds(exams: ExamMaster[]): Promise<string[]> {
  if (!exams.length) return [];
  const slugs = exams.map((e) => e.slug);
  const names = exams.map((e) => e.exam_name);
  const { data: legacy } = await supabase
    .from("exam_list")
    .select("id")
    .or(`slug.in.(${slugs.join(",")}),exam_name.in.("${names.join('","')}")`);
  const ids = (legacy || []).map((l) => l.id);
  if (!ids.length) return [];
  const { data } = await supabase.from("exam_papers").select("id").in("exam_id", ids);
  return (data || []).map((p) => p.id);
}

function sample<T>(arr: T[], n: number): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy.slice(0, n);
}

export interface DailyMixResult {
  questionIds: string[];
  paperId: string | null;
  examId: string | null;
  composition: { weak: number; mistakes: number; bookmarks: number; random: number };
}

/**
 * Builds today's practice set from the admin-configured weights:
 * weak topics -> past mistakes -> bookmarks -> random revision,
 * with any shortfall topped up from the remaining pool.
 */
export function useBuildDailyMix() {
  const { user } = useAuth();
  return useMutation({
    mutationFn: async (input: { exams: ExamMaster[]; config: DailyMixConfig }): Promise<DailyMixResult> => {
      if (!user) throw new Error("SIGN_IN_REQUIRED");
      const { exams, config } = input;
      const paperIds = await resolvePaperIds(exams);

      const weights = [
        config.weak_topics_weight,
        config.mistakes_weight,
        config.bookmarks_weight,
        config.random_revision_weight,
      ];
      const weightSum = weights.reduce((a, b) => a + b, 0) || 1;
      const quota = weights.map((w) => Math.round((w / weightSum) * config.total_questions));

      // Mistakes + bookmark pools
      let mistakeIds: string[] = [];
      let bookmarkIds: string[] = [];
      let weakIds: string[] = [];

      if (paperIds.length) {
        const { data: attempts } = await supabase
          .from("exam_attempts")
          .select("id")
          .eq("user_id", user.id)
          .in("paper_id", paperIds);
        const attemptIds = (attempts || []).map((a) => a.id);
        if (attemptIds.length) {
          const { data: wrong } = await supabase
            .from("exam_user_answers")
            .select("question_id")
            .in("attempt_id", attemptIds)
            .eq("is_correct", false);
          mistakeIds = Array.from(new Set((wrong || []).map((w) => w.question_id as string)));
        }
      }

      const { data: bm } = await supabase
        .from("exam_bookmarks")
        .select("question_id")
        .eq("user_id", user.id)
        .not("question_id", "is", null);
      bookmarkIds = Array.from(new Set((bm || []).map((b) => b.question_id as string)));

      // Weak topics come from the rolled-up progress table.
      const examIds = exams.map((e) => e.id);
      let weakTopic: string | null = null;
      if (examIds.length) {
        const { data: progress } = await supabase
          .from("exam_progress")
          .select("weakest_topic")
          .eq("user_id", user.id)
          .in("exam_id", examIds)
          .not("weakest_topic", "is", null)
          .limit(1);
        weakTopic = (progress?.[0]?.weakest_topic as string) || null;
      }
      if (weakTopic && paperIds.length) {
        const { data } = await supabase
          .from("exam_questions")
          .select("id")
          .in("paper_id", paperIds)
          .eq("status", "approved")
          .eq("topic", weakTopic)
          .limit(60);
        weakIds = (data || []).map((q) => q.id);
      }

      let randomIds: string[] = [];
      if (paperIds.length) {
        const { data } = await supabase
          .from("exam_questions")
          .select("id")
          .in("paper_id", paperIds)
          .eq("status", "approved")
          .limit(200);
        randomIds = (data || []).map((q) => q.id);
      }

      const picked = new Set<string>();
      const take = (pool: string[], n: number) => {
        const fresh = pool.filter((id) => !picked.has(id));
        const chosen = sample(fresh, Math.max(0, n));
        chosen.forEach((id) => picked.add(id));
        return chosen.length;
      };

      const composition = {
        weak: take(weakIds, quota[0]),
        mistakes: take(mistakeIds, quota[1]),
        bookmarks: take(bookmarkIds, quota[2]),
        random: take(randomIds, quota[3]),
      };
      // Top up any shortfall from the general pool so the set is always full.
      composition.random += take(randomIds, config.total_questions - picked.size);

      const questionIds = Array.from(picked);
      if (!questionIds.length) throw new Error("NO_QUESTIONS");

      const { data: first } = await supabase
        .from("exam_questions")
        .select("paper_id")
        .eq("id", questionIds[0])
        .maybeSingle();

      return {
        questionIds,
        paperId: (first?.paper_id as string) || paperIds[0] || null,
        examId: exams[0]?.id ?? null,
        composition,
      };
    },
  });
}

/* ------------------------------------------------------------------ */
/* Continue learning / attempt history                                 */
/* ------------------------------------------------------------------ */

export interface WorkspaceAttempt {
  attempt_id: string;
  exam_id: string | null;
  exam_slug: string | null;
  exam_name: string | null;
  mode: string;
  state: string;
  total_questions: number;
  correct_answers: number;
  score: number;
  is_completed: boolean;
  started_at: string | null;
  completed_at: string | null;
}

async function hydrateAttempts(userId: string, completed: boolean, limit: number): Promise<WorkspaceAttempt[]> {
  const { data: attempts } = await supabase
    .from("exam_attempts")
    .select("id, total_questions, correct_answers, score, is_completed, started_at, completed_at")
    .eq("user_id", userId)
    .eq("is_completed", completed)
    .order(completed ? "completed_at" : "started_at", { ascending: false })
    .limit(limit);
  const rows = attempts || [];
  if (!rows.length) return [];

  const { data: metas } = await supabase
    .from("exam_attempt_meta")
    .select("attempt_id, exam_id, mode, state")
    .in("attempt_id", rows.map((a) => a.id));
  const metaById = new Map((metas || []).map((m) => [m.attempt_id, m]));

  const examIds = Array.from(
    new Set((metas || []).map((m) => m.exam_id).filter((x): x is string => !!x))
  );
  const examById = new Map<string, { slug: string; exam_name: string }>();
  if (examIds.length) {
    const { data: exams } = await supabase.from("exam_master").select("id, slug, exam_name").in("id", examIds);
    (exams || []).forEach((e) => examById.set(e.id, { slug: e.slug, exam_name: e.exam_name }));
  }

  return rows.map((a) => {
    const meta = metaById.get(a.id);
    const exam = meta?.exam_id ? examById.get(meta.exam_id) : undefined;
    return {
      attempt_id: a.id,
      exam_id: meta?.exam_id ?? null,
      exam_slug: exam?.slug ?? null,
      exam_name: exam?.exam_name ?? null,
      mode: meta?.mode ?? "practice",
      state: meta?.state ?? (a.is_completed ? "submitted" : "in_progress"),
      total_questions: a.total_questions ?? 0,
      correct_answers: a.correct_answers ?? 0,
      score: a.score ?? 0,
      is_completed: !!a.is_completed,
      started_at: a.started_at,
      completed_at: a.completed_at,
    };
  });
}

export function useContinueLearning() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["exam-workspace", "continue", user?.id],
    enabled: !!user,
    queryFn: () => hydrateAttempts(user!.id, false, 3),
    staleTime: 0,
  });
}

export function useAttemptHistory(limit = 10) {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["exam-workspace", "history", user?.id, limit],
    enabled: !!user,
    queryFn: () => hydrateAttempts(user!.id, true, limit),
    staleTime: 30 * 1000,
  });
}

/* ------------------------------------------------------------------ */
/* Personalised timeline + updates                                     */
/* ------------------------------------------------------------------ */

export interface TimelineItem {
  id: string;
  exam_id: string;
  label: string;
  event_date: string | null;
  date_text: string | null;
  status: string | null;
  exam_name?: string;
  exam_slug?: string;
}

export function useMyExamTimeline(examIds: string[]) {
  return useQuery({
    queryKey: ["exam-workspace", "timeline", examIds.join(",")],
    enabled: examIds.length > 0,
    queryFn: async (): Promise<TimelineItem[]> => {
      const { data, error } = await supabase
        .from("exam_important_dates")
        .select("id, exam_id, label, event_date, date_text, status, display_order")
        .in("exam_id", examIds)
        .order("event_date", { ascending: true, nullsFirst: false });
      if (error) throw error;
      const rows = (data || []) as TimelineItem[];
      if (!rows.length) return [];
      const { data: exams } = await supabase
        .from("exam_master")
        .select("id, exam_name, slug")
        .in("id", examIds);
      const byId = new Map((exams || []).map((e) => [e.id, e]));
      return rows.map((r) => ({
        ...r,
        exam_name: byId.get(r.exam_id)?.exam_name,
        exam_slug: byId.get(r.exam_id)?.slug,
      }));
    },
    staleTime: STALE,
  });
}

export interface ExamUpdate {
  id: string;
  title: string;
  slug: string;
  published_at: string | null;
  content_type: string;
  exam_id: string;
}

/** Latest linked news for the exams a student follows. Articles are read-only here. */
export function useMyExamUpdates(examIds: string[], limit = 6) {
  return useQuery({
    queryKey: ["exam-workspace", "updates", examIds.join(","), limit],
    enabled: examIds.length > 0,
    queryFn: async (): Promise<ExamUpdate[]> => {
      const { data: links, error } = await supabase
        .from("exam_article_links")
        .select("article_id, content_type, exam_id, created_at")
        .in("exam_id", examIds)
        .order("created_at", { ascending: false })
        .limit(40);
      if (error) throw error;
      const rows = links || [];
      if (!rows.length) return [];

      const { data: articles } = await supabase
        .from("articles")
        .select("id, title, slug, published_at")
        .in("id", Array.from(new Set(rows.map((l) => l.article_id))))
        .eq("published", true)
        .order("published_at", { ascending: false });
      const byId = new Map((articles || []).map((a) => [a.id, a]));

      const seen = new Set<string>();
      const out: ExamUpdate[] = [];
      for (const l of rows) {
        const a = byId.get(l.article_id);
        if (!a || seen.has(a.id)) continue;
        seen.add(a.id);
        out.push({
          id: a.id,
          title: a.title,
          slug: a.slug,
          published_at: a.published_at,
          content_type: l.content_type,
          exam_id: l.exam_id,
        });
        if (out.length >= limit) break;
      }
      return out;
    },
    staleTime: STALE,
  });
}

/* ------------------------------------------------------------------ */
/* Bookmarks                                                           */
/* ------------------------------------------------------------------ */

export interface WorkspaceBookmark {
  id: string;
  question_id: string | null;
  paper_id: string | null;
  exam_id: string | null;
  created_at: string;
}

export function useMyBookmarks(limit = 20) {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["exam-workspace", "bookmarks", user?.id, limit],
    enabled: !!user,
    queryFn: async (): Promise<WorkspaceBookmark[]> => {
      const { data, error } = await supabase
        .from("exam_bookmarks")
        .select("id, question_id, paper_id, exam_id, created_at")
        .eq("user_id", user!.id)
        .order("created_at", { ascending: false })
        .limit(limit);
      if (error) throw error;
      return (data || []) as WorkspaceBookmark[];
    },
    staleTime: STALE,
  });
}

/* ------------------------------------------------------------------ */
/* One parallel workspace fetch                                        */
/* ------------------------------------------------------------------ */

export interface WorkspaceData {
  preferences: ExamPreference[];
  exams: ExamMaster[];
  goal: DailyGoal;
  activity: ActivityRow[];
  continuing: WorkspaceAttempt[];
  history: WorkspaceAttempt[];
  timeline: TimelineItem[];
  updates: ExamUpdate[];
  bookmarks: WorkspaceBookmark[];
  mixConfig: DailyMixConfig;
}

async function fetchPreferences(userId: string): Promise<ExamPreference[]> {
  const { data } = await supabase
    .from("exam_user_preferences")
    .select("id, exam_id, priority, is_primary")
    .eq("user_id", userId)
    .order("priority", { ascending: false });
  const rows = data || [];
  if (!rows.length) return [];
  const { data: exams } = await supabase
    .from("exam_master")
    .select("*")
    .in("id", rows.map((r) => r.exam_id));
  const byId = new Map((exams || []).map((e) => [e.id, e as unknown as ExamMaster]));
  return rows.map((r) => ({ ...r, exam: byId.get(r.exam_id) ?? null }));
}

async function fetchTimeline(examIds: string[]): Promise<TimelineItem[]> {
  if (!examIds.length) return [];
  const { data } = await supabase
    .from("exam_important_dates")
    .select("id, exam_id, label, event_date, date_text, status")
    .in("exam_id", examIds)
    .order("event_date", { ascending: true, nullsFirst: false });
  const rows = (data || []) as TimelineItem[];
  if (!rows.length) return [];
  const { data: exams } = await supabase.from("exam_master").select("id, exam_name, slug").in("id", examIds);
  const byId = new Map((exams || []).map((e) => [e.id, e]));
  return rows.map((r) => ({
    ...r,
    exam_name: byId.get(r.exam_id)?.exam_name,
    exam_slug: byId.get(r.exam_id)?.slug,
  }));
}

async function fetchUpdates(examIds: string[], limit = 6): Promise<ExamUpdate[]> {
  if (!examIds.length) return [];
  const { data: links } = await supabase
    .from("exam_article_links")
    .select("article_id, content_type, exam_id, created_at")
    .in("exam_id", examIds)
    .order("created_at", { ascending: false })
    .limit(40);
  const rows = links || [];
  if (!rows.length) return [];
  const { data: articles } = await supabase
    .from("articles")
    .select("id, title, slug, published_at")
    .in("id", Array.from(new Set(rows.map((l) => l.article_id))))
    .eq("published", true)
    .order("published_at", { ascending: false });
  const byId = new Map((articles || []).map((a) => [a.id, a]));
  const seen = new Set<string>();
  const out: ExamUpdate[] = [];
  for (const l of rows) {
    const a = byId.get(l.article_id);
    if (!a || seen.has(a.id)) continue;
    seen.add(a.id);
    out.push({
      id: a.id,
      title: a.title,
      slug: a.slug,
      published_at: a.published_at,
      content_type: l.content_type,
      exam_id: l.exam_id,
    });
    if (out.length >= limit) break;
  }
  return out;
}

/** Resolves the mix config for a student: exam override first, then global. */
async function fetchMixConfig(examIds: string[]): Promise<DailyMixConfig> {
  const cols =
    "id, total_questions, weak_topics_weight, mistakes_weight, bookmarks_weight, random_revision_weight, exam_id";
  const { data } = await supabase
    .from("exam_daily_mix_config")
    .select(cols)
    .eq("is_active", true)
    .order("created_at", { ascending: true });
  const rows = (data || []) as (DailyMixConfig & { exam_id: string | null })[];
  const override = rows.find((r) => r.exam_id && examIds.includes(r.exam_id));
  return override || rows.find((r) => !r.exam_id) || FALLBACK_MIX;
}

/**
 * Single entry point for the student dashboard: every card reads from one
 * cached result instead of firing its own sequential queries.
 */
export function useWorkspaceData() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["exam-workspace", "all", user?.id],
    enabled: !!user,
    staleTime: 30 * 1000,
    queryFn: async (): Promise<WorkspaceData> => {
      const userId = user!.id;
      const preferences = await fetchPreferences(userId);
      const exams = preferences.map((p) => p.exam).filter((e): e is ExamMaster => !!e);
      const examIds = exams.map((e) => e.id);

      const since = new Date();
      since.setDate(since.getDate() - 30);

      const [goalRes, activityRes, continuing, history, timeline, updates, bookmarksRes, mixConfig] =
        await Promise.all([
          supabase
            .from("exam_daily_goals")
            .select("questions_target, minutes_target, accuracy_target")
            .eq("user_id", userId)
            .maybeSingle(),
          supabase
            .from("exam_daily_activity")
            .select("activity_date, questions_answered, correct_answers, minutes_practised, attempts_completed")
            .eq("user_id", userId)
            .gte("activity_date", since.toISOString().slice(0, 10))
            .order("activity_date", { ascending: false }),
          hydrateAttempts(userId, false, 3),
          hydrateAttempts(userId, true, 8),
          fetchTimeline(examIds),
          fetchUpdates(examIds),
          supabase
            .from("exam_bookmarks")
            .select("id, question_id, paper_id, exam_id, created_at")
            .eq("user_id", userId)
            .order("created_at", { ascending: false })
            .limit(20),
          fetchMixConfig(examIds),
        ]);

      return {
        preferences,
        exams,
        goal: (goalRes.data as DailyGoal) ?? DEFAULT_GOAL,
        activity: (activityRes.data || []) as ActivityRow[],
        continuing,
        history,
        timeline,
        updates,
        bookmarks: (bookmarksRes.data || []) as WorkspaceBookmark[],
        mixConfig,
      };
    },
  });
}
