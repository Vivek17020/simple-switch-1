import { useState } from "react";
import { ChevronDown } from "lucide-react";
import type { FunnelStage, NamedCount } from "@/hooks/use-exam-admin-analytics";

function Breakdown({ title, rows, suffix }: { title: string; rows: NamedCount[]; suffix?: string }) {
  if (!rows.length) return null;
  return (
    <div>
      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{title}</p>
      <ul className="mt-1.5 space-y-1">
        {rows.map((r) => (
          <li key={r.id} className="flex items-center justify-between gap-3 text-sm">
            <span className="truncate">{r.name}</span>
            <span className="shrink-0 font-medium tabular-nums">
              {r.count}
              {suffix}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

interface Props {
  stages: FunnelStage[];
  returnedNextDay: { sessions: number; conversionFromPrev: number | null };
}

export function FunnelChart({ stages, returnedNextDay }: Props) {
  const [open, setOpen] = useState<string | null>(null);
  const max = Math.max(1, ...stages.map((s) => s.sessions), returnedNextDay.sessions);

  const rows = [
    ...stages.map((s) => ({
      key: s.step as string,
      label: s.label,
      sessions: s.sessions,
      users: s.users,
      conversion: s.conversionFromPrev,
      stage: s as FunnelStage | null,
    })),
    {
      key: "returned",
      label: "Returned next day",
      sessions: returnedNextDay.sessions,
      users: returnedNextDay.sessions,
      conversion: returnedNextDay.conversionFromPrev,
      stage: null as FunnelStage | null,
    },
  ];

  return (
    <div className="space-y-2">
      {rows.map((row) => {
        const width = Math.max(6, Math.round((row.sessions / max) * 100));
        const expanded = open === row.key;
        const clickable = !!row.stage;
        return (
          <div key={row.key} className="rounded-lg border">
            <button
              type="button"
              onClick={() => clickable && setOpen(expanded ? null : row.key)}
              className="flex w-full items-center gap-3 px-3 py-2.5 text-left disabled:cursor-default"
              disabled={!clickable}
              aria-expanded={expanded}
            >
              <span className="w-40 shrink-0 text-sm font-medium">{row.label}</span>
              <span className="relative h-7 flex-1 overflow-hidden rounded bg-muted">
                <span
                  className="absolute inset-y-0 left-0 rounded bg-primary/80"
                  style={{ width: `${width}%` }}
                  aria-hidden="true"
                />
              </span>
              <span className="w-28 shrink-0 text-right text-sm tabular-nums">
                {row.sessions}
                {row.conversion !== null && (
                  <span className="ml-1 text-xs text-muted-foreground">({row.conversion}%)</span>
                )}
              </span>
              {clickable && (
                <ChevronDown
                  className={`h-4 w-4 shrink-0 text-muted-foreground transition-transform ${expanded ? "rotate-180" : ""}`}
                  aria-hidden="true"
                />
              )}
            </button>

            {expanded && row.stage && (
              <div className="grid gap-4 border-t bg-muted/30 px-4 py-3 sm:grid-cols-3">
                <Breakdown title="Top exams" rows={row.stage.topExams} />
                <Breakdown title="Top articles" rows={row.stage.topArticles} />
                <Breakdown title="Top papers" rows={row.stage.topPapers} />
                {!row.stage.topExams.length && !row.stage.topArticles.length && !row.stage.topPapers.length && (
                  <p className="text-sm text-muted-foreground sm:col-span-3">
                    No source breakdown recorded for this stage yet.
                  </p>
                )}
                <p className="text-xs text-muted-foreground sm:col-span-3">
                  {row.stage.users} signed-in students reached this stage.
                </p>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

export default FunnelChart;
