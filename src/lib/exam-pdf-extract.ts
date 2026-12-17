import * as pdfjsLib from "pdfjs-dist";
import "@/lib/pdfjs-worker";
import { supabase } from "@/integrations/supabase/client";


export interface PdfPage {
  page: number;
  text: string;
  /** Characters of real text found on the page — low values mean the page is a scan. */
  density: number;
}

export interface PdfExtractResult {
  pages: PdfPage[];
  text: string;
  scannedPages: number[];
}

/** A PDF source: a URL, a private "bucket/path" reference, or the raw bytes themselves. */
export type PdfSource = string | File | Blob | ArrayBuffer | Uint8Array;

/** Stored value is either a public URL or a private "bucket/path" reference we sign here. */
export async function resolveFileUrl(ref: string): Promise<string> {
  if (/^https?:\/\//i.test(ref)) return ref;
  const [bucket, ...rest] = ref.replace(/^\/+/, "").split("/");
  const { data, error } = await supabase.storage
    .from(bucket)
    .createSignedUrl(rest.join("/"), 600);
  if (error || !data?.signedUrl) throw new Error("Could not open the stored PDF");
  return data.signedUrl;
}

async function toBytes(source: PdfSource): Promise<Uint8Array> {
  if (typeof source === "string") {
    const url = await resolveFileUrl(source);
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Could not download the PDF (${res.status})`);
    return new Uint8Array(await res.arrayBuffer());
  }
  if (source instanceof Uint8Array) return source;
  if (source instanceof ArrayBuffer) return new Uint8Array(source);
  return new Uint8Array(await source.arrayBuffer());
}

async function loadDocument(source: PdfSource) {
  const data = await toBytes(source);
  if (!data.byteLength) throw new Error("The uploaded PDF is empty");
  return pdfjsLib.getDocument({ data }).promise;
}

/** Rebuilds lines from positioned text items so options stay on their own lines. */
function itemsToText(items: { str: string; transform: number[] }[]): string {
  const rows = new Map<number, { x: number; str: string }[]>();
  for (const item of items) {
    if (!item.str) continue;
    const y = Math.round(item.transform[5] / 3) * 3;
    const row = rows.get(y) || [];
    row.push({ x: item.transform[4], str: item.str });
    rows.set(y, row);
  }
  return [...rows.entries()]
    .sort((a, b) => b[0] - a[0])
    .map(([, row]) =>
      row
        .sort((a, b) => a.x - b.x)
        .map((c) => c.str)
        .join(" ")
        .replace(/\s+/g, " ")
        .trim(),
    )
    .filter(Boolean)
    .join("\n");
}

/** Tier 1: free, local text-layer extraction. No AI, no network beyond the PDF itself. */
export async function extractPdfText(ref: PdfSource): Promise<PdfExtractResult> {
  const pdf = await loadDocument(ref);
  const pages: PdfPage[] = [];
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const content = await page.getTextContent();
    const text = itemsToText(content.items as { str: string; transform: number[] }[]);
    pages.push({ page: i, text, density: text.replace(/\s/g, "").length });
  }
  return {
    pages,
    text: pages.map((p) => p.text).join("\n\n"),
    scannedPages: pages.filter((p) => p.density < 120).map((p) => p.page),
  };
}

/** Tier 3: rasterise only the pages that have no usable text layer. */
export async function renderPagesAsJpeg(
  ref: PdfSource,
  pageNumbers: number[],
  scale = 2,
): Promise<{ page: number; dataUrl: string }[]> {
  const pdf = await loadDocument(ref);
  const out: { page: number; dataUrl: string }[] = [];
  for (const num of pageNumbers) {
    if (num < 1 || num > pdf.numPages) continue;
    const page = await pdf.getPage(num);
    const viewport = page.getViewport({ scale });
    const canvas = document.createElement("canvas");
    canvas.width = Math.floor(viewport.width);
    canvas.height = Math.floor(viewport.height);
    const ctx = canvas.getContext("2d");
    if (!ctx) continue;
    await page.render({ canvasContext: ctx, viewport, canvas }).promise;
    out.push({ page: num, dataUrl: canvas.toDataURL("image/jpeg", 0.72) });
  }
  return out;
}
