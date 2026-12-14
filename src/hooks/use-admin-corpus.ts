import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { extractPdfText, renderPagesAsJpeg } from "@/lib/exam-pdf-extract";

export interface CorpusDocument {
  id: string;
  title: string | null;
  file_name: string;
  subject: string | null;
  status: string;
  processing_stage: string | null;
  processing_error: string | null;
  page_count: number | null;
  pages_with_text: number | null;
  total_characters: number | null;
  chunks_count: number | null;
  embedded_chunks_count: number | null;
  extraction_tier: string | null;
  document_type: string | null;
  academic_year: string | null;
  source_label: string | null;
  storage_path: string | null;
  drive_file_id: string | null;
  drive_web_link: string | null;
  drive_folder_path: string | null;
  ingestion_mode: string | null;
  created_at: string;
}

export interface CorpusMeta {
  title: string;
  subject?: string;
  exam_category_id?: string | null;
  chapter_id?: string | null;
  description?: string;
  document_type?: string;
  source_label?: string;
  academic_year?: string;
  /** Human-readable names used to build the Google Drive folder tree. */
  exam_name?: string;
  subject_name?: string;
  chapter_name?: string;
}

export type IngestionMode = "pdf" | "docx" | "image" | "reference";

const DOC_FIELDS =
  "id, title, file_name, subject, status, processing_stage, processing_error, page_count, pages_with_text, total_characters, chunks_count, embedded_chunks_count, extraction_tier, document_type, academic_year, source_label, storage_path, drive_file_id, drive_web_link, drive_folder_path, ingestion_mode, created_at";

