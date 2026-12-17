import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, Check, Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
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
import {
  MockPaper,
  ReviewQuestion,
  useBulkQuestionStatus,
  useDeleteQuestions,
  useMockQuestions,
  useUpdateMock,
  useUpdateQuestion,
} from "@/hooks/use-exam-mocks";

const OPTIONS = ["a", "b", "c", "d"] as const;

const FLAG_LABELS: Record<string, string> = {
  missing_option: "Missing option",
  duplicate_option: "Duplicate options",
  no_answer_key: "No correct answer",
  missing_correct_answer: "No correct answer",

  invalid_answer: "Invalid answer",
  short_question: "Question looks truncated",
  duplicate_question: "Duplicate question",
  low_confidence: "Low confidence",
};

function QuestionRow({ q }: { q: ReviewQuestion }) {
  const update = useUpdateQuestion();
  const [draft, setDraft] = useState(q);
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    setDraft(q);
    setDirty(false);
  }, [q]);

  const set = <K extends keyof ReviewQuestion>(key: K, value: ReviewQuestion[K]) => {
    setDraft((d) => ({ ...d, [key]: value }));
    setDirty(true);
  };

  const save = async (status?: string) => {
    await update.mutateAsync({
      id: q.id,
      patch: {
        question_text: draft.question_text,
        option_a: draft.option_a,
        option_b: draft.option_b,
        option_c: draft.option_c,
        option_d: draft.option_d,
        correct_option: draft.correct_option,
        explanation: draft.explanation,
        subject: draft.subject,
        topic: draft.topic,
        difficulty: draft.difficulty,
        marks: draft.marks,
        ...(status ? { status } : {}),
      },
    });
    setDirty(false);
    toast.success(status === "approved" ? "Question approved" : "Saved");
  };

  const flags = draft.validation_flags || [];
  const canApprove =
    !!draft.correct_option &&
    OPTIONS.every((o) => (draft[`option_${o}` as keyof ReviewQuestion] as string || "").trim().length > 0) &&
    draft.question_text.trim().length > 0;

  return (
    <div className="rounded-lg border p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Badge variant="outline">Q{draft.question_number}</Badge>
          <Badge variant={draft.status === "approved" ? "default" : "secondary"}>{draft.status}</Badge>
          {typeof draft.extraction_confidence === "number" && (
            <span className="text-xs text-muted-foreground">
              confidence {(draft.extraction_confidence * 100).toFixed(0)}%
            </span>
          )}
        </div>
        {flags.length > 0 && (
          <div className="flex flex-wrap items-center gap-1">
            {flags.map((f) => (
              <span key={f} className="inline-flex items-center gap-1 rounded bg-amber-100 px-2 py-0.5 text-xs text-amber-800">
                <AlertTriangle className="h-3 w-3" /> {FLAG_LABELS[f] || f}
              </span>
            ))}
          </div>
        )}
      </div>

      <Textarea
        value={draft.question_text}
        rows={2}
        onChange={(e) => set("question_text", e.target.value)}
      />

      <div className="grid gap-2 sm:grid-cols-2">
        {OPTIONS.map((o) => (
          <div key={o} className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => set("correct_option", o)}
              className={`h-7 w-7 shrink-0 rounded-full text-xs font-semibold ${
                draft.correct_option === o
                  ? "bg-emerald-600 text-white"
                  : "bg-muted text-muted-foreground hover:bg-muted/70"
              }`}
              aria-label={`Mark option ${o.toUpperCase()} as correct`}
            >
              {o.toUpperCase()}
            </button>
            <Input
              value={(draft[`option_${o}` as keyof ReviewQuestion] as string) || ""}
              onChange={(e) => set(`option_${o}` as keyof ReviewQuestion, e.target.value as never)}
            />
          </div>
        ))}
      </div>

      <Textarea
        value={draft.explanation || ""}
        rows={2}
        placeholder="Explanation (optional)"
        onChange={(e) => set("explanation", e.target.value)}
      />

      <div className="grid gap-2 sm:grid-cols-4">
        <Input
          value={draft.subject || ""}
          placeholder="Subject"
          onChange={(e) => set("subject", e.target.value)}
        />
        <Input value={draft.topic || ""} placeholder="Topic" onChange={(e) => set("topic", e.target.value)} />
        <Select value={draft.difficulty || ""} onValueChange={(v) => set("difficulty", v)}>
          <SelectTrigger><SelectValue placeholder="Difficulty" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="easy">Easy</SelectItem>
            <SelectItem value="medium">Medium</SelectItem>
            <SelectItem value="hard">Hard</SelectItem>
          </SelectContent>
        </Select>
        <Input
          value={draft.marks ?? ""}
          placeholder="Marks override"
          onChange={(e) => set("marks", e.target.value === "" ? null : Number(e.target.value))}
        />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" variant="outline" onClick={() => save()} disabled={!dirty || update.isPending}>
          Save
        </Button>
        <Button size="sm" onClick={() => save("approved")} disabled={!canApprove || update.isPending}>
          <Check className="mr-1 h-3.5 w-3.5" /> Approve
        </Button>
        <Button
          size="sm"
          variant="secondary"
          onClick={() => update.mutate({ id: q.id, patch: { status: "rejected" } })}
        >
          Reject
        </Button>
        {!canApprove && (
          <span className="text-xs text-muted-foreground">
            Needs all four options and a correct answer before it can be approved.
          </span>
        )}
      </div>
    </div>
  );
}

