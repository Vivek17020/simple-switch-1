import * as pdfjsLib from "pdfjs-dist";
import "@/lib/pdfjs-worker";
import mammoth from "mammoth";


export interface ResumeParseResult {
  text: string;
  fileType: "pdf" | "docx" | "txt";
  fileName: string;
  meta: {
    pageCount?: number;
    hasImages: boolean;
    hasTables: boolean;
    hasMultipleColumns: boolean;
    hasHeadersFooters: boolean;
    imageCount: number;
    wordCount: number;
  };
}

export async function parseResume(file: File): Promise<ResumeParseResult> {
  const name = file.name.toLowerCase();

  if (name.endsWith(".pdf") || file.type === "application/pdf") {
    return parsePdf(file);
  }
  if (name.endsWith(".docx") || file.type.includes("wordprocessingml")) {
    return parseDocx(file);
  }
  if (name.endsWith(".txt") || file.type === "text/plain") {
    const text = await file.text();
    return {
      text,
      fileType: "txt",
      fileName: file.name,
      meta: {
        hasImages: false,
        hasTables: false,
        hasMultipleColumns: false,
        hasHeadersFooters: false,
        imageCount: 0,
        wordCount: countWords(text),
      },
    };
  }
  throw new Error("Unsupported file type. Please upload a PDF, DOCX, or TXT file.");
}

async function parsePdf(file: File): Promise<ResumeParseResult> {
  const buf = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: buf }).promise;
  let text = "";
  let imageCount = 0;
  let hasMultipleColumns = false;
  const xPositionsPerPage: number[][] = [];

  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const content = await page.getTextContent();
    const xs: number[] = [];
    for (const item of content.items as any[]) {
      if (typeof item.str === "string") {
        text += item.str + " ";
        if (item.transform) xs.push(item.transform[4]);
      }
    }
    text += "\n";
    xPositionsPerPage.push(xs);
    // count images via operator list
    try {
      const ops = await page.getOperatorList();
      for (const fn of ops.fnArray) {
        // 82 = paintImageXObject, 85 = paintInlineImageXObject (approx across versions)
        if (fn === (pdfjsLib as any).OPS?.paintImageXObject || fn === 82) imageCount++;
      }
    } catch {}
  }

  // Heuristic: multi-column if x-positions on any page cluster into two distinct bands
  for (const xs of xPositionsPerPage) {
    if (xs.length < 20) continue;
    const min = Math.min(...xs);
    const max = Math.max(...xs);
    if (max - min < 100) continue;
    const mid = (min + max) / 2;
    const left = xs.filter((x) => x < mid - 20).length;
    const right = xs.filter((x) => x > mid + 20).length;
    if (left > 15 && right > 15 && Math.abs(left - right) / Math.max(left, right) < 0.5) {
      hasMultipleColumns = true;
      break;
    }
  }

  return {
    text: normalizeWhitespace(text),
    fileType: "pdf",
    fileName: file.name,
    meta: {
      pageCount: pdf.numPages,
      hasImages: imageCount > 0,
      hasTables: false, // PDF table detection is unreliable client-side
      hasMultipleColumns,
      hasHeadersFooters: false,
      imageCount,
      wordCount: countWords(text),
    },
  };
}

async function parseDocx(file: File): Promise<ResumeParseResult> {
  const buf = await file.arrayBuffer();
  const { value: text } = await mammoth.extractRawText({ arrayBuffer: buf });

  // Inspect raw XML for structural elements
  const zip = await unzipFirst(buf, ["word/document.xml", "word/header1.xml", "word/footer1.xml"]);
  const docXml = zip["word/document.xml"] || "";
  const hasHeadersFooters = !!(zip["word/header1.xml"] || zip["word/footer1.xml"]);
  const hasTables = /<w:tbl[\s>]/.test(docXml);
  const hasMultipleColumns = /<w:cols[^>]*w:num="([2-9]|\d{2,})"/.test(docXml);
  const imageCount = (docXml.match(/<w:drawing/g) || []).length;

  return {
    text: normalizeWhitespace(text),
    fileType: "docx",
    fileName: file.name,
    meta: {
      hasImages: imageCount > 0,
      hasTables,
      hasMultipleColumns,
      hasHeadersFooters,
      imageCount,
      wordCount: countWords(text),
    },
  };
}

// Minimal DOCX (zip) reader — extract specified files as UTF-8 strings.
async function unzipFirst(buf: ArrayBuffer, wanted: string[]): Promise<Record<string, string>> {
  // Use browser's DecompressionStream (widely supported) on raw deflate entries.
  const view = new DataView(buf);
  const bytes = new Uint8Array(buf);
  const results: Record<string, string> = {};

  // Find EOCD
  let eocd = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65558); i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) return results;
  const cdCount = view.getUint16(eocd + 10, true);
  const cdOffset = view.getUint32(eocd + 16, true);

  let p = cdOffset;
  for (let i = 0; i < cdCount; i++) {
    if (view.getUint32(p, true) !== 0x02014b50) break;
    const method = view.getUint16(p + 10, true);
    const compSize = view.getUint32(p + 20, true);
    const nameLen = view.getUint16(p + 28, true);
    const extraLen = view.getUint16(p + 30, true);
    const commentLen = view.getUint16(p + 32, true);
    const localHdr = view.getUint32(p + 42, true);
    const name = new TextDecoder().decode(bytes.subarray(p + 46, p + 46 + nameLen));
    p += 46 + nameLen + extraLen + commentLen;

    if (!wanted.includes(name)) continue;

    // Read local file header
    const lNameLen = view.getUint16(localHdr + 26, true);
    const lExtraLen = view.getUint16(localHdr + 28, true);
    const dataStart = localHdr + 30 + lNameLen + lExtraLen;
    const raw = bytes.subarray(dataStart, dataStart + compSize);

    let out: Uint8Array;
    if (method === 0) {
      out = raw;
    } else if (method === 8) {
      try {
        const ds = new (globalThis as any).DecompressionStream("deflate-raw");
        const stream = new Response(raw).body!.pipeThrough(ds);
        out = new Uint8Array(await new Response(stream).arrayBuffer());
      } catch {
        continue;
      }
    } else {
      continue;
    }
    results[name] = new TextDecoder().decode(out);
  }
  return results;
}

function normalizeWhitespace(s: string): string {
  return s.replace(/\r\n?/g, "\n").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();
}

function countWords(s: string): number {
  return (s.match(/\b\w+\b/g) || []).length;
}