async function sha256(file: Blob): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function detectMode(file: File): IngestionMode {
  const name = file.name.toLowerCase();
  if (file.type === "application/pdf" || name.endsWith(".pdf")) return "pdf";
  if (name.endsWith(".docx")) return "docx";
  if (/^image\//.test(file.type) || /\.(jpe?g|png|webp)$/.test(name)) return "image";
  return "reference";
}

/** Drive folder path the upload will land in, shown in the UI before starting. */
export function drivePathPreview(meta: Partial<CorpusMeta>): string {
  const clean = (v?: string, fallback = "") => (v || "").trim() || fallback;
  return [
    "ExamBriefs Corpus",
    clean(meta.exam_name, "Unsorted Exam"),
    clean(meta.subject_name, "General Subject"),
    clean(meta.chapter_name, "General"),
  ].join(" / ");
}

async function callFunction<T>(name: string, body: unknown): Promise<T> {
  const { data, error } = await supabase.functions.invoke(name, { body });
  if (error) {
    const detail = (data as { error?: string } | null)?.error;
    throw new Error(detail || error.message);
  }
  if ((data as { error?: string })?.error) throw new Error((data as { error: string }).error);
  return data as T;
}

interface DriveUploadResult {
  drive_file_id: string;
  drive_web_link: string;
  drive_folder_path: string;
  file_name: string;
  pages?: { page: number; text: string }[];
}

async function uploadToDrive(file: File, meta: Partial<CorpusMeta>, mode: IngestionMode) {
  const form = new FormData();
  form.append("file", file, file.name);
  form.append("file_name", file.name);
  form.append("exam", meta.exam_name || "Unsorted Exam");
  form.append("subject", meta.subject_name || meta.subject || "General Subject");
  form.append("chapter", meta.chapter_name || "General");
  if (mode === "docx") form.append("extract_docx", "true");
  return callFunction<DriveUploadResult>("corpus-register", form);
}

async function driveBytes(driveFileId: string): Promise<Uint8Array> {
  const res = await callFunction<{ base64: string }>("corpus-register", {
    action: "fetch",
    drive_file_id: driveFileId,
  });
  const binary = atob(res.base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function toDataUrl(bytes: Uint8Array, mime: string): string {
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return `data:${mime};base64,${btoa(binary)}`;
}

export function useAdminCorpus() {
  const [documents, setDocuments] = useState<CorpusDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [progress, setProgress] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    const { data } = await supabase
      .from("user_pdf_documents")
      .select(DOC_FIELDS)
      .eq("ownership_type", "admin_corpus")
      .order("created_at", { ascending: false })
      .limit(200);
    setDocuments((data as unknown as CorpusDocument[]) || []);
    setLoading(false);
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  /** Turns raw bytes into page text, using the right tier for the file type. */
  const pagesFromSource = useCallback(
    async (
      mode: IngestionMode,
      source: { bytes?: Uint8Array; file?: File; docxPages?: { page: number; text: string }[] },
    ): Promise<{ pages: { page: number; text: string }[]; tier: string }> => {
      if (mode === "docx") {
        if (!source.docxPages?.length) throw new Error("No text was extracted from the DOCX file");
        return { pages: source.docxPages, tier: "docx" };
      }

      if (mode === "image") {
        const bytes = source.bytes ?? new Uint8Array(await (source.file as File).arrayBuffer());
        const mime = source.file?.type || "image/jpeg";
        setProgress("Running OCR on the image…");
        const result = await callFunction<{ pages: { page: number; text: string }[] }>(
          "ocr-exam-pages",
          { images: [{ page: 1, dataUrl: toDataUrl(bytes, mime) }] },
        );
        return { pages: result.pages || [], tier: "ocr" };
      }

      const pdfSource = source.file ?? (source.bytes as Uint8Array);
      setProgress("Extracting page text…");
      const extraction = await extractPdfText(pdfSource);
      let pages = extraction.pages.map((p) => ({ page: p.page, text: p.text }));
      let tier = "native";

      if (extraction.scannedPages.length) {
        setProgress(`OCR on ${extraction.scannedPages.length} scanned page(s)…`);
        tier = "ocr";
        const byPage = new Map(pages.map((p) => [p.page, p.text]));
        for (let i = 0; i < extraction.scannedPages.length; i += 20) {
          const batch = extraction.scannedPages.slice(i, i + 20);
          const images = await renderPagesAsJpeg(pdfSource, batch);
          const result = await callFunction<{ pages: { page: number; text: string }[] }>(
            "ocr-exam-pages",
            { images },
          );
          for (const p of result.pages || []) {
            if (p.text?.trim()) byPage.set(p.page, p.text);
          }
        }
        pages = [...byPage.entries()]
          .sort((a, b) => a[0] - b[0])
          .map(([page, text]) => ({ page, text }));
      }

      return { pages, tier };
    },
    [],
  );

  const ingestAndEmbed = useCallback(
    async (
      documentId: string,
      pages: { page: number; text: string }[],
      tier: string,
      meta: Partial<CorpusMeta>,
    ) => {
      setProgress("Normalizing and chunking…");
      const ingest = await callFunction<{ chunks: number }>("corpus-ingest", {
        document_id: documentId,
        pages,
        extraction_tier: tier,
        exam_category_id: meta.exam_category_id ?? null,
        chapter_id: meta.chapter_id ?? null,
        source_label: meta.source_label ?? null,
      });

      setProgress("Generating embeddings…");
      const embed = await callFunction<{ embeddings_pending?: boolean; reason?: string }>(
        "corpus-embed",
        { document_id: documentId },
      );

      await refresh();
      setProgress(null);
      return {
        chunks: ingest.chunks,
        embeddingsPending: Boolean(embed?.embeddings_pending),
        reason: embed?.reason,
      };
    },
    [refresh],
  );

  const upload = useCallback(
    async (file: File, meta: CorpusMeta) => {
      setBusy(true);
      try {
        const mode = detectMode(file);

        setProgress("Hashing file…");
        const hash = await sha256(file);

        setProgress("Uploading to Google Drive…");
        const drive = await uploadToDrive(file, meta, mode);

        const registered = await callFunction<{
          duplicate: boolean;
          document: { id: string; drive_web_link?: string | null };
        }>("corpus-register", {
          file_name: file.name,
          document_hash: hash,
          drive_file_id: drive.drive_file_id,
          drive_web_link: drive.drive_web_link,
          drive_folder_path: drive.drive_folder_path,
          ingestion_mode: mode,
          file_size: file.size,
          title: meta.title,
          subject: meta.subject,
          exam_category_id: meta.exam_category_id,
          chapter_id: meta.chapter_id,
          description: meta.description,
          document_type: meta.document_type,
          source_label: meta.source_label,
          academic_year: meta.academic_year,
        });

        if (registered.duplicate) {
          await refresh();
          setProgress(null);
          return {
            duplicate: true,
            skipped: false,
            chunks: 0,
            embeddingsPending: false,
            driveLink: drive.drive_web_link,
            folderPath: drive.drive_folder_path,
            reason: undefined as string | undefined,
          };
        }

        if (mode === "reference") {
          await supabase
            .from("user_pdf_documents")
            .update({ status: "stored", processing_stage: "reference_only" })
            .eq("id", registered.document.id);
          await refresh();
          setProgress(null);
          return {
            duplicate: false,
            skipped: true,
            chunks: 0,
            embeddingsPending: false,
            driveLink: drive.drive_web_link,
            folderPath: drive.drive_folder_path,
            reason: undefined as string | undefined,
          };
        }

        const { pages, tier } = await pagesFromSource(mode, { file, docxPages: drive.pages });
        const result = await ingestAndEmbed(registered.document.id, pages, tier, meta);
        return {
          duplicate: false,
          skipped: false,
          driveLink: drive.drive_web_link,
          folderPath: drive.drive_folder_path,
          ...result,
        };
      } finally {
        setBusy(false);
        setProgress(null);
      }
    },
    [ingestAndEmbed, pagesFromSource, refresh],
  );

  const retry = useCallback(
    async (doc: CorpusDocument) => {
      setBusy(true);
      try {
        // Chunks already exist and embeddings are the only missing stage.
        if (doc.processing_stage === "awaiting_embedding" && (doc.chunks_count ?? 0) > 0) {
          setProgress("Generating embeddings…");
          const embed = await callFunction<{ embeddings_pending?: boolean; reason?: string }>(
            "corpus-embed",
            { document_id: doc.id },
          );
          await refresh();
          return { embeddingsPending: Boolean(embed?.embeddings_pending), reason: embed?.reason };
        }

        const mode = (doc.ingestion_mode as IngestionMode) || "pdf";
        if (mode === "reference") throw new Error("Reference-only files are not ingested");

        let pages: { page: number; text: string }[];
        let tier: string;

        if (doc.drive_file_id) {
          setProgress("Downloading from Google Drive…");
          const bytes = await driveBytes(doc.drive_file_id);
          if (mode === "docx") {
            throw new Error("Re-upload the DOCX file to re-extract its text");
          }
          ({ pages, tier } = await pagesFromSource(mode, { bytes }));
        } else if (doc.storage_path) {
          // Legacy documents still living in Supabase Storage.
          const extraction = await extractPdfText(`admin-corpus/${doc.storage_path}`);
          pages = extraction.pages.map((p) => ({ page: p.page, text: p.text }));
          tier = "native";
        } else {
          throw new Error("This document has no stored file to reprocess");
        }

        return await ingestAndEmbed(doc.id, pages, tier, {});
      } finally {
        setBusy(false);
        setProgress(null);
      }
    },
    [ingestAndEmbed, pagesFromSource, refresh],
  );

  return { documents, loading, busy, progress, refresh, upload, retry };
}
