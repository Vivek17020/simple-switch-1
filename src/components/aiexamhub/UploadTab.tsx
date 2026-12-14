import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Upload, FileText, Loader2, Lock, Trash2, ShieldCheck } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { useUserPdfs } from "@/hooks/use-ai-exam-hub";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";

export function UploadTab() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const { data: files, isLoading } = useUserPdfs();
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const inputRef = useRef<HTMLInputElement>(null);

  const upload = async (fileList: FileList | null) => {
    if (!fileList?.length) return;
    if (!user) {
      toast({ title: "Sign in required", description: "Sign in to keep your notes private and synced." });
      return;
    }
    const list = Array.from(fileList);
    setUploading(true);
    setProgress({ done: 0, total: list.length });
    try {
      for (const file of list) {
        if (file.type !== "application/pdf") {
          toast({ title: "PDF only", description: `${file.name} is not a PDF.`, variant: "destructive" });
          setProgress((p) => ({ ...p, done: p.done + 1 }));
          continue;
        }
        const path = `${user.id}/${Date.now()}-${file.name.replace(/[^\w.\-]/g, "_")}`;
        const { error: upErr } = await supabase.storage.from("student-notes").upload(path, file);
        if (upErr) throw upErr;
        const { error: dbErr } = await supabase.from("user_pdf_documents").insert({
          user_id: user.id,
          file_name: file.name,
          storage_path: path,
          file_size: file.size,
          status: "uploaded",
        });
        if (dbErr) throw dbErr;
        setProgress((p) => ({ ...p, done: p.done + 1 }));
      }
      qc.invalidateQueries({ queryKey: ["aihub", "pdfs"] });
      toast({ title: "Notes uploaded", description: "Your AI Tutor can now answer from these notes." });
    } catch (e) {
      toast({
        title: "Upload failed",
        description: e instanceof Error ? e.message : "Please try again.",
        variant: "destructive",
      });
    } finally {
      setUploading(false);
      setProgress({ done: 0, total: 0 });
    }
  };

  const remove = async (id: string, path: string) => {
    await supabase.storage.from("student-notes").remove([path]);
    await supabase.from("user_pdf_documents").delete().eq("id", id);
    qc.invalidateQueries({ queryKey: ["aihub", "pdfs"] });
  };

  const pct = progress.total ? Math.round((progress.done / progress.total) * 100) : 0;

  return (
    <section>
      <h1 className="mb-1 text-2xl font-bold text-aihub-ink sm:text-3xl">Private PDF Notes</h1>
      <p className="mb-5 text-sm text-aihub-muted">
        Upload your own coaching notes — only you can read them, and the AI Tutor uses them to answer your doubts.
      </p>

      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          upload(e.dataTransfer.files);
        }}
        onClick={() => inputRef.current?.click()}
        className={cn(
          "grid cursor-pointer place-items-center rounded-2xl border-2 border-dashed p-10 text-center transition-all",
          dragging
            ? "scale-[1.01] border-aihub-brand bg-aihub-brand-soft"
            : "border-aihub-line bg-aihub-surface hover:border-aihub-brand/60 hover:bg-aihub-brand-soft/40",
        )}
      >
        <input
          ref={inputRef}
          type="file"
          accept="application/pdf"
          multiple
          className="hidden"
          onChange={(e) => upload(e.target.files)}
        />
        <span className="mb-3 grid h-14 w-14 place-items-center rounded-2xl bg-aihub-brand-soft">
          {uploading ? (
            <Loader2 className="h-7 w-7 animate-spin text-aihub-brand-strong" />
          ) : (
            <Upload className="h-7 w-7 text-aihub-brand-strong" />
          )}
        </span>
        <p className="font-semibold text-aihub-ink">
          {uploading ? `Uploading ${progress.done + 1} of ${progress.total}…` : "Drag & drop your PDF notes here"}
        </p>
        <p className="mt-1 text-sm text-aihub-muted">or click to browse — PDFs up to 20 MB</p>

        {uploading && (
          <div className="mt-4 h-1.5 w-56 overflow-hidden rounded-full bg-aihub-line">
            <div
              className="h-full rounded-full bg-aihub-brand transition-all duration-300"
              style={{ width: `${pct}%` }}
            />
          </div>
        )}

        <p className="mt-4 inline-flex items-center gap-1.5 text-xs text-aihub-muted">
          <ShieldCheck className="h-3.5 w-3.5 text-aihub-accent" /> Private to your account
        </p>
      </div>

      <div className="mt-6">
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-aihub-muted">Your uploads</h2>
        {isLoading ? (
          <div className="space-y-2" aria-hidden>
            {[0, 1].map((i) => (
              <div key={i} className="h-16 animate-pulse rounded-xl bg-aihub-line" />
            ))}
          </div>
        ) : !files || files.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-aihub-line bg-aihub-surface p-8 text-center">
            <FileText className="mx-auto mb-2 h-7 w-7 text-aihub-brand" />
            <p className="font-medium text-aihub-ink">No notes uploaded yet</p>
            <p className="mt-1 text-sm text-aihub-muted">
              Add a PDF above and the AI Tutor will answer straight from it.
            </p>
          </div>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2">
            {files.map((f) => (
              <li
                key={f.id}
                className="flex items-center gap-3 rounded-xl border border-aihub-line bg-aihub-surface p-4 shadow-sm transition-shadow hover:shadow-aihub"
              >
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-aihub-brand-soft">
                  <FileText className="h-5 w-5 text-aihub-brand-strong" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-aihub-ink">{f.file_name}</p>
                  <p className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-aihub-muted">
                    {f.file_size ? <span>{(f.file_size / 1024 / 1024).toFixed(2)} MB</span> : null}
                    <span className="inline-flex items-center gap-1">
                      <Lock className="h-3 w-3" /> Private
                    </span>
                  </p>
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  className="text-aihub-muted hover:text-destructive"
                  onClick={() => remove(f.id, f.storage_path)}
                  aria-label="Delete file"
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

export default UploadTab;
