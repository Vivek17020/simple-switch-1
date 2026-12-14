import { useState } from "react";
import { CheckCircle2, Loader2, ScanText, Sparkles, Wand2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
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
import { extractPdfText, renderPagesAsJpeg } from "@/lib/exam-pdf-extract";
import { chunkText, parseQuestions, type ParsedQuestion } from "@/lib/exam-question-parser";
import { MockPaper, useImportMockQuestions, useOcrPages } from "@/hooks/use-exam-mocks";

interface Stage1 {
  questions: ParsedQuestion[];
  unparsedChunks: string[];
  scannedPages: number[];
  keyEntries: number;
  answerKeyText?: string;
}

export function MockExtractDialog({ paper, onClose }: { paper: MockPaper; onClose: () => void }) {
  const importQuestions = useImportMockQuestions();
  const ocr = useOcrPages();

  const [busy, setBusy] = useState<string | null>(null);
  const [stage1, setStage1] = useState<Stage1 | null>(null);
  const [pasted, setPasted] = useState("");

  const readLocally = async () => {
    if (!paper.file_url) return toast.error("This mock has no PDF attached");
    setBusy("reading");
    try {
      const paperText = await extractPdfText(paper.file_url);
      let answerKeyText: string | undefined;
      if (paper.answer_key_url) {
        try {
          answerKeyText = (await extractPdfText(paper.answer_key_url)).text;
        } catch {
          toast.warning("Could not read the answer key PDF — questions will import without a key.");
        }
      }
      const parsed = parseQuestions(paperText.text, answerKeyText);
      setStage1({
        questions: parsed.questions,
        unparsedChunks: parsed.unparsedChunks,
        scannedPages: paperText.scannedPages,
        keyEntries: parsed.keyEntries,
        answerKeyText,
      });
      toast.success(`Read the PDF locally: ${parsed.questions.length} questions parsed, free of charge.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not read the PDF");
    } finally {
      setBusy(null);
    }
  };

  const importRules = async () => {
    if (!stage1?.questions.length) return;
    setBusy("import");
    try {
      const res = await importQuestions.mutateAsync({
        paperId: paper.id,
        questions: stage1.questions,
      });
      toast.success(`Imported ${res.extracted} questions (${res.flagged} need attention).`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Import failed");
    } finally {
      setBusy(null);
    }
  };

  const runAiPass = async () => {
    if (!stage1?.unparsedChunks.length) return;
    setBusy("ai");
    try {
      const res = await importQuestions.mutateAsync({
        paperId: paper.id,
        questions: stage1.questions,
        chunks: stage1.unparsedChunks,
        answerKeyText: stage1.answerKeyText,
      });
      toast.success(`Imported ${res.extracted} questions after the AI pass on ${res.aiChunksUsed} chunk(s).`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "AI pass failed");
    } finally {
      setBusy(null);
    }
  };

  const runOcr = async () => {
    if (!paper.file_url || !stage1?.scannedPages.length) return;
    setBusy("ocr");
    try {
      const images = await renderPagesAsJpeg(paper.file_url, stage1.scannedPages.slice(0, 20));
      const pages = await ocr.mutateAsync(images);
      const ocrText = pages.map((p) => p.text).join("\n\n");
      const parsed = parseQuestions(ocrText, stage1.answerKeyText);
      const merged = [...stage1.questions, ...parsed.questions];
      const res = await importQuestions.mutateAsync({
        paperId: paper.id,
        questions: merged,
        chunks: [...stage1.unparsedChunks, ...parsed.unparsedChunks],
        answerKeyText: stage1.answerKeyText,
      });
      setStage1({ ...stage1, questions: merged, unparsedChunks: [], scannedPages: [] });
      toast.success(`OCR done. Imported ${res.extracted} questions.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "OCR failed");
    } finally {
      setBusy(null);
    }
  };

  const importPasted = async () => {
    if (pasted.trim().length < 40) return toast.error("Paste the question text first");
    setBusy("paste");
    try {
      const parsed = parseQuestions(pasted, stage1?.answerKeyText);
      const res = await importQuestions.mutateAsync({
        paperId: paper.id,
        questions: parsed.questions,
        chunks: parsed.questions.length ? parsed.unparsedChunks : chunkText(pasted),
      });
      toast.success(`Imported ${res.extracted} questions from the pasted text.`);
      setPasted("");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Import failed");
    } finally {
      setBusy(null);
    }
  };

  const spinner = (id: string) =>
    busy === id ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null;

  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-h-[85vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Extract questions</DialogTitle>
          <DialogDescription>
            Reading the PDF in your browser is free. AI is only used for the parts the reader could not handle,
            and only when you click it.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="rounded-lg border p-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="font-medium">Step 1 · Read the PDF locally</p>
                <p className="text-sm text-muted-foreground">Text layer extraction and rule-based parsing. No cost.</p>
              </div>
              <Button onClick={readLocally} disabled={!!busy}>
                {spinner("reading")}
                <Wand2 className="mr-2 h-4 w-4" /> Read PDF
              </Button>
            </div>

            {stage1 && (
              <div className="mt-3 space-y-1 text-sm">
                <p className="inline-flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-primary" />
                  {stage1.questions.length} questions parsed locally
                  {stage1.keyEntries ? ` · ${stage1.keyEntries} answer-key entries matched` : " · no answer key found"}
                </p>
                <p className="text-muted-foreground">
                  {stage1.unparsedChunks.length} text block(s) need AI · {stage1.scannedPages.length} scanned page(s)
                </p>
              </div>
            )}
          </div>

          {stage1 && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-4">
                <div>
                  <p className="font-medium">Step 2 · Import what parsed cleanly</p>
                  <p className="text-sm text-muted-foreground">Everything lands as “needs review”.</p>
                </div>
                <Button variant="outline" onClick={importRules} disabled={!!busy || !stage1.questions.length}>
                  {spinner("import")}
                  Import {stage1.questions.length} questions
                </Button>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-4">
                <div>
                  <p className="font-medium">Step 3 · AI pass on the leftovers</p>
                  <p className="text-sm text-muted-foreground">
                    Sends only the {stage1.unparsedChunks.length} unparsed block(s) as text — no PDF upload.
                  </p>
                </div>
                <Button variant="outline" onClick={runAiPass} disabled={!!busy || !stage1.unparsedChunks.length}>
                  {spinner("ai")}
                  <Sparkles className="mr-2 h-4 w-4" /> Run AI pass
                </Button>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-4">
                <div>
                  <p className="font-medium">Step 4 · OCR the scanned pages</p>
                  <p className="text-sm text-muted-foreground">
                    Only pages {stage1.scannedPages.slice(0, 8).join(", ") || "—"}
                    {stage1.scannedPages.length > 8 ? "…" : ""} are turned into images.
                  </p>
                </div>
                <Button variant="outline" onClick={runOcr} disabled={!!busy || !stage1.scannedPages.length}>
                  {spinner("ocr")}
                  <ScanText className="mr-2 h-4 w-4" /> Run OCR
                </Button>
              </div>
            </>
          )}

          <div className="space-y-2 rounded-lg border p-4">
            <Label>Fallback · paste the paper text</Label>
            <p className="text-sm text-muted-foreground">
              For a stubborn PDF, open it anywhere that shows the text (Word, Google Docs, a viewer), paste it here,
              and it goes through the same parser.
            </p>
            <Textarea
              rows={6}
              value={pasted}
              placeholder={"1. Question text\n(a) option\n(b) option\n(c) option\n(d) option"}
              onChange={(e) => setPasted(e.target.value)}
            />
            <Button variant="outline" onClick={importPasted} disabled={!!busy || pasted.trim().length < 40}>
              {spinner("paste")}
              Import pasted text
            </Button>
          </div>
        </div>

        <DialogFooter>
          <Button onClick={onClose} disabled={!!busy}>Done</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
