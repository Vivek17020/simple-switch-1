/**
 * Deterministic normalization + chunking for the admin source corpus.
 * No LLM is used here. Nothing is summarised, paraphrased or rewritten —
 * math, Greek letters, chemical notation, numbering and bullets survive verbatim.
 */

export interface RawPage {
  page: number;
  text: string;
}

export interface Chunk {
  page_number: number;
  chunk_index: number;
  content_chunk: string;
  token_count: number;
  content_type: "heading" | "source";
}

const MAX_CHARS = 1200;
const OVERLAP_CHARS = 120;
const HEADER_FOOTER_RATIO = 0.6;
const HEADER_FOOTER_MAX_LEN = 90;

/** Collapse whitespace, drop form feeds, join hyphen-broken words. */
export function normalizePageText(input: string): string {
  return input
    .replace(/\r\n?/g, "\n")
    .replace(/\f/g, "\n")
    .replace(/\u00ad/g, "")
    // Postgres rejects NUL bytes and lone surrogates; bidi/zero-width marks are
    // invisible noise that PDF extraction routinely emits. Drop them all.
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "")
    .replace(/[\u200b-\u200f\u2028\u2029\u202a-\u202e\u2066-\u2069\ufeff]/g, "")
    .replace(/[\ud800-\udfff]/g, "")
    .split("\n")
    .map((line) => line.replace(/[ \t\u00a0]+/g, " ").trim())
    .join("\n")
    .replace(/([A-Za-z\u00c0-\u024f])-\n([a-z\u00c0-\u024f])/g, "$1$2")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/**
 * Removes running headers/footers only when the identical line sits at the same
 * position (first or last line) on >= 60% of pages and is short. Below that
 * confidence the line is kept — we never guess content away.
 */
export function stripRunningHeaders(pages: RawPage[]): RawPage[] {
  if (pages.length < 4) return pages;

  const first = new Map<string, number>();
  const last = new Map<string, number>();
  for (const p of pages) {
    const lines = p.text.split("\n").filter(Boolean);
    if (!lines.length) continue;
    const f = lines[0].trim();
    const l = lines[lines.length - 1].trim();
    if (f && f.length <= HEADER_FOOTER_MAX_LEN) first.set(f, (first.get(f) || 0) + 1);
    if (l && l.length <= HEADER_FOOTER_MAX_LEN) last.set(l, (last.get(l) || 0) + 1);
  }

  const threshold = Math.ceil(pages.length * HEADER_FOOTER_RATIO);
  const repeatedFirst = new Set([...first].filter(([, n]) => n >= threshold).map(([s]) => s));
  const repeatedLast = new Set([...last].filter(([, n]) => n >= threshold).map(([s]) => s));
  if (!repeatedFirst.size && !repeatedLast.size) return pages;

  return pages.map((p) => {
    const lines = p.text.split("\n");
    if (lines.length && repeatedFirst.has(lines[0].trim())) lines.shift();
    if (lines.length && repeatedLast.has(lines[lines.length - 1].trim())) lines.pop();
    return { page: p.page, text: lines.join("\n").trim() };
  });
}

/** Conservative heading detector — structural signals only, no semantics. */
export function isHeading(line: string): boolean {
  const s = line.trim();
  if (!s || s.length > 90) return false;
  if (/[.;:,]$/.test(s) && !/^\d+(\.\d+)*\.?\s/.test(s)) return false;
  if (/^(chapter|unit|section|part|topic|exercise|lesson)\b/i.test(s)) return true;
  if (/^\d+(\.\d+)*\.?\s+\S/.test(s) && s.length <= 70) return true;
  const letters = s.replace(/[^A-Za-z]/g, "");
  if (letters.length >= 4 && letters === letters.toUpperCase()) return true;
  return false;
}

function splitBlocks(text: string): { text: string; heading: boolean }[] {
  const blocks: { text: string; heading: boolean }[] = [];
  let buffer: string[] = [];

  const flush = () => {
    const joined = buffer.join("\n").trim();
    if (joined) blocks.push({ text: joined, heading: false });
    buffer = [];
  };

  for (const line of text.split("\n")) {
    if (isHeading(line)) {
      flush();
      blocks.push({ text: line.trim(), heading: true });
      continue;
    }
    if (!line.trim()) {
      flush();
      continue;
    }
    buffer.push(line);
  }
  flush();
  return blocks;
}

/** Sentence split that keeps numbering like "1." and decimals intact. */
function splitSentences(paragraph: string): string[] {
  const parts = paragraph.match(/[^.!?\n]+(?:[.!?]+(?=\s|$)|\n|$)/g);
  if (!parts) return [paragraph];
  return parts.map((p) => p.trim()).filter(Boolean);
}

function estimateTokens(text: string): number {
  return Math.max(1, Math.ceil(text.length / 4));
}

/** Chunks one page. chunk_index restarts per page so identity is stable on retries. */
export function chunkPage(page: number, text: string): Chunk[] {
  const chunks: Chunk[] = [];
  if (!text.trim()) return chunks;

  let current = "";
  let pendingContent = false; // true once real (non-overlap) text sits in `current`
  let startsWithHeading = false;
  let index = 0;

  const emit = (body: string, heading: boolean) => {
    const trimmed = body.trim();
    if (!trimmed) return;
    chunks.push({
      page_number: page,
      chunk_index: index++,
      content_chunk: trimmed,
      token_count: estimateTokens(trimmed),
      content_type: heading ? "heading" : "source",
    });
  };

  const flush = () => {
    if (!pendingContent) return;
    emit(current, startsWithHeading);
    current = current.trim().slice(-OVERLAP_CHARS);
    pendingContent = false;
    startsWithHeading = false;
  };

  const units: { text: string; heading: boolean }[] = [];
  for (const block of splitBlocks(text)) {
    if (block.heading) units.push({ text: block.text, heading: true });
    else for (const s of splitSentences(block.text)) units.push({ text: s, heading: false });
  }

  for (const unit of units) {
    // Oversized single unit: hard-split so nothing is dropped.
    if (unit.text.length > MAX_CHARS) {
      flush();
      for (let i = 0; i < unit.text.length; i += MAX_CHARS - OVERLAP_CHARS) {
        emit(unit.text.slice(i, i + MAX_CHARS), unit.heading && i === 0);
      }
      current = unit.text.slice(-OVERLAP_CHARS);
      pendingContent = false;
      startsWithHeading = false;
      continue;
    }

    const candidate = current ? `${current}\n${unit.text}` : unit.text;
    if (candidate.length > MAX_CHARS && pendingContent) {
      flush();
      current = current ? `${current}\n${unit.text}` : unit.text;
    } else {
      if (!pendingContent && unit.heading) startsWithHeading = true;
      current = candidate;
    }
    pendingContent = true;
  }

  flush();
  return chunks;
}


export function buildChunks(pages: RawPage[]): Chunk[] {
  const normalized = stripRunningHeaders(
    pages.map((p) => ({ page: p.page, text: normalizePageText(p.text || "") })),
  );
  return normalized.flatMap((p) => chunkPage(p.page, p.text));
}

export function corpusStats(pages: RawPage[]) {
  const normalized = pages.map((p) => normalizePageText(p.text || ""));
  return {
    pages_with_text: normalized.filter((t) => t.replace(/\s/g, "").length >= 20).length,
    total_characters: normalized.reduce((sum, t) => sum + t.length, 0),
  };
}
