import { useMemo, useState } from "react";
import { AlertTriangle, FileUp, Loader2, Play, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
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
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { supabase } from "@/integrations/supabase/client";
import { useExams } from "@/hooks/use-exams";
import {
  MockPaper,
  useCreateMock,
  useDeleteMock,
  useMockPapers,
  useUpdateMock,
} from "@/hooks/use-exam-mocks";
import { MockReviewDialog } from "./MockReviewDialog";
import { MockExtractDialog } from "./MockExtractDialog";


const BUCKET = "exam-papers";

async function uploadPdf(file: File): Promise<string> {
  const safe = file.name.replace(/[^a-zA-Z0-9._-]/g, "-").toLowerCase();
  const path = `mocks/${Date.now()}-${safe}`;
  const { error } = await supabase.storage.from(BUCKET).upload(path, file, {
    contentType: file.type || "application/pdf",
    upsert: false,
  });
  if (error) throw error;
  // Stored as a private reference; the parser signs it server-side.
  return `${BUCKET}/${path}`;
}

const statusTone: Record<string, string> = {
  draft: "secondary",
  ready: "outline",
  published: "default",
};

export function MockTestsTab() {
  const { data: exams = [] } = useExams();
  const { data: mocks = [], isLoading } = useMockPapers();
  const createMock = useCreateMock();
  const updateMock = useUpdateMock();
  const deleteMock = useDeleteMock();

  const [open, setOpen] = useState(false);
  const [reviewing, setReviewing] = useState<MockPaper | null>(null);
  const [extracting, setExtracting] = useState<MockPaper | null>(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    examId: "",
    title: "",
    year: String(new Date().getFullYear()),
    tier: "",
    duration: "60",
    marks: "2",
    negative: "0.5",
  });
  const [paperFile, setPaperFile] = useState<File | null>(null);
  const [keyFile, setKeyFile] = useState<File | null>(null);

  const examById = useMemo(() => new Map(exams.map((e) => [e.id, e])), [exams]);

  const reset = () => {
    setForm({ examId: "", title: "", year: String(new Date().getFullYear()), tier: "", duration: "60", marks: "2", negative: "0.5" });
    setPaperFile(null);
    setKeyFile(null);
  };

  const handleCreate = async () => {
    const exam = examById.get(form.examId);
    if (!exam) return toast.error("Choose an exam");
    if (!form.title.trim()) return toast.error("Give the mock a name");
    if (!paperFile) return toast.error("Upload the question PDF");

    setSaving(true);
    try {
      const fileUrl = await uploadPdf(paperFile);
      const answerKeyUrl = keyFile ? await uploadPdf(keyFile) : null;
      await createMock.mutateAsync({
        exam: { id: exam.id, slug: exam.slug, exam_name: exam.exam_name, category: exam.category },
        title: form.title.trim(),
        year: form.year ? Number(form.year) : null,
        tier: form.tier.trim() || null,
        fileUrl,
        answerKeyUrl,
        durationMinutes: form.duration ? Number(form.duration) : null,
        marksPerQuestion: form.marks ? Number(form.marks) : null,
        negativeMarking: form.negative ? Number(form.negative) : null,
      });
      toast.success("Draft mock created. Run extraction next.");
      setOpen(false);
      reset();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not create the mock");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">Mock tests</h2>
          <p className="text-sm text-muted-foreground">
            Upload a PDF, extract questions, review every row, then publish. Only approved questions reach students.
          </p>
        </div>
        <Button onClick={() => setOpen(true)}>
          <FileUp className="mr-2 h-4 w-4" /> New mock from PDF
        </Button>
      </div>

      <div className="rounded-lg border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Mock</TableHead>
              <TableHead>Scoring</TableHead>
              <TableHead>Extraction</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow><TableCell colSpan={5}>Loading…</TableCell></TableRow>
            ) : mocks.length === 0 ? (
              <TableRow>
                <TableCell colSpan={5} className="text-muted-foreground">
                  No mocks yet. Upload a question PDF to create the first draft.
                </TableCell>
              </TableRow>
            ) : (
              mocks.map((m) => (
                <TableRow key={m.id}>
                  <TableCell>
                    <div className="font-medium">{m.exam_title || "Untitled mock"}</div>
                    <div className="text-xs text-muted-foreground">
                      {m.year || "—"}{m.tier ? ` · ${m.tier}` : ""} · {m.questions_count || 0} questions
                    </div>
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {m.duration_minutes ?? "—"} min · {m.marks_per_question ?? "—"} mark · −{m.negative_marking ?? 0}
                  </TableCell>
                  <TableCell>
                    {m.parsing_status === "parsing" ? (
                      <span className="inline-flex items-center gap-1 text-xs"><Loader2 className="h-3 w-3 animate-spin" /> Parsing…</span>
                    ) : m.parsing_status === "failed" ? (
                      <span className="inline-flex items-center gap-1 text-xs text-destructive" title={m.parse_error || ""}>
                        <AlertTriangle className="h-3 w-3" /> Failed
                      </span>
                    ) : (
                      <span className="text-xs text-muted-foreground">{m.parsing_status || "pending"}</span>
                    )}
                  </TableCell>
                  <TableCell>
                    <Badge variant={(statusTone[m.status] || "secondary") as "default" | "secondary" | "outline"}>
                      {m.status}
                    </Badge>
                  </TableCell>
                  <TableCell className="space-x-2 whitespace-nowrap text-right">
                    <Button size="sm" variant="outline" onClick={() => setExtracting(m)}>
                      <Upload className="mr-1 h-3.5 w-3.5" /> Extract
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => setReviewing(m)}>
                      Review
                    </Button>
                    {m.status === "published" ? (
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => updateMock.mutate({ id: m.id, patch: { status: "ready" } })}
                      >
                        Unpublish
                      </Button>
                    ) : (
                      <Button size="sm" onClick={() => setReviewing(m)}>
                        <Play className="mr-1 h-3.5 w-3.5" /> Publish
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant="destructive"
                      onClick={() => {
                        if (confirm("Delete this mock and its extracted questions?")) deleteMock.mutate(m.id);
                      }}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      <Dialog open={open} onOpenChange={(v) => { setOpen(v); if (!v) reset(); }}>
        <DialogContent className="max-h-[85vh] max-w-xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>New mock from PDF</DialogTitle>
            <DialogDescription>
              The upload creates a draft. Nothing is visible to students until you approve the questions and publish.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label>Exam</Label>
              <Select value={form.examId} onValueChange={(v) => setForm((f) => ({ ...f, examId: v }))}>
                <SelectTrigger><SelectValue placeholder="Select an exam" /></SelectTrigger>
                <SelectContent>
                  {exams.map((e) => (
                    <SelectItem key={e.id} value={e.id}>{e.exam_name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label>Mock name</Label>
              <Input
                value={form.title}
                placeholder="SSC CGL Mock Test 1"
                onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Year</Label>
                <Input value={form.year} onChange={(e) => setForm((f) => ({ ...f, year: e.target.value }))} />
              </div>
              <div className="space-y-1.5">
                <Label>Tier / stage (optional)</Label>
                <Input value={form.tier} onChange={(e) => setForm((f) => ({ ...f, tier: e.target.value }))} />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label>Duration (min)</Label>
                <Input value={form.duration} onChange={(e) => setForm((f) => ({ ...f, duration: e.target.value }))} />
              </div>
              <div className="space-y-1.5">
                <Label>Marks / question</Label>
                <Input value={form.marks} onChange={(e) => setForm((f) => ({ ...f, marks: e.target.value }))} />
              </div>
              <div className="space-y-1.5">
                <Label>Negative marking</Label>
                <Input value={form.negative} onChange={(e) => setForm((f) => ({ ...f, negative: e.target.value }))} />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>Question PDF</Label>
              <Input type="file" accept="application/pdf" onChange={(e) => setPaperFile(e.target.files?.[0] || null)} />
            </div>

            <div className="space-y-1.5">
              <Label>Answer key PDF (optional)</Label>
              <Input type="file" accept="application/pdf" onChange={(e) => setKeyFile(e.target.files?.[0] || null)} />
              <p className="text-xs text-muted-foreground">
                Upload separately when the key is not printed inside the question paper.
              </p>
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)} disabled={saving}>Cancel</Button>
            <Button onClick={handleCreate} disabled={saving}>
              {saving ? "Uploading…" : "Create draft"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {extracting && (
        <MockExtractDialog paper={extracting} onClose={() => setExtracting(null)} />
      )}

      {reviewing && (
        <MockReviewDialog paper={reviewing} onClose={() => setReviewing(null)} />
      )}
    </div>
  );
}
