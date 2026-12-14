import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Check, ExternalLink, Pencil, Plus, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import AnalyticsTab from "@/components/admin/exambriefs/AnalyticsTab";
import DailyMixConfigTab from "@/components/admin/exambriefs/DailyMixConfigTab";
import ArticleLinksTab from "@/components/admin/exambriefs/ArticleLinksTab";
import { MockTestsTab } from "@/components/admin/exambriefs/MockTestsTab";
import CuratorTab from "@/components/admin/exambriefs/CuratorTab";



interface ExamRow {
  id: string;
  slug: string;
  exam_name: string;
  category: string;
  organization: string | null;
  exam_level: string | null;
  official_url: string | null;
  frequency: string | null;
  mode: string | null;
  duration_minutes: number | null;
  negative_marking: string | null;
  total_marks: number | null;
  subjects: string[] | null;
  logo_url: string | null;
  short_description: string | null;
  priority: number;
  status: string;
  seo_title: string | null;
  seo_description: string | null;
}

interface SettingsRow {
  id?: string;
  exam_id: string;
  marks_per_question: number;
  negative_marking: number;
  partial_marking: boolean;
  section_timer: boolean;
  shuffle_questions: boolean;
  shuffle_options: boolean;
  passing_marks: number | null;
  default_duration_minutes: number | null;
}

const EMPTY_EXAM = {
  slug: "",
  exam_name: "",
  category: "SSC",
  organization: "",
  exam_level: "",
  official_url: "",
  frequency: "",
  mode: "Online",
  duration_minutes: "",
  negative_marking: "",
  total_marks: "",
  subjects: "",
  logo_url: "",
  short_description: "",
  priority: "50",
  status: "active",
  seo_title: "",
  seo_description: "",
};

type ExamForm = typeof EMPTY_EXAM;

