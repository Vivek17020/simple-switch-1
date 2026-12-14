import { useEffect, useState } from "react";
import { Check, Star } from "lucide-react";
import { toast } from "@/hooks/use-toast";
import { useExams } from "@/hooks/use-exams";
import { useExamPreferences, useSaveExamPreferences } from "@/hooks/use-exam-workspace";

interface Props {
  /** Rendered as the first-run onboarding step when the student has no exams yet. */
  onDone?: () => void;
  compact?: boolean;
}

export function ExamPreferencePicker({ onDone, compact }: Props) {
  const { data: exams = [], isLoading } = useExams();
  const { data: prefs = [] } = useExamPreferences();
  const save = useSaveExamPreferences();

  const [selected, setSelected] = useState<string[]>([]);
  const [primary, setPrimary] = useState<string | null>(null);
  const [seeded, setSeeded] = useState(false);

  useEffect(() => {
    if (seeded || !prefs.length) return;
    setSelected(prefs.map((p) => p.exam_id));
    setPrimary(prefs.find((p) => p.is_primary)?.exam_id ?? prefs[0]?.exam_id ?? null);
    setSeeded(true);
  }, [prefs, seeded]);

  const toggle = (id: string) => {
    setSelected((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      if (!next.includes(id) && primary === id) setPrimary(next[0] ?? null);
      if (next.includes(id) && !primary) setPrimary(id);
      return next;
    });
  };

  const submit = async () => {
    try {
      await save.mutateAsync({ examIds: selected, primaryId: primary });
      toast({ title: "Preferences saved", description: "Your workspace now follows these exams." });
      onDone?.();
    } catch {
      toast({ title: "Could not save", description: "Please try again.", variant: "destructive" });
    }
  };

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5">
      <h2 className="text-base font-semibold text-slate-900">
        {compact ? "Exams you follow" : "Which exams are you preparing for?"}
      </h2>
      <p className="mt-1 text-sm text-slate-600">
        Pick one or more. Your daily mix, timeline and notifications are built around this choice. Tap the star to set
        your main target.
      </p>

      {isLoading ? (
        <div className="mt-4 h-24 animate-pulse rounded bg-slate-100" />
      ) : (
        <div className="mt-4 flex flex-wrap gap-2">
          {exams.map((exam) => {
            const on = selected.includes(exam.id);
            return (
              <span key={exam.id} className="inline-flex items-center">
                <button
                  type="button"
                  onClick={() => toggle(exam.id)}
                  aria-pressed={on}
                  className={`inline-flex items-center gap-1.5 rounded-l-full border px-3 py-1.5 text-sm transition ${
                    on ? "border-emerald-600 bg-emerald-600 text-white" : "border-slate-300 bg-white text-slate-700 hover:border-emerald-400"
                  }`}
                >
                  {on && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
                  {exam.exam_name}
                </button>
                <button
                  type="button"
                  onClick={() => on && setPrimary(exam.id)}
                  aria-label={`Set ${exam.exam_name} as main target`}
                  disabled={!on}
                  className={`rounded-r-full border border-l-0 px-2 py-1.5 ${
                    primary === exam.id
                      ? "border-amber-400 bg-amber-400 text-white"
                      : "border-slate-300 bg-white text-slate-400 disabled:opacity-40"
                  }`}
                >
                  <Star className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </span>
            );
          })}
        </div>
      )}

      <button
        type="button"
        onClick={submit}
        disabled={save.isPending || selected.length === 0}
        className="mt-4 rounded-md bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
      >
        {save.isPending ? "Saving…" : compact ? "Update exams" : "Build my workspace"}
      </button>
    </section>
  );
}

export default ExamPreferencePicker;
