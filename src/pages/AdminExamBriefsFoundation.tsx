import { useMemo, useState } from "react";
import { Helmet } from "react-helmet-async";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import {
  ACTIVE_TARGET_SLUGS,
  DONE_STATES,
  passesPublishGate,
  slotsForCategory,
  useBlueprintItems,
  useContentStatus,
  useFoundationExams,
  useSetExamStatus,
  useUpsertContentStatus,
  type BlueprintItem,
  type ContentSource,
  type ContentState,
  type ContentStatusRow,
  type FoundationExam,
  type SlotPriority,
} from "@/hooks/use-exam-foundation";

const STATES: ContentState[] = [
  "missing",
  "researching",
  "draft",
  "review",
  "approved",
  "published",
  "stale",
  "archived",
];

const SOURCES: ContentSource[] = ["manual", "extracted", "ai_drafted"];

const STATE_CELL: Record<ContentState, string> = {
  missing: "bg-slate-100 text-slate-500 border-slate-200",
  researching: "bg-sky-100 text-sky-800 border-sky-200",
  draft: "bg-amber-100 text-amber-900 border-amber-200",
  review: "bg-orange-100 text-orange-900 border-orange-200",
  approved: "bg-emerald-100 text-emerald-900 border-emerald-200",
  published: "bg-emerald-600 text-white border-emerald-700",
  stale: "bg-rose-100 text-rose-900 border-rose-200",
  archived: "bg-slate-200 text-slate-500 border-slate-300",
};

const STATE_ABBR: Record<ContentState, string> = {
  missing: "—",
  researching: "R",
  draft: "D",
  review: "V",
  approved: "A",
  published: "P",
  stale: "S",
  archived: "X",
};

type PriorityFilter = "all" | SlotPriority;

