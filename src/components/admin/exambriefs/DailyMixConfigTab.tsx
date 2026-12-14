import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { Plus, Trash2 } from "lucide-react";

interface MixRow {
  id: string;
  label: string | null;
  exam_id: string | null;
  is_active: boolean;
  total_questions: number;
  weak_topics_weight: number;
  mistakes_weight: number;
  bookmarks_weight: number;
  random_revision_weight: number;
}

const WEIGHT_FIELDS: [keyof MixRow, string][] = [
  ["weak_topics_weight", "Weak topics"],
  ["mistakes_weight", "Past mistakes"],
  ["bookmarks_weight", "Bookmarks"],
  ["random_revision_weight", "Random revision"],
];

function ConfigEditor({ row, examName, onDeleted }: { row: MixRow; examName?: string; onDeleted?: () => void }) {
  const qc = useQueryClient();
  const [draft, setDraft] = useState<MixRow>(row);
  useEffect(() => setDraft(row), [row]);

  const sum =
    draft.weak_topics_weight + draft.mistakes_weight + draft.bookmarks_weight + draft.random_revision_weight || 1;

  const save = useMutation({
    mutationFn: async () => {
      const { error } = await supabase
        .from("exam_daily_mix_config")
        .update({
          total_questions: Math.max(1, draft.total_questions),
          weak_topics_weight: Math.max(0, draft.weak_topics_weight),
          mistakes_weight: Math.max(0, draft.mistakes_weight),
          bookmarks_weight: Math.max(0, draft.bookmarks_weight),
          random_revision_weight: Math.max(0, draft.random_revision_weight),
        })
        .eq("id", draft.id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Daily mix saved");
      qc.invalidateQueries({ queryKey: ["exam-daily-mix-config"] });
      qc.invalidateQueries({ queryKey: ["exam-daily-mix-configs"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const remove = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("exam_daily_mix_config").delete().eq("id", draft.id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Override removed");
      qc.invalidateQueries({ queryKey: ["exam-daily-mix-configs"] });
      qc.invalidateQueries({ queryKey: ["exam-daily-mix-config"] });
      onDeleted?.();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div className="rounded-lg border p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-sm font-semibold">{row.exam_id ? `Override · ${examName || "Exam"}` : "Global default"}</h4>
        {row.exam_id && (
          <Button variant="ghost" size="sm" onClick={() => remove.mutate()} disabled={remove.isPending}>
            <Trash2 className="mr-1.5 h-4 w-4" /> Remove
          </Button>
        )}
      </div>

      <div className="mt-3 grid gap-3 sm:grid-cols-5">
        <div>
          <Label className="text-xs">Questions per session</Label>
          <Input
            type="number"
            min={1}
            value={draft.total_questions}
            onChange={(e) => setDraft({ ...draft, total_questions: Number(e.target.value) })}
          />
        </div>
        {WEIGHT_FIELDS.map(([key, label]) => {
          const value = draft[key] as number;
          return (
            <div key={key as string}>
              <Label className="text-xs">
                {label} <span className="text-muted-foreground">({Math.round((value / sum) * 100)}%)</span>
              </Label>
              <Input
                type="number"
                min={0}
                value={value}
                onChange={(e) => setDraft({ ...draft, [key]: Number(e.target.value) } as MixRow)}
              />
            </div>
          );
        })}
      </div>

      <p className="mt-2 text-xs text-muted-foreground">
        Weights are relative — each bucket gets its share of the {Math.max(1, draft.total_questions)} questions. Any
        shortfall is topped up from general revision.
      </p>

      <Button className="mt-3" size="sm" onClick={() => save.mutate()} disabled={save.isPending}>
        {save.isPending ? "Saving…" : "Save"}
      </Button>
    </div>
  );
}

export function DailyMixConfigTab() {
  const qc = useQueryClient();
  const [newExamId, setNewExamId] = useState("");

  const { data: configs = [], isLoading } = useQuery({
    queryKey: ["exam-daily-mix-configs"],
    queryFn: async (): Promise<MixRow[]> => {
      const { data, error } = await supabase
        .from("exam_daily_mix_config")
        .select(
          "id, label, exam_id, is_active, total_questions, weak_topics_weight, mistakes_weight, bookmarks_weight, random_revision_weight"
        )
        .eq("is_active", true)
        .order("created_at", { ascending: true });
      if (error) throw error;
      return (data || []) as MixRow[];
    },
  });

  const { data: exams = [] } = useQuery({
    queryKey: ["exam-master-min"],
    queryFn: async () => {
      const { data } = await supabase.from("exam_master").select("id, exam_name").order("exam_name");
      return data || [];
    },
  });

  const examNames = new Map(exams.map((e) => [e.id, e.exam_name]));
  const global = configs.find((c) => !c.exam_id);
  const overrides = configs.filter((c) => c.exam_id);

  const addOverride = useMutation({
    mutationFn: async (examId: string) => {
      const base = global;
      const { error } = await supabase.from("exam_daily_mix_config").insert({
        exam_id: examId,
        label: `${examNames.get(examId) || "Exam"} mix`,
        is_active: true,
        total_questions: base?.total_questions ?? 10,
        weak_topics_weight: base?.weak_topics_weight ?? 5,
        mistakes_weight: base?.mistakes_weight ?? 3,
        bookmarks_weight: base?.bookmarks_weight ?? 2,
        random_revision_weight: base?.random_revision_weight ?? 0,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      setNewExamId("");
      qc.invalidateQueries({ queryKey: ["exam-daily-mix-configs"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  if (isLoading) return <div className="h-40 animate-pulse rounded-lg bg-muted" />;

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        Tune what goes into every student&apos;s daily practice set. Exam overrides win over the global default.
      </p>

      {global ? (
        <ConfigEditor row={global} />
      ) : (
        <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
          No global daily mix configuration found.
        </p>
      )}

      {overrides.map((row) => (
        <ConfigEditor key={row.id} row={row} examName={examNames.get(row.exam_id!)} />
      ))}

      <div className="flex flex-wrap items-end gap-2 rounded-lg border border-dashed p-4">
        <div className="min-w-56">
          <Label className="text-xs">Add override for exam</Label>
          <select
            value={newExamId}
            onChange={(e) => setNewExamId(e.target.value)}
            className="mt-1 h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
          >
            <option value="">Select an exam…</option>
            {exams
              .filter((e) => !overrides.some((o) => o.exam_id === e.id))
              .map((e) => (
                <option key={e.id} value={e.id}>
                  {e.exam_name}
                </option>
              ))}
          </select>
        </div>
        <Button size="sm" disabled={!newExamId || addOverride.isPending} onClick={() => addOverride.mutate(newExamId)}>
          <Plus className="mr-1.5 h-4 w-4" /> Add override
        </Button>
      </div>
    </div>
  );
}

export default DailyMixConfigTab;
