import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { drivePathPreview, useAdminCorpus, type CorpusDocument } from "@/hooks/use-admin-corpus";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { AlertCircle, ExternalLink, FileText, FolderTree, Loader2, RefreshCw, Upload } from "lucide-react";

interface Option {
  id: string;
  name: string;
  subject?: string;
}

const DOCUMENT_TYPES = ["textbook", "notes", "previous_paper", "syllabus", "reference"];

export default function AdminCorpus() {
  const { documents, loading, busy, progress, refresh, upload, retry } = useAdminCorpus();
  const { toast } = useToast();

  const [categories, setCategories] = useState<Option[]>([]);
  const [chapters, setChapters] = useState<Option[]>([]);
  const [examCategoryId, setExamCategoryId] = useState<string>("");
  const [subject, setSubject] = useState("");
  const [chapterId, setChapterId] = useState<string>("");
  const [title, setTitle] = useState("");
  const [documentType, setDocumentType] = useState<string>("");
  const [academicYear, setAcademicYear] = useState("");
  const [sourceLabel, setSourceLabel] = useState("");
  const [description, setDescription] = useState("");
  const [file, setFile] = useState<File | null>(null);

  useEffect(() => {
    supabase
      .from("exam_categories")
      .select("id, name")
      .order("sort_order")
      .then(({ data }) => setCategories((data as Option[]) || []));
  }, []);

  useEffect(() => {
    if (!examCategoryId) {
      setChapters([]);
      return;
    }
    supabase
      .from("chapters_and_topics")
      .select("id, title, subject")
      .eq("category_id", examCategoryId)
      .order("sort_order")
      .then(({ data }) =>
        setChapters(
          ((data as { id: string; title: string; subject: string }[]) || []).map((c) => ({
            id: c.id,
            name: c.title,
            subject: c.subject,
          })),
        ),
      );
  }, [examCategoryId]);

  const subjects = useMemo(
    () => [...new Set(chapters.map((c) => c.subject).filter(Boolean) as string[])],
    [chapters],
  );

  const canStart = Boolean(file && title.trim() && !busy);

  const uploadMeta = useMemo(
    () => ({
      title: title.trim(),
      subject: subject || undefined,
      exam_category_id: examCategoryId || null,
      chapter_id: chapterId || null,
      description: description || undefined,
      document_type: documentType || undefined,
      source_label: sourceLabel || undefined,
      academic_year: academicYear || undefined,
      exam_name: categories.find((c) => c.id === examCategoryId)?.name,
      subject_name: subject || undefined,
      chapter_name: chapters.find((c) => c.id === chapterId)?.name,
    }),
    [
      academicYear,
      categories,
      chapterId,
      chapters,
      description,
      documentType,
      examCategoryId,
      sourceLabel,
      subject,
      title,
    ],
  );

  const handleStart = async () => {
    if (!file) return;
    try {
      const result = await upload(file, uploadMeta);

      if (result.duplicate) {
        toast({
          title: "Already in the corpus",
          description: "This exact file was uploaded before. No duplicate row was created.",
        });
        return;
      }
      if (result.skipped) {
        toast({
          title: "Stored in Google Drive",
          description: `Saved to ${result.folderPath}. This file type is kept as reference only and is not ingested.`,
        });
        setFile(null);
        setTitle("");
        return;
      }
      toast({
        title: `Ingested ${result.chunks} chunks`,
        description: result.embeddingsPending
          ? `Embeddings pending provider configuration. ${result.reason ?? ""}`
          : `Saved to ${result.folderPath} in Google Drive, extracted, chunked and embedded.`,
      });
      setFile(null);
      setTitle("");
    } catch (err) {
      toast({
        title: "Ingestion failed",
        description: err instanceof Error ? err.message : "Unknown error",
        variant: "destructive",
      });
    }
  };

  const handleRetry = async (doc: CorpusDocument) => {
    try {
      const result = await retry(doc);
      toast({
        title: "Retry finished",
        description: result?.embeddingsPending
          ? `Embeddings still pending. ${result.reason ?? ""}`
          : "Document reprocessed from the earliest incomplete stage.",
      });
    } catch (err) {
      toast({
        title: "Retry failed",
        description: err instanceof Error ? err.message : "Unknown error",
        variant: "destructive",
      });
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Source Corpus</h1>
        <p className="text-sm text-muted-foreground">
          Admin-only ingestion into Google Drive. Files are filed under Exam / Subject / Chapter,
          then extracted page-aware and chunked deterministically — no rewriting.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Upload a document</CardTitle>
          <CardDescription>Exam → subject → chapter → title → PDF → start.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 md:grid-cols-3">
            <div className="space-y-2">
              <Label>Exam</Label>
              <Select value={examCategoryId} onValueChange={setExamCategoryId}>
                <SelectTrigger><SelectValue placeholder="Select exam" /></SelectTrigger>
                <SelectContent>
                  {categories.map((c) => (
                    <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>Subject</Label>
              {subjects.length ? (
                <Select value={subject} onValueChange={setSubject}>
                  <SelectTrigger><SelectValue placeholder="Select subject" /></SelectTrigger>
                  <SelectContent>
                    {subjects.map((s) => (
                      <SelectItem key={s} value={s}>{s}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : (
                <Input value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="e.g. Quantitative Aptitude" />
              )}
            </div>

            <div className="space-y-2">
              <Label>Chapter (optional)</Label>
              <Select value={chapterId} onValueChange={setChapterId}>
                <SelectTrigger><SelectValue placeholder="Select chapter" /></SelectTrigger>
                <SelectContent>
                  {chapters
                    .filter((c) => !subject || c.subject === subject)
                    .map((c) => (
                      <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-3">
            <div className="space-y-2">
              <Label>Title</Label>
              <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Document title" />
            </div>
            <div className="space-y-2">
              <Label>Document type</Label>
              <Select value={documentType} onValueChange={setDocumentType}>
                <SelectTrigger><SelectValue placeholder="Select type" /></SelectTrigger>
                <SelectContent>
                  {DOCUMENT_TYPES.map((t) => (
                    <SelectItem key={t} value={t}>{t.replace("_", " ")}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Academic year (optional)</Label>
              <Input value={academicYear} onChange={(e) => setAcademicYear(e.target.value)} placeholder="2025-26" />
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <Label>Source label (optional)</Label>
              <Input value={sourceLabel} onChange={(e) => setSourceLabel(e.target.value)} placeholder="NCERT Class 10" />
            </div>
            <div className="space-y-2">
              <Label>File</Label>
              <Input
                type="file"
                accept=".pdf,.docx,.jpg,.jpeg,.png,.webp,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,image/*"
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              />
              <p className="text-xs text-muted-foreground">
                PDF and DOCX are ingested, images are OCR'd, other files are stored as reference only.
              </p>
            </div>
          </div>

          <div className="space-y-2">
            <Label>Description (optional)</Label>
            <Textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={2} />
          </div>

          <div className="flex items-start gap-2 rounded-md border border-dashed border-border p-3 text-xs text-muted-foreground">
            <FolderTree className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>
              Google Drive destination: <span className="font-medium text-foreground">{drivePathPreview(uploadMeta)}</span>
            </span>
          </div>

          <div className="flex items-center gap-3">
            <Button onClick={handleStart} disabled={!canStart}>
              {busy ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Upload className="h-4 w-4 mr-2" />}
              Start ingestion
            </Button>
            {progress && <span className="text-sm text-muted-foreground">{progress}</span>}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex-row items-center justify-between space-y-0">
          <div>
            <CardTitle className="text-lg">Document library</CardTitle>
            <CardDescription>{documents.length} admin corpus document(s)</CardDescription>
          </div>
          <Button variant="outline" size="sm" onClick={refresh}>
            <RefreshCw className="h-4 w-4 mr-2" /> Refresh
          </Button>
        </CardHeader>
        <CardContent className="space-y-3">
          {loading && <p className="text-sm text-muted-foreground">Loading…</p>}
          {!loading && !documents.length && (
            <p className="text-sm text-muted-foreground">No documents ingested yet.</p>
          )}
          {documents.map((doc) => {
            const total = doc.chunks_count ?? 0;
            const embedded = doc.embedded_chunks_count ?? 0;
            return (
              <div key={doc.id} className="rounded-lg border border-border p-4 space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <FileText className="h-4 w-4 text-muted-foreground" />
                  <span className="font-medium">{doc.title || doc.file_name}</span>
                  <Badge variant={doc.status === "failed" ? "destructive" : "secondary"}>{doc.status}</Badge>
                  {doc.processing_stage && <Badge variant="outline">{doc.processing_stage}</Badge>}
                  {doc.extraction_tier && <Badge variant="outline">{doc.extraction_tier}</Badge>}
                  {doc.ingestion_mode === "reference" && <Badge variant="outline">reference only</Badge>}
                  <div className="flex-1" />
                  {doc.drive_web_link && (
                    <a
                      href={doc.drive_web_link}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-xs text-primary hover:underline"
                    >
                      <ExternalLink className="h-3.5 w-3.5" /> Drive
                    </a>
                  )}
                  <Button variant="outline" size="sm" disabled={busy} onClick={() => handleRetry(doc)}>
                    <RefreshCw className="h-3.5 w-3.5 mr-2" /> Retry
                  </Button>
                </div>

                <div className="text-xs text-muted-foreground">
                  {doc.page_count ?? 0} pages · {doc.pages_with_text ?? 0} with text ·{" "}
                  {(doc.total_characters ?? 0).toLocaleString()} characters · {total} chunks ·{" "}
                  {embedded} embedded
                  {doc.drive_folder_path && <> · {doc.drive_folder_path}</>}
                </div>

                {total > 0 && <Progress value={Math.round((embedded / total) * 100)} className="h-1.5" />}

                {doc.processing_error && (
                  <div className="flex items-start gap-2 text-xs text-destructive">
                    <AlertCircle className="h-3.5 w-3.5 mt-0.5 shrink-0" />
                    <span>{doc.processing_error}</span>
                  </div>
                )}
              </div>
            );
          })}
        </CardContent>
      </Card>
    </div>
  );
}