export default function AdminExamBriefsFoundation() {
  const { toast } = useToast();
  const { data: exams = [], isLoading: examsLoading } = useFoundationExams();
  const { data: blueprint = [], isLoading: bpLoading } = useBlueprintItems();
  const { data: statuses = [] } = useContentStatus();
  const upsert = useUpsertContentStatus();
  const setExamStatus = useSetExamStatus();

  const [priorityFilter, setPriorityFilter] = useState<PriorityFilter>("all");
  const [targetsOnly, setTargetsOnly] = useState(true);
  const [editing, setEditing] = useState<{
    exam: FoundationExam;
    slot: BlueprintItem;
    current?: ContentStatusRow;
  } | null>(null);
  const [form, setForm] = useState<{
    state: ContentState;
    source: ContentSource;
    notes: string;
  }>({ state: "missing", source: "manual", notes: "" });

  const statusIndex = useMemo(() => {
    const map = new Map<string, ContentStatusRow>();
    for (const s of statuses) map.set(`${s.exam_id}:${s.slot_key}`, s);
    return map;
  }, [statuses]);

  const visibleExams = useMemo(
    () => (targetsOnly ? exams.filter((e) => ACTIVE_TARGET_SLUGS.includes(e.slug)) : exams),
    [exams, targetsOnly]
  );

  const openCell = (exam: FoundationExam, slot: BlueprintItem) => {
    const current = statusIndex.get(`${exam.id}:${slot.slot_key}`);
    setEditing({ exam, slot, current });
    setForm({
      state: current?.state ?? "missing",
      source: current?.source ?? "manual",
      notes: current?.notes ?? "",
    });
  };

  const save = async () => {
    if (!editing) return;
    try {
      await upsert.mutateAsync({
        exam_id: editing.exam.id,
        slot_key: editing.slot.slot_key,
        state: form.state,
        source: form.source,
        notes: form.notes || null,
      });
      toast({ title: "Slot updated", description: `${editing.exam.exam_name} — ${editing.slot.label}` });
      setEditing(null);
    } catch (e) {
      toast({
        title: "Could not save",
        description: e instanceof Error ? e.message : "Unknown error",
        variant: "destructive",
      });
    }
  };

  const publish = async (exam: FoundationExam, publishIt: boolean) => {
    try {
      await setExamStatus.mutateAsync({ examId: exam.id, status: publishIt ? "published" : "active" });
      toast({
        title: publishIt ? "Exam published" : "Exam unpublished",
        description: exam.exam_name,
      });
    } catch (e) {
      toast({
        title: "Could not change status",
        description: e instanceof Error ? e.message : "Unknown error",
        variant: "destructive",
      });
    }
  };

  if (examsLoading || bpLoading) {
    return <div className="p-6 text-sm text-muted-foreground">Loading foundation matrix…</div>;
  }

  return (
    <div className="space-y-6 p-2 sm:p-4">
      <Helmet>
        <title>ExamBriefs Foundation Matrix | Admin</title>
        <meta name="robots" content="noindex, nofollow" />
      </Helmet>

      <header className="space-y-1">
        <h1 className="text-2xl font-bold">ExamBriefs Foundation</h1>
        <p className="text-sm text-muted-foreground">
          Completeness matrix per exam × content slot. An exam can only be published when every
          required P0 slot is approved or published.
        </p>
      </header>

      <div className="flex flex-wrap items-center gap-3">
        <Select value={priorityFilter} onValueChange={(v) => setPriorityFilter(v as PriorityFilter)}>
          <SelectTrigger className="w-44">
            <SelectValue placeholder="Priority" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All priorities</SelectItem>
            <SelectItem value="P0">P0 only</SelectItem>
            <SelectItem value="P1">P1 only</SelectItem>
            <SelectItem value="P2">P2 only</SelectItem>
          </SelectContent>
        </Select>
        <Button variant={targetsOnly ? "default" : "outline"} onClick={() => setTargetsOnly((v) => !v)}>
          {targetsOnly ? "Showing 5 active targets" : "Showing all exams"}
        </Button>
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          {STATES.map((s) => (
            <span key={s} className={`rounded border px-2 py-0.5 ${STATE_CELL[s]}`}>
              {STATE_ABBR[s]} {s}
            </span>
          ))}
        </div>
      </div>

      {visibleExams.map((exam) => {
        const allSlots = slotsForCategory(blueprint, exam.category);
        const slots =
          priorityFilter === "all" ? allSlots : allSlots.filter((s) => s.priority === priorityFilter);
        const bySlot = new Map<string, ContentStatusRow>();
        for (const s of allSlots) {
          const st = statusIndex.get(`${exam.id}:${s.slot_key}`);
          if (st) bySlot.set(s.slot_key, st);
        }
        const done = allSlots.filter((s) => {
          const st = bySlot.get(s.slot_key);
          return st ? DONE_STATES.includes(st.state) : false;
        }).length;
        const gateOpen = passesPublishGate(allSlots, bySlot);
        const isPublished = exam.status === "published";

        return (
          <Card key={exam.id}>
            <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 space-y-0">
              <div>
                <CardTitle className="text-base">
                  {exam.exam_name}{" "}
                  <span className="text-xs font-normal text-muted-foreground">
                    {exam.category} · priority {exam.priority}
                  </span>
                </CardTitle>
                <p className="text-xs text-muted-foreground mt-1">
                  {done}/{allSlots.length} slots complete
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Badge variant={isPublished ? "default" : "secondary"}>{exam.status}</Badge>
                {isPublished ? (
                  <Button size="sm" variant="outline" onClick={() => publish(exam, false)}>
                    Unpublish
                  </Button>
                ) : (
                  <Button size="sm" disabled={!gateOpen} onClick={() => publish(exam, true)}>
                    {gateOpen ? "Publish hub" : "P0 incomplete"}
                  </Button>
                )}
              </div>
            </CardHeader>
            <CardContent>
              <div className="flex flex-wrap gap-2">
                {slots.map((slot) => {
                  const st = bySlot.get(slot.slot_key);
                  const state = st?.state ?? "missing";
                  return (
                    <button
                      key={slot.slot_key}
                      type="button"
                      onClick={() => openCell(exam, slot)}
                      className={`rounded-md border px-2.5 py-1.5 text-left text-xs transition hover:opacity-80 ${STATE_CELL[state]}`}
                      title={`${slot.label} · ${slot.kind} · ${slot.priority}`}
                    >
                      <span className="font-semibold">{STATE_ABBR[state]}</span>{" "}
                      <span>{slot.label}</span>{" "}
                      <span className="opacity-70">({slot.priority})</span>
                    </button>
                  );
                })}
              </div>
            </CardContent>
          </Card>
        );
      })}

      <Dialog open={!!editing} onOpenChange={(open) => !open && setEditing(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {editing?.slot.label} — {editing?.exam.exam_name}
            </DialogTitle>
            <DialogDescription>
              {editing?.slot.kind} slot · {editing?.slot.priority}
              {editing?.slot.required ? " · required" : " · optional"}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label>Lifecycle state</Label>
              <Select value={form.state} onValueChange={(v) => setForm((f) => ({ ...f, state: v as ContentState }))}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {STATES.map((s) => (
                    <SelectItem key={s} value={s}>
                      {s}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label>Source</Label>
              <Select value={form.source} onValueChange={(v) => setForm((f) => ({ ...f, source: v as ContentSource }))}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {SOURCES.map((s) => (
                    <SelectItem key={s} value={s}>
                      {s}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label>Notes</Label>
              <Textarea
                value={form.notes}
                onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
                placeholder="Where the data came from, what is still missing…"
                rows={3}
              />
            </div>

            {editing?.current?.last_verified_at && (
              <p className="text-xs text-muted-foreground">
                Last verified {new Date(editing.current.last_verified_at).toLocaleString("en-IN")}
              </p>
            )}
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setEditing(null)}>
              Cancel
            </Button>
            <Button onClick={save} disabled={upsert.isPending}>
              {upsert.isPending ? "Saving…" : "Save"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