function slugify(value: string) {
  return value.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

export default function AdminExamBriefs() {
  const qc = useQueryClient();
  const [tab, setTab] = useState("exams");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<ExamForm>(EMPTY_EXAM);
  const [settingsExam, setSettingsExam] = useState<ExamRow | null>(null);

  const { data: exams = [], isLoading } = useQuery({
    queryKey: ["admin-exam-master"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("exam_master")
        .select("*")
        .order("priority", { ascending: false })
        .order("exam_name");
      if (error) throw error;
      return (data || []) as unknown as ExamRow[];
    },
  });

  const { data: settingsList = [] } = useQuery({
    queryKey: ["admin-exam-settings"],
    queryFn: async () => {
      const { data, error } = await supabase.from("exam_settings").select("*");
      if (error) throw error;
      return (data || []) as unknown as SettingsRow[];
    },
  });

  const settingsByExam = useMemo(() => {
    const map = new Map<string, SettingsRow>();
    settingsList.forEach((s) => map.set(s.exam_id, s));
    return map;
  }, [settingsList]);

  const saveExam = useMutation({
    mutationFn: async (values: ExamForm) => {
      const payload = {
        slug: values.slug || slugify(values.exam_name),
        exam_name: values.exam_name,
        category: values.category,
        organization: values.organization || null,
        exam_level: values.exam_level || null,
        official_url: values.official_url || null,
        frequency: values.frequency || null,
        mode: values.mode || null,
        duration_minutes: values.duration_minutes ? Number(values.duration_minutes) : null,
        negative_marking: values.negative_marking || null,
        total_marks: values.total_marks ? Number(values.total_marks) : null,
        subjects: values.subjects ? values.subjects.split(",").map((s) => s.trim()).filter(Boolean) : [],
        logo_url: values.logo_url || null,
        short_description: values.short_description || null,
        priority: Number(values.priority) || 0,
        status: values.status,
        seo_title: values.seo_title || null,
        seo_description: values.seo_description || null,
      };
      if (editingId) {
        const { error } = await supabase.from("exam_master").update(payload).eq("id", editingId);
        if (error) throw error;
      } else {
        const { error } = await supabase.from("exam_master").insert([payload]);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin-exam-master"] });
      toast.success(editingId ? "Exam updated" : "Exam created");
      setDialogOpen(false);
      setEditingId(null);
      setForm(EMPTY_EXAM);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const deleteExam = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("exam_master").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin-exam-master"] });
      toast.success("Exam removed");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const saveSettings = useMutation({
    mutationFn: async (values: SettingsRow) => {
      const { error } = await supabase.from("exam_settings").upsert(
        {
          exam_id: values.exam_id,
          marks_per_question: values.marks_per_question,
          negative_marking: values.negative_marking,
          partial_marking: values.partial_marking,
          section_timer: values.section_timer,
          shuffle_questions: values.shuffle_questions,
          shuffle_options: values.shuffle_options,
          passing_marks: values.passing_marks,
          default_duration_minutes: values.default_duration_minutes,
        },
        { onConflict: "exam_id" }
      );
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin-exam-settings"] });
      toast.success("Scoring rules saved");
      setSettingsExam(null);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const openEdit = (exam: ExamRow) => {
    setEditingId(exam.id);
    setForm({
      slug: exam.slug,
      exam_name: exam.exam_name,
      category: exam.category,
      organization: exam.organization || "",
      exam_level: exam.exam_level || "",
      official_url: exam.official_url || "",
      frequency: exam.frequency || "",
      mode: exam.mode || "",
      duration_minutes: exam.duration_minutes?.toString() || "",
      negative_marking: exam.negative_marking || "",
      total_marks: exam.total_marks?.toString() || "",
      subjects: (exam.subjects || []).join(", "),
      logo_url: exam.logo_url || "",
      short_description: exam.short_description || "",
      priority: exam.priority?.toString() || "0",
      status: exam.status,
      seo_title: exam.seo_title || "",
      seo_description: exam.seo_description || "",
    });
    setDialogOpen(true);
  };

  return (
    <div className="space-y-6 p-1">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">ExamBriefs</h1>
          <p className="text-sm text-muted-foreground">Manage exam hubs, scoring rules and the question review queue.</p>
        </div>
        <Button
          onClick={() => {
            setEditingId(null);
            setForm(EMPTY_EXAM);
            setDialogOpen(true);
          }}
        >
          <Plus className="mr-2 h-4 w-4" /> New exam
        </Button>
      </div>

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="exams">Exams ({exams.length})</TabsTrigger>
          <TabsTrigger value="curator">Curator</TabsTrigger>
          <TabsTrigger value="review">Question review</TabsTrigger>
          <TabsTrigger value="analytics">Analytics</TabsTrigger>
          <TabsTrigger value="daily-mix">Daily Mix</TabsTrigger>
          <TabsTrigger value="article-links">Article links</TabsTrigger>
          <TabsTrigger value="mocks">Mock tests</TabsTrigger>
        </TabsList>

        <TabsContent value="curator" className="mt-4">
          <CuratorTab />
        </TabsContent>

        <TabsContent value="analytics" className="mt-4">
          <AnalyticsTab />
        </TabsContent>


        <TabsContent value="daily-mix" className="mt-4">
          <DailyMixConfigTab />
        </TabsContent>

        <TabsContent value="article-links" className="mt-4">
          <ArticleLinksTab />
        </TabsContent>

        <TabsContent value="mocks" className="mt-4">
          <MockTestsTab />
        </TabsContent>



        <TabsContent value="exams" className="mt-4">
          <div className="rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Exam</TableHead>
                  <TableHead>Category</TableHead>
                  <TableHead>Priority</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Scoring</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading ? (
                  <TableRow><TableCell colSpan={6}>Loading…</TableCell></TableRow>
                ) : exams.length === 0 ? (
                  <TableRow><TableCell colSpan={6}>No exams yet. Create the first one.</TableCell></TableRow>
                ) : (
                  exams.map((exam) => {
                    const s = settingsByExam.get(exam.id);
                    return (
                      <TableRow key={exam.id}>
                        <TableCell>
                          <div className="font-medium">{exam.exam_name}</div>
                          <a
                            href={`/exambriefs/${exam.slug}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:underline"
                          >
                            /exambriefs/{exam.slug} <ExternalLink className="h-3 w-3" />
                          </a>
                        </TableCell>
                        <TableCell>{exam.category}</TableCell>
                        <TableCell>{exam.priority}</TableCell>
                        <TableCell>
                          <Badge variant={exam.status === "active" ? "default" : "secondary"}>{exam.status}</Badge>
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {s ? `${s.marks_per_question} mark · −${s.negative_marking}` : "Not configured"}
                        </TableCell>
                        <TableCell className="text-right space-x-2 whitespace-nowrap">
                          <Button size="sm" variant="outline" onClick={() => setSettingsExam(exam)}>
                            Scoring
                          </Button>
                          <Button size="sm" variant="outline" onClick={() => openEdit(exam)}>
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            size="sm"
                            variant="destructive"
                            onClick={() => {
                              if (confirm(`Delete ${exam.exam_name}? This only removes the ExamBriefs hub.`)) {
                                deleteExam.mutate(exam.id);
                              }
                            }}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>
        </TabsContent>

        <TabsContent value="review" className="mt-4">
          <QuestionReviewQueue />
        </TabsContent>
      </Tabs>

      {/* Exam form */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-h-[85vh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editingId ? "Edit exam" : "New exam"}</DialogTitle>
          </DialogHeader>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Exam name">
              <Input
                value={form.exam_name}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    exam_name: e.target.value,
                    slug: editingId ? f.slug : slugify(e.target.value),
                  }))
                }
              />
            </Field>
            <Field label="Slug">
              <Input value={form.slug} onChange={(e) => setForm((f) => ({ ...f, slug: e.target.value }))} />
            </Field>
            <Field label="Category (SSC, Banking, Railway, Teaching, Defence, State PSC, Police)">
              <Input value={form.category} onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))} />
            </Field>
            <Field label="Organization">
              <Input value={form.organization} onChange={(e) => setForm((f) => ({ ...f, organization: e.target.value }))} />
            </Field>
            <Field label="Level">
              <Input value={form.exam_level} onChange={(e) => setForm((f) => ({ ...f, exam_level: e.target.value }))} />
            </Field>
            <Field label="Official URL">
              <Input value={form.official_url} onChange={(e) => setForm((f) => ({ ...f, official_url: e.target.value }))} />
            </Field>
            <Field label="Frequency">
              <Input value={form.frequency} onChange={(e) => setForm((f) => ({ ...f, frequency: e.target.value }))} />
            </Field>
            <Field label="Mode">
              <Input value={form.mode} onChange={(e) => setForm((f) => ({ ...f, mode: e.target.value }))} />
            </Field>
            <Field label="Duration (minutes)">
              <Input
                type="number"
                value={form.duration_minutes}
                onChange={(e) => setForm((f) => ({ ...f, duration_minutes: e.target.value }))}
              />
            </Field>
            <Field label="Total marks">
              <Input type="number" value={form.total_marks} onChange={(e) => setForm((f) => ({ ...f, total_marks: e.target.value }))} />
            </Field>
            <Field label="Negative marking (display text)">
              <Input
                value={form.negative_marking}
                onChange={(e) => setForm((f) => ({ ...f, negative_marking: e.target.value }))}
              />
            </Field>
            <Field label="Priority">
              <Input type="number" value={form.priority} onChange={(e) => setForm((f) => ({ ...f, priority: e.target.value }))} />
            </Field>
            <Field label="Status (active / hidden)">
              <Input value={form.status} onChange={(e) => setForm((f) => ({ ...f, status: e.target.value }))} />
            </Field>
            <Field label="Logo URL">
              <Input value={form.logo_url} onChange={(e) => setForm((f) => ({ ...f, logo_url: e.target.value }))} />
            </Field>
            <div className="sm:col-span-2">
              <Field label="Subjects (comma separated)">
                <Input value={form.subjects} onChange={(e) => setForm((f) => ({ ...f, subjects: e.target.value }))} />
              </Field>
            </div>
            <div className="sm:col-span-2">
              <Field label="Short description">
                <Textarea
                  rows={2}
                  value={form.short_description}
                  onChange={(e) => setForm((f) => ({ ...f, short_description: e.target.value }))}
                />
              </Field>
            </div>
            <div className="sm:col-span-2">
              <Field label="SEO title">
                <Input value={form.seo_title} onChange={(e) => setForm((f) => ({ ...f, seo_title: e.target.value }))} />
              </Field>
            </div>
            <div className="sm:col-span-2">
              <Field label="SEO description">
                <Textarea
                  rows={2}
                  value={form.seo_description}
                  onChange={(e) => setForm((f) => ({ ...f, seo_description: e.target.value }))}
                />
              </Field>
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setDialogOpen(false)}>Cancel</Button>
            <Button onClick={() => saveExam.mutate(form)} disabled={!form.exam_name || saveExam.isPending}>
              {saveExam.isPending ? "Saving…" : "Save exam"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Scoring settings */}
      <Dialog open={!!settingsExam} onOpenChange={(o) => !o && setSettingsExam(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Scoring rules · {settingsExam?.exam_name}</DialogTitle>
          </DialogHeader>
          {settingsExam && (
            <SettingsForm
              key={settingsExam.id}
              initial={
                settingsByExam.get(settingsExam.id) || {
                  exam_id: settingsExam.id,
                  marks_per_question: 1,
                  negative_marking: 0,
                  partial_marking: false,
                  section_timer: false,
                  shuffle_questions: false,
                  shuffle_options: false,
                  passing_marks: null,
                  default_duration_minutes: settingsExam.duration_minutes,
                }
              }
              onSave={(v) => saveSettings.mutate(v)}
              saving={saveSettings.isPending}
            />
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label className="text-xs">{label}</Label>
      {children}
    </div>
  );
}

function SettingsForm({
  initial,
  onSave,
  saving,
}: {
  initial: SettingsRow;
  onSave: (v: SettingsRow) => void;
  saving: boolean;
}) {
  const [v, setV] = useState<SettingsRow>(initial);
  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Marks per question">
          <Input
            type="number"
            step="0.25"
            value={v.marks_per_question}
            onChange={(e) => setV({ ...v, marks_per_question: Number(e.target.value) })}
          />
        </Field>
        <Field label="Negative marking per wrong answer">
          <Input
            type="number"
            step="0.01"
            value={v.negative_marking}
            onChange={(e) => setV({ ...v, negative_marking: Number(e.target.value) })}
          />
        </Field>
        <Field label="Passing marks (blank for none)">
          <Input
            type="number"
            value={v.passing_marks ?? ""}
            onChange={(e) => setV({ ...v, passing_marks: e.target.value === "" ? null : Number(e.target.value) })}
          />
        </Field>
        <Field label="Default duration (minutes)">
          <Input
            type="number"
            value={v.default_duration_minutes ?? ""}
            onChange={(e) =>
              setV({ ...v, default_duration_minutes: e.target.value === "" ? null : Number(e.target.value) })
            }
          />
        </Field>
      </div>
      <div className="flex flex-wrap gap-4 text-sm">
        {(
          [
            ["partial_marking", "Partial marking"],
            ["section_timer", "Section timer"],
            ["shuffle_questions", "Shuffle questions"],
            ["shuffle_options", "Shuffle options"],
          ] as const
        ).map(([key, label]) => (
          <label key={key} className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={!!v[key]}
              onChange={(e) => setV({ ...v, [key]: e.target.checked })}
            />
            {label}
          </label>
        ))}
      </div>
      <div className="flex justify-end">
        <Button onClick={() => onSave(v)} disabled={saving}>
          {saving ? "Saving…" : "Save scoring rules"}
        </Button>
      </div>
    </div>
  );
}

/** Nothing reaches practice unapproved — this queue is the gate. */
function QuestionReviewQueue() {
  const qc = useQueryClient();
  const [status, setStatus] = useState("complete");

  const { data: questions = [], isLoading } = useQuery({
    queryKey: ["admin-question-review", status],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("exam_questions")
        .select("id, question_number, question_text, option_a, option_b, option_c, option_d, correct_option, subject, topic, status, paper_id")
        .eq("status", status)
        .order("question_number")
        .limit(100);
      if (error) throw error;
      return data || [];
    },
  });

  const setQuestionStatus = useMutation({
    mutationFn: async ({ id, next }: { id: string; next: string }) => {
      const { error } = await supabase.from("exam_questions").update({ status: next }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin-question-review"] });
      toast.success("Question updated");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {["complete", "pending", "approved", "rejected"].map((s) => (
          <Button key={s} size="sm" variant={status === s ? "default" : "outline"} onClick={() => setStatus(s)}>
            {s}
          </Button>
        ))}
      </div>

      {isLoading ? (
        <p className="text-sm text-muted-foreground">Loading…</p>
      ) : questions.length === 0 ? (
        <p className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
          Nothing with status “{status}”. Upload a paper and parse it to fill this queue.
        </p>
      ) : (
        <ul className="space-y-3">
          {questions.map((q) => (
            <li key={q.id} className="rounded-lg border p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs text-muted-foreground">
                    Q{q.question_number} · {q.subject || "No subject"} {q.topic ? `· ${q.topic}` : ""}
                  </p>
                  <p className="mt-1 text-sm">{q.question_text}</p>
                  <ul className="mt-2 grid gap-1 text-xs text-muted-foreground sm:grid-cols-2">
                    {(["a", "b", "c", "d"] as const).map((k) => (
                      <li key={k} className={q.correct_option?.toLowerCase() === k ? "font-semibold text-emerald-700" : ""}>
                        {k}. {q[`option_${k}` as const]}
                      </li>
                    ))}
                  </ul>
                  {!q.correct_option && (
                    <p className="mt-2 text-xs text-amber-700">No correct option set — fix before approving.</p>
                  )}
                </div>
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    disabled={!q.correct_option || status === "approved"}
                    onClick={() => setQuestionStatus.mutate({ id: q.id, next: "approved" })}
                  >
                    <Check className="mr-1 h-3.5 w-3.5" /> Approve
                  </Button>
                  <Button
                    size="sm"
                    variant="destructive"
                    disabled={status === "rejected"}
                    onClick={() => setQuestionStatus.mutate({ id: q.id, next: "rejected" })}
                  >
                    <X className="mr-1 h-3.5 w-3.5" /> Reject
                  </Button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
