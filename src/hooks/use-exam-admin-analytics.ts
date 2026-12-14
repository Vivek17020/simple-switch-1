/**
 * Admin analytics for ExamBriefs.
 * Every query runs in parallel and is rolled up on the client so the
 * admin dashboard needs a single React Query cache entry per range.
 */
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { FUNNEL_STEPS, type FunnelStep } from "@/lib/exam-funnel";

export type AdminRange = "today" | "7d" | "30d";

export const RANGE_LABELS: Record<AdminRange, string> = {
  today: "Today",
  "7d": "Last 7 days",
  "30d": "Last 30 days",
};

export function rangeStart(range: AdminRange): Date {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  if (range === "7d") d.setDate(d.getDate() - 6);
  if (range === "30d") d.setDate(d.getDate() - 29);
  return d;
}

interface FunnelEvent {
  step: string;
  session_id: string | null;
  user_id: string | null;
  exam_id: string | null;
  article_id: string | null;
  paper_id: string | null;
  created_at: string;
}

interface ActivityRow {
  user_id: string;
  activity_date: string;
  questions_answered: number;
  correct_answers: number;
  minutes_practised: number;
  attempts_completed: number;
}

export interface NamedCount {
  id: string;
  name: string;
  count: number;
  secondary?: string;
}

export interface FunnelStage {
  step: FunnelStep;
  label: string;
  sessions: number;
  users: number;
  conversionFromPrev: number | null;
  topExams: NamedCount[];
  topArticles: NamedCount[];
  topPapers: NamedCount[];
}

export interface AdminAnalytics {
  kpi: {
    activeStudents: number;
    sessions: number;
    questions: number;
    accuracy: number;
    minutes: number;
    topExam: string;
    topTopic: string;
  };
  daily: Array<{
    date: string;
    activeUsers: number;
    sessions: number;
    questions: number;
    accuracy: number;
  }>;
  funnel: FunnelStage[];
  returnedNextDay: { sessions: number; conversionFromPrev: number | null };
  content: {
    topArticlesByViews: NamedCount[];
    topArticlesDrivingPractice: NamedCount[];
    topHubs: NamedCount[];
    topPapers: NamedCount[];
    bestConvertingArticles: NamedCount[];
    topReturningExams: NamedCount[];
  };
  revenue: {
    registeredUsers: number;
    returningUsers7d: number;
    sessionsPerUser: number;
    avgSessionMinutes: number;
    articleToPracticePct: number;
    practiceToReturnPct: number;
    returningStudentPct: number;
  };
}

const STEP_LABELS: Record<FunnelStep, string> = {
  article: "News article",
  exam_hub: "Exam hub",
  papers: "Papers",
  practice_start: "Practice start",
  practice_submit: "Practice submit",
  result: "Result",
  dashboard: "Dashboard",
};

function topN(map: Map<string, number>, names: Map<string, string>, n = 5): NamedCount[] {
  return Array.from(map.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, n)
    .map(([id, count]) => ({ id, name: names.get(id) || "Unknown", count }));
}

function bump(map: Map<string, number>, key: string | null | undefined, by = 1) {
  if (!key) return;
  map.set(key, (map.get(key) || 0) + by);
}

