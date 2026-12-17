import { useEffect, useState } from "react";
import { Flame, Pencil, Target } from "lucide-react";
import {
  ActivityRow,
  DailyGoal,
  computeStreak,
  todayISO,
  useDailyGoal,
  useRecentActivity,
  useSaveDailyGoal,
} from "@/hooks/use-exam-workspace";

function Ring({ value, target, label, unit }: { value: number; target: number; label: string; unit: string }) {
  const pct = target > 0 ? Math.min(100, Math.round((value / target) * 100)) : 0;
  return (
    <div className="flex flex-col items-center">
      <div
        className="relative h-20 w-20 rounded-full"
        style={{ background: `conic-gradient(hsl(var(--primary)) ${pct * 3.6}deg, rgb(226 232 240) 0deg)` }}
        role="img"
        aria-label={`${label}: ${value} of ${target} ${unit}`}
      >
        <div className="absolute inset-[6px] flex flex-col items-center justify-center rounded-full bg-white">
          <span className="text-sm font-semibold text-slate-900">{value}</span>
          <span className="text-[10px] text-slate-500">/ {target}</span>
        </div>
      </div>
      <span className="mt-2 text-xs font-medium text-slate-600">{label}</span>
    </div>
  );
}

export function GoalCard() {
  const { data: goal } = useDailyGoal();
  const { data: activity = [] } = useRecentActivity();
  const saveGoal = useSaveDailyGoal();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<DailyGoal | null>(null);

  useEffect(() => {
    if (goal && !draft) setDraft(goal);
  }, [goal, draft]);

  const today: ActivityRow | undefined = activity.find((a) => a.activity_date === todayISO());
  const answered = today?.questions_answered ?? 0;
  const minutes = today?.minutes_practised ?? 0;
  const accuracy = answered ? Math.round(((today?.correct_answers ?? 0) / answered) * 100) : 0;
  const streak = computeStreak(activity);
  const g = goal ?? { questions_target: 30, minutes_target: 60, accuracy_target: 80 };

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5">
      <div className="flex items-start justify-between gap-3">
        <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
          <Target className="h-4 w-4 text-emerald-600" aria-hidden="true" /> Today&apos;s goal
        </h2>
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-700">
            <Flame className="h-3.5 w-3.5" aria-hidden="true" /> {streak} day streak
          </span>
          <button
            type="button"
            onClick={() => setEditing((v) => !v)}
            className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-slate-900"
          >
            <Pencil className="h-3.5 w-3.5" aria-hidden="true" /> Edit
          </button>
        </div>
      </div>

      {editing && draft ? (
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          {(
            [
              ["questions_target", "Questions/day"],
              ["minutes_target", "Minutes/day"],
              ["accuracy_target", "Accuracy %"],
            ] as [keyof DailyGoal, string][]
          ).map(([key, label]) => (
            <label key={key} className="text-xs font-medium text-slate-600">
              {label}
              <input
                type="number"
                min={1}
                value={draft[key]}
                onChange={(e) => setDraft({ ...draft, [key]: Number(e.target.value) })}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900"
              />
            </label>
          ))}
          <div className="sm:col-span-3">
            <button
              type="button"
              onClick={async () => {
                await saveGoal.mutateAsync(draft);
                setEditing(false);
              }}
              disabled={saveGoal.isPending}
              className="rounded-md bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              {saveGoal.isPending ? "Saving…" : "Save goal"}
            </button>
          </div>
        </div>
      ) : (
        <div className="mt-4">
          {answered >= g.questions_target && (
            <div className="mb-3 animate-scale-in rounded-lg bg-emerald-50 px-3 py-2 text-center text-sm font-medium text-emerald-800">
              🎉 Daily goal completed · +1 day streak
            </div>
          )}
          <div className="grid grid-cols-3 gap-2">
          <Ring value={answered} target={g.questions_target} label="Questions" unit="questions" />
          <Ring value={minutes} target={g.minutes_target} label="Minutes" unit="minutes" />
          <Ring value={accuracy} target={g.accuracy_target} label="Accuracy" unit="percent" />
          </div>
        </div>
      )}
    </section>
  );
}

export default GoalCard;