export function MockReviewDialog({ paper, onClose }: { paper: MockPaper; onClose: () => void }) {
  const { data: questions = [], isLoading } = useMockQuestions(paper.id);
  const bulkStatus = useBulkQuestionStatus();
  const removeQuestions = useDeleteQuestions();
  const updateMock = useUpdateMock();

  const [filter, setFilter] = useState<"all" | "flagged" | "needs_review" | "approved">("all");
  const [selected, setSelected] = useState<Set<string>>(new Set());

  const visible = useMemo(() => {
    if (filter === "flagged") return questions.filter((q) => (q.validation_flags || []).length > 0);
    if (filter === "needs_review") return questions.filter((q) => q.status !== "approved");
    if (filter === "approved") return questions.filter((q) => q.status === "approved");
    return questions;
  }, [questions, filter]);

  const approvedCount = questions.filter((q) => q.status === "approved").length;
  const cleanIds = questions
    .filter(
      (q) =>
        q.status !== "approved" &&
        (q.validation_flags || []).length === 0 &&
        !!q.correct_option,
    )
    .map((q) => q.id);
  /** Everything not yet approved — flags and missing answers included. */
  const approvableIds = questions.filter((q) => q.status !== "approved").map((q) => q.id);
  const unanswerableCount = questions.filter((q) => !q.correct_option).length;
  const selectedApprovable = questions.filter((q) => selected.has(q.id)).map((q) => q.id);

  const toggle = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });

  const publish = async () => {
    if (approvedCount === 0) return toast.error("Approve at least one question before publishing");
    await updateMock.mutateAsync({ id: paper.id, patch: { status: "published" } });
    toast.success(`Published with ${approvedCount} approved questions`);
    onClose();
  };

  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-h-[90vh] max-w-5xl overflow-hidden p-0">
        <div className="flex h-[90vh] flex-col">
          <DialogHeader className="border-b p-6 pb-4">
            <DialogTitle>{paper.exam_title || "Mock review"}</DialogTitle>
            <DialogDescription>
              {questions.length} extracted · {approvedCount} approved. Students only ever see approved questions.
            </DialogDescription>
          </DialogHeader>

          <div className="flex flex-wrap items-center gap-2 border-b px-6 py-3">
            {(["all", "flagged", "needs_review", "approved"] as const).map((f) => (
              <Button key={f} size="sm" variant={filter === f ? "default" : "outline"} onClick={() => setFilter(f)}>
                {f === "needs_review" ? "Needs review" : f[0].toUpperCase() + f.slice(1)}
              </Button>
            ))}
            <div className="ml-auto flex flex-wrap items-center gap-2">
              <Button
                size="sm"
                disabled={approvableIds.length === 0 || bulkStatus.isPending}
                onClick={async () => {
                  if (
                    unanswerableCount > 0 &&
                    !window.confirm(
                      `Approve all ${approvableIds.length} questions? ${unanswerableCount} still have no correct answer marked and will score as unanswered until you fix them.`,
                    )
                  )
                    return;
                  await bulkStatus.mutateAsync({ ids: approvableIds, status: "approved" });
                  toast.success(`Approved ${approvableIds.length} questions`);
                }}
              >
                <Check className="mr-1 h-3.5 w-3.5" /> Approve all {approvableIds.length || ""}
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={cleanIds.length === 0 || bulkStatus.isPending}
                onClick={async () => {
                  await bulkStatus.mutateAsync({ ids: cleanIds, status: "approved" });
                  toast.success(`Approved ${cleanIds.length} clean questions`);
                }}
              >
                Approve {cleanIds.length} clean
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={selectedApprovable.length === 0 || bulkStatus.isPending}
                onClick={async () => {
                  await bulkStatus.mutateAsync({ ids: selectedApprovable, status: "approved" });
                  setSelected(new Set());
                  toast.success(`Approved ${selectedApprovable.length} selected`);
                }}
              >
                Approve selected
              </Button>

              <Button
                size="sm"
                variant="destructive"
                disabled={selected.size === 0}
                onClick={async () => {
                  await removeQuestions.mutateAsync([...selected]);
                  setSelected(new Set());
                }}
              >
                <Trash2 className="mr-1 h-3.5 w-3.5" /> Delete {selected.size || ""}
              </Button>
            </div>
          </div>

          <div className="flex-1 space-y-3 overflow-y-auto p-6">
            {isLoading ? (
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" /> Loading questions…
              </div>
            ) : visible.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Nothing here yet. Run extraction on this paper, then review the detected questions.
              </p>
            ) : (
              visible.map((q) => (
                <div key={q.id} className="flex gap-3">
                  <Checkbox
                    checked={selected.has(q.id)}
                    onCheckedChange={() => toggle(q.id)}
                    className="mt-5"
                    aria-label={`Select question ${q.question_number}`}
                  />
                  <div className="flex-1">
                    <QuestionRow q={q} />
                  </div>
                </div>
              ))
            )}
          </div>

          <DialogFooter className="border-t p-4">
            <Button variant="outline" onClick={onClose}>Close</Button>
            <Button
              variant="secondary"
              onClick={() => updateMock.mutate({ id: paper.id, patch: { status: "ready" } })}
            >
              Mark ready
            </Button>
            <Button onClick={publish} disabled={updateMock.isPending}>Publish mock</Button>
          </DialogFooter>
        </div>
      </DialogContent>
    </Dialog>
  );
}