export function useExamAdminAnalytics(range: AdminRange) {
  return useQuery({
    queryKey: ["exam-admin-analytics", range],
    staleTime: 60 * 1000,
    queryFn: async (): Promise<AdminAnalytics> => {
      const from = rangeStart(range);
      const fromISO = from.toISOString();
      const fromDate = fromISO.slice(0, 10);
      // one extra day so "returned next day" can be measured for the last day
      const nextDayCutoff = new Date();
      nextDayCutoff.setDate(nextDayCutoff.getDate() + 1);

      const [eventsRes, activityRes, usersRes, progressRes] = await Promise.all([
        supabase
          .from("exam_funnel_events")
          .select("step, session_id, user_id, exam_id, article_id, paper_id, created_at")
          .gte("created_at", fromISO)
          .order("created_at", { ascending: true })
          .limit(10000),
        supabase
          .from("exam_daily_activity")
          .select("user_id, activity_date, questions_answered, correct_answers, minutes_practised, attempts_completed")
          .gte("activity_date", fromDate)
          .limit(10000),
        supabase.from("profiles").select("id", { count: "exact", head: true }),
        supabase
          .from("exam_progress")
          .select("exam_id, weakest_topic, questions_attempted")
          .not("weakest_topic", "is", null)
          .limit(2000),
      ]);

      const events = (eventsRes.data || []) as FunnelEvent[];
      const activity = (activityRes.data || []) as ActivityRow[];
      const registeredUsers = usersRes.count ?? 0;
      const progress = progressRes.data || [];

      /* ---------- lookups ---------- */
      const examIds = new Set<string>();
      const articleIds = new Set<string>();
      const paperIds = new Set<string>();
      events.forEach((e) => {
        if (e.exam_id) examIds.add(e.exam_id);
        if (e.article_id) articleIds.add(e.article_id);
        if (e.paper_id) paperIds.add(e.paper_id);
      });
      progress.forEach((p) => p.exam_id && examIds.add(p.exam_id));

      const [examsRes, articlesRes, papersRes] = await Promise.all([
        examIds.size
          ? supabase.from("exam_master").select("id, exam_name").in("id", Array.from(examIds))
          : Promise.resolve({ data: [] as { id: string; exam_name: string }[] }),
        articleIds.size
          ? supabase.from("articles").select("id, title").in("id", Array.from(articleIds))
          : Promise.resolve({ data: [] as { id: string; title: string }[] }),
        paperIds.size
          ? supabase.from("exam_papers").select("id, exam_title, year").in("id", Array.from(paperIds))
          : Promise.resolve({ data: [] as { id: string; exam_title: string | null; year: number | null }[] }),
      ]);

      const examNames = new Map((examsRes.data || []).map((e) => [e.id, e.exam_name]));
      const articleNames = new Map((articlesRes.data || []).map((a) => [a.id, a.title]));
      const paperNames = new Map(
        (papersRes.data || []).map((p) => [p.id, `${p.exam_title || "Paper"}${p.year ? ` ${p.year}` : ""}`])
      );

      /* ---------- KPIs ---------- */
      const activeStudents = new Set(activity.filter((a) => a.questions_answered > 0).map((a) => a.user_id)).size;
      const sessions = activity.reduce((s, a) => s + (a.attempts_completed || 0), 0);
      const questions = activity.reduce((s, a) => s + (a.questions_answered || 0), 0);
      const correct = activity.reduce((s, a) => s + (a.correct_answers || 0), 0);
      const minutes = activity.reduce((s, a) => s + (a.minutes_practised || 0), 0);
      const accuracy = questions ? Math.round((correct / questions) * 100) : 0;

      const practiceByExam = new Map<string, number>();
      events
        .filter((e) => e.step === "practice_start" || e.step === "practice_submit")
        .forEach((e) => bump(practiceByExam, e.exam_id));
      const topExam = topN(practiceByExam, examNames, 1)[0]?.name || "—";

      const topicCount = new Map<string, number>();
      progress.forEach((p) => p.weakest_topic && bump(topicCount, p.weakest_topic));
      const topTopic =
        Array.from(topicCount.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] || "—";

      /* ---------- daily series ---------- */
      const byDate = new Map<string, { users: Set<string>; sessions: number; questions: number; correct: number }>();
      activity.forEach((a) => {
        const row = byDate.get(a.activity_date) || { users: new Set<string>(), sessions: 0, questions: 0, correct: 0 };
        row.users.add(a.user_id);
        row.sessions += a.attempts_completed || 0;
        row.questions += a.questions_answered || 0;
        row.correct += a.correct_answers || 0;
        byDate.set(a.activity_date, row);
      });
      const daily = Array.from(byDate.entries())
        .sort((a, b) => a[0].localeCompare(b[0]))
        .map(([date, r]) => ({
          date,
          activeUsers: r.users.size,
          sessions: r.sessions,
          questions: r.questions,
          accuracy: r.questions ? Math.round((r.correct / r.questions) * 100) : 0,
        }));

      /* ---------- funnel ---------- */
      const sessionSteps = new Map<string, Set<string>>();
      events.forEach((e) => {
        const key = e.session_id || e.user_id || "anon";
        const set = sessionSteps.get(key) || new Set<string>();
        set.add(e.step);
        sessionSteps.set(key, set);
      });

      const funnel: FunnelStage[] = FUNNEL_STEPS.map((step) => {
        const stepEvents = events.filter((e) => e.step === step);
        const sessionsAt = new Set(stepEvents.map((e) => e.session_id || e.user_id || "anon")).size;
        const usersAt = new Set(stepEvents.map((e) => e.user_id).filter(Boolean) as string[]).size;

        const examMap = new Map<string, number>();
        const articleMap = new Map<string, number>();
        const paperMap = new Map<string, number>();
        stepEvents.forEach((e) => {
          bump(examMap, e.exam_id);
          bump(articleMap, e.article_id);
          bump(paperMap, e.paper_id);
        });

        return {
          step,
          label: STEP_LABELS[step],
          sessions: sessionsAt,
          users: usersAt,
          conversionFromPrev: null as number | null,
          topExams: topN(examMap, examNames),
          topArticles: topN(articleMap, articleNames),
          topPapers: topN(paperMap, paperNames),
        };
      });
      funnel.forEach((stage, i) => {
        if (i === 0) return;
        const prev = funnel[i - 1].sessions;
        stage.conversionFromPrev = prev ? Math.round((stage.sessions / prev) * 100) : 0;
      });

      // returned next day: users active on day N and N+1
      const userDates = new Map<string, Set<string>>();
      activity.forEach((a) => {
        const set = userDates.get(a.user_id) || new Set<string>();
        set.add(a.activity_date);
        userDates.set(a.user_id, set);
      });
      let returnedUsers = 0;
      userDates.forEach((dates) => {
        const sorted = Array.from(dates).sort();
        for (let i = 1; i < sorted.length; i++) {
          const diff =
            (new Date(sorted[i]).getTime() - new Date(sorted[i - 1]).getTime()) / 86400000;
          if (diff === 1) {
            returnedUsers += 1;
            break;
          }
        }
      });
      const dashboardSessions = funnel[funnel.length - 1]?.sessions || 0;
      const returnedNextDay = {
        sessions: returnedUsers,
        conversionFromPrev: dashboardSessions ? Math.round((returnedUsers / dashboardSessions) * 100) : 0,
      };

      /* ---------- content performance ---------- */
      const articleViews = new Map<string, number>();
      events.filter((e) => e.step === "article").forEach((e) => bump(articleViews, e.article_id));

      // article -> practice attribution by session
      const sessionArticle = new Map<string, string>();
      events.forEach((e) => {
        const key = e.session_id || e.user_id || "anon";
        if (e.step === "article" && e.article_id && !sessionArticle.has(key)) sessionArticle.set(key, e.article_id);
      });
      const articlePractice = new Map<string, number>();
      const practiceSessions = new Set(
        events.filter((e) => e.step === "practice_start").map((e) => e.session_id || e.user_id || "anon")
      );
      sessionArticle.forEach((articleId, sessionKey) => {
        if (practiceSessions.has(sessionKey)) bump(articlePractice, articleId);
      });

      const articleSessions = new Map<string, number>();
      sessionArticle.forEach((articleId) => bump(articleSessions, articleId));
      const bestConvertingArticles: NamedCount[] = Array.from(articleSessions.entries())
        .filter(([, total]) => total >= 3)
        .map(([id, total]) => ({
          id,
          name: articleNames.get(id) || "Unknown",
          count: Math.round(((articlePractice.get(id) || 0) / total) * 100),
          secondary: `${articlePractice.get(id) || 0}/${total} sessions`,
        }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 5);

      const hubViews = new Map<string, number>();
      events.filter((e) => e.step === "exam_hub").forEach((e) => bump(hubViews, e.exam_id));

      const paperViews = new Map<string, number>();
      events.filter((e) => e.step === "papers" || e.step === "practice_start").forEach((e) => bump(paperViews, e.paper_id));

      const examReturningUsers = new Map<string, Set<string>>();
      events.forEach((e) => {
        if (!e.exam_id || !e.user_id) return;
        const set = examReturningUsers.get(e.exam_id) || new Set<string>();
        set.add(e.user_id);
        examReturningUsers.set(e.exam_id, set);
      });
      const topReturningExams: NamedCount[] = Array.from(examReturningUsers.entries())
        .map(([id, users]) => ({ id, name: examNames.get(id) || "Unknown", count: users.size }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 5);

      /* ---------- revenue readiness ---------- */
      const distinctActive = new Set(activity.map((a) => a.user_id)).size;
      const articleSessionsTotal = new Set(
        events.filter((e) => e.step === "article").map((e) => e.session_id || e.user_id || "anon")
      ).size;
      const practiceSessionsTotal = practiceSessions.size;

      const revenue = {
        registeredUsers,
        returningUsers7d: returnedUsers,
        sessionsPerUser: distinctActive ? Number((sessions / distinctActive).toFixed(1)) : 0,
        avgSessionMinutes: sessions ? Number((minutes / sessions).toFixed(1)) : 0,
        articleToPracticePct: articleSessionsTotal
          ? Math.round((articlePractice.size / articleSessionsTotal) * 100)
          : 0,
        practiceToReturnPct: practiceSessionsTotal
          ? Math.round((returnedUsers / practiceSessionsTotal) * 100)
          : 0,
        returningStudentPct: distinctActive ? Math.round((returnedUsers / distinctActive) * 100) : 0,
      };

      return {
        kpi: { activeStudents, sessions, questions, accuracy, minutes, topExam, topTopic },
        daily,
        funnel,
        returnedNextDay,
        content: {
          topArticlesByViews: topN(articleViews, articleNames),
          topArticlesDrivingPractice: topN(articlePractice, articleNames),
          topHubs: topN(hubViews, examNames),
          topPapers: topN(paperViews, paperNames),
          bestConvertingArticles,
          topReturningExams,
        },
        revenue,
      };
    },
  });
}
