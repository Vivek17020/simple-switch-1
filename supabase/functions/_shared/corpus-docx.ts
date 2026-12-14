import mammoth from "npm:mammoth@1.8.0";
import { HttpError } from "./corpus-auth.ts";

const MAX_BLOCK_CHARS = 3000;

/**
 * Extracts plain text from a DOCX and splits it into pseudo-pages so the existing
 * page-aware chunker can consume it unchanged. Deterministic, no LLM.
 */
export async function docxToPages(bytes: Uint8Array): Promise<{ page: number; text: string }[]> {
  let raw = "";
  try {
    const result = await mammoth.extractRawText({
      buffer: bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
    });
    raw = typeof result?.value === "string" ? result.value : "";
  } catch (err) {
    throw new HttpError(422, `Could not read the DOCX file: ${err instanceof Error ? err.message : "unknown error"}`);
  }

  const paragraphs = raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  if (!paragraphs.length) throw new HttpError(422, "The DOCX file contains no readable text");

  const pages: { page: number; text: string }[] = [];
  let buffer = "";

  const flush = () => {
    if (buffer.trim()) pages.push({ page: pages.length + 1, text: buffer.trim() });
    buffer = "";
  };

  for (const para of paragraphs) {
    if (buffer.length + para.length + 1 > MAX_BLOCK_CHARS && buffer) flush();
    buffer += (buffer ? "\n" : "") + para;
  }
  flush();

  return pages;
}
