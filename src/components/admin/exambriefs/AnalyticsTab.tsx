import { useState } from "react";
import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  RANGE_LABELS,
  useExamAdminAnalytics,
  type AdminRange,
  type NamedCount,
} from "@/hooks/use-exam-admin-analytics";
import { FunnelChart } from "./FunnelChart";

function Kpi({ label, value, hint }: { label: string; value: string | number; hint?: string }) {
  return (
    <div className="rounded-lg border p-4">
      <p className="text-xs uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="mt-1 text-2xl font-bold tabular-nums">{value}</p>
      {hint && <p className="mt-0.5 truncate text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

function ListCard({ title, rows, suffix, empty }: { title: string; rows: NamedCount[]; suffix?: string; empty: string }) {
  return (
    <div className="rounded-lg border p-4">
      <h4 className="text-sm font-semibold">{title}</h4>
      {rows.length === 0 ? (
        <p className="mt-2 text-sm text-muted-foreground">{empty}</p>
      ) : (
        <ul className="mt-2 space-y-1.5">
          {rows.map((r) => (
            <li key={r.id} className="flex items-start justify-between gap-3 text-sm">
              <span className="min-w-0 flex-1 truncate">{r.name}</span>
              <span className="shrink-0 text-right font-medium tabular-nums">
                {r.count}
                {suffix}
                {r.secondary && <span className="block text-[11px] font-normal text-muted-foreground">{r.secondary}</span>}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function AnalyticsTab() {
  const [range, setRange] = useState<AdminRange>("7d");
  const { data, isLoading } = useExamAdminAnalytics(range);

  const exportCsv = () => {
    if (!data) return;
    const lines: string[] = [];
    lines.push("Daily metrics");
    lines.push("date,active_users,sessions,questions,accuracy_pct");
    data.daily.forEach((d) => lines.push([d.date, d.activeUsers, d.sessions, d.questions, d.accuracy].join(",")));
    lines.push("");
    lines.push("Funnel");
    lines.push("stage,sessions,users,conversion_from_previous_pct");
    data.funnel.forEach((f) => lines.push([f.label, f.sessions, f.users, f.conversionFromPrev ?? ""].join(",")));
    lines.push(
      ["Returned next day", data.returnedNextDay.sessions, data.returnedNextDay.sessions, data.returnedNextDay.conversionFromPrev ?? ""].join(",")
    );
    lines.push("");
    lines.push("Revenue readiness");
    Object.entries(data.revenue).forEach(([k, v]) => lines.push(`${k},${v}`));

    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `exambriefs-analytics-${range}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs value={range} onValueChange={(v) => setRange(v as AdminRange)}>
          <TabsList>
            {(Object.keys(RANGE_LABELS) as AdminRange[]).map((r) => (
              <TabsTrigger key={r} value={r}>
                {RANGE_LABELS[r]}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
        <Button variant="outline" size="sm" onClick={exportCsv} disabled={!data}>
          <Download className="mr-2 h-4 w-4" /> Export CSV
        </Button>
      </div>

      {isLoading || !data ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="h-24 animate-pulse rounded-lg bg-muted" />
          ))}
        </div>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Kpi label="Students active" value={data.kpi.activeStudents} />
            <Kpi label="Practice sessions" value={data.kpi.sessions} />
            <Kpi label="Questions solved" value={data.kpi.questions} />
            <Kpi label="Average accuracy" value={`${data.kpi.accuracy}%`} />
            <Kpi label="Minutes practised" value={data.kpi.minutes} />
            <Kpi label="Most practised exam" value={data.kpi.topExam} />
            <Kpi label="Most practised topic" value={data.kpi.topTopic} />
            <Kpi label="Sessions / student" value={data.revenue.sessionsPerUser} />
          </div>

          <section>
            <h3 className="mb-2 text-sm font-semibold">Student journey</h3>
            <FunnelChart stages={data.funnel} returnedNextDay={data.returnedNextDay} />
            <p className="mt-2 text-xs text-muted-foreground">
              Click any stage to see which exams, articles and papers brought students there.
            </p>
          </section>

          <section>
            <h3 className="mb-2 text-sm font-semibold">Content performance</h3>
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              <ListCard title="Top articles by views" rows={data.content.topArticlesByViews} empty="No article views tracked yet." />
              <ListCard
                title="Articles driving practice"
                rows={data.content.topArticlesDrivingPractice}
                empty="No article has led to a practice session yet."
              />
              <ListCard
                title="Best converting articles"
                rows={data.content.bestConvertingArticles}
                suffix="%"
                empty="Not enough sessions to compute conversion."
              />
              <ListCard title="Top exam hubs" rows={data.content.topHubs} empty="No hub visits tracked yet." />
              <ListCard title="Top previous papers" rows={data.content.topPapers} empty="No paper activity yet." />
              <ListCard
                title="Exams with most returning users"
                rows={data.content.topReturningExams}
                empty="No repeat visits tracked yet."
              />
            </div>
          </section>

          <section>
            <h3 className="mb-2 text-sm font-semibold">Revenue readiness</h3>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Kpi label="Registered users" value={data.revenue.registeredUsers} />
              <Kpi label="Returning users" value={data.revenue.returningUsers7d} hint="Active on two consecutive days" />
              <Kpi label="Avg session length" value={`${data.revenue.avgSessionMinutes} min`} />
              <Kpi label="Article → practice" value={`${data.revenue.articleToPracticePct}%`} />
              <Kpi label="Practice → return" value={`${data.revenue.practiceToReturnPct}%`} />
              <Kpi label="Returning students" value={`${data.revenue.returningStudentPct}%`} />
            </div>
          </section>
        </>
      )}
    </div>
  );
}

export default AnalyticsTab;
