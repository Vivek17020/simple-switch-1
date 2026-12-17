/**
 * Rule-based question segmentation for Indian government exam papers.
 * Pure functions, zero cost: this runs in the browser before any AI is involved.
 */

export interface ParsedQuestion {
  question_number: number;
  question_text: string;
  option_a: string;
  option_b: string;
  option_c: string;
  option_d: string;
  correct_option: string | null;
  source: "rules";
}

export interface ParseResult {
  questions: ParsedQuestion[];
  /** Text blocks the rules could not turn into a clean question — these go to the AI pass. */
  unparsedChunks: string[];
  keyEntries: number;
}

const DEV_DIGITS: Record<string, string> = {
  "०": "0", "१": "1", "२": "2", "३": "3", "४": "4",
  "५": "5", "६": "6", "७": "7", "८": "8", "९": "9",
};

function normalise(raw: string): string {
  return raw
    .replace(/[०-९]/g, (d) => DEV_DIGITS[d] ?? d)
    .replace(/\r/g, "")
    .replace(/[ \t]+/g, " ")
    .replace(/\u00a0/g, " ")
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => !/^page\s*\d+(\s*of\s*\d+)?$/i.test(l))
    .join("\n");
}

const QUESTION_START = /^(?:Q\s*\.?\s*)?(\d{1,3})\s*[.)\]:-]\s*(.*)$/i;
const OPTION_START = /^\(?\s*([a-dA-D1-4])\s*[.)\]:-]\s*(.*)$/;

/** "Ans (A)", "Answer: B", "Correct Ans. 3", "उत्तर : (घ)" — printed next to the question. */
const ANSWER_ANNOTATION =
  /(?:correct\s*)?(?:ans(?:wer)?|उत्तर|सही\s*उत्तर)\s*[:.\-–]?\s*\(?\s*([a-dA-D1-4अबसद])\s*\)?\.?(?![\w\u0900-\u097F])/gi;


const HINDI_OPTION: Record<string, "a" | "b" | "c" | "d"> = {
  "अ": "a", "ब": "b", "स": "c", "द": "d",
};

function answerLetter(raw: string): "a" | "b" | "c" | "d" | null {
  const v = raw.trim();
  if (HINDI_OPTION[v]) return HINDI_OPTION[v];
  const lower = v.toLowerCase();
  if (lower >= "1" && lower <= "4") return (["a", "b", "c", "d"] as const)[Number(lower) - 1];
  if (["a", "b", "c", "d"].includes(lower)) return lower as "a" | "b" | "c" | "d";
  return null;
}

/**
 * Pulls an inline answer annotation out of a piece of text and returns the text
 * with the annotation removed. Never guesses: returns null when nothing matches.
 */
export function extractInlineAnswer(raw: string): { text: string; answer: "a" | "b" | "c" | "d" | null } {
  if (!raw) return { text: raw, answer: null };
  let answer: "a" | "b" | "c" | "d" | null = null;
  const text = raw.replace(ANSWER_ANNOTATION, (match, group: string) => {
    const letter = answerLetter(group);
    if (!letter) return match;
    answer = answer ?? letter;
    return " ";
  });
  return { text: text.replace(/\s+/g, " ").replace(/\s+([,.;:])/g, "$1").trim(), answer };
}


/** "1-A 2-C", "1. (a)", "Q1 - B" style keys, usually printed at the end of the paper. */
export function parseAnswerKey(raw: string): Map<number, string> {
  const key = new Map<number, string>();
  const text = normalise(raw);
  const re = /(?:Q\s*\.?\s*)?(\d{1,3})\s*[-–.):]?\s*\(?\s*([a-dA-D])\s*\)?(?=\s|$)/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(text))) {
    const num = Number(match[1]);
    if (num > 0 && num < 500) key.set(num, match[2].toLowerCase());
  }
  return key;
}

function optionLetter(marker: string): "a" | "b" | "c" | "d" {
  const lower = marker.toLowerCase();
  if (lower >= "1" && lower <= "4") return (["a", "b", "c", "d"] as const)[Number(lower) - 1];
  return lower as "a" | "b" | "c" | "d";
}

interface Block {
  number: number;
  lines: string[];
}

function splitIntoBlocks(text: string): { blocks: Block[]; preamble: string[] } {
  const blocks: Block[] = [];
  const preamble: string[] = [];
  let current: Block | null = null;
  let expected = 1;

  for (const line of text.split("\n")) {
    const start = QUESTION_START.exec(line);
    // Only treat a numbered line as a new question when the number moves forward sanely,
    // so "2019" inside a sentence or an option "1." never splits a question.
    if (start) {
      const num = Number(start[1]);
      if (num >= expected && num <= expected + 3) {
        if (current) blocks.push(current);
        current = { number: num, lines: start[2] ? [start[2]] : [] };
        expected = num + 1;
        continue;
      }
    }
    if (current) current.lines.push(line);
    else if (line) preamble.push(line);
  }
  if (current) blocks.push(current);
  return { blocks, preamble };
}

function buildQuestion(block: Block): ParsedQuestion | null {
  const options: Record<string, string> = {};
  const questionLines: string[] = [];
  let lastLetter: string | null = null;
  let inlineAnswer: "a" | "b" | "c" | "d" | null = null;

  for (const rawLine of block.lines) {
    // Strip any "Ans (A)" / "Answer: 3" / "उत्तर: (ब)" annotation before parsing the line.
    const stripped = extractInlineAnswer(rawLine);
    if (stripped.answer) inlineAnswer = inlineAnswer ?? stripped.answer;
    const line = stripped.text;
    if (!line) continue;

    // Options crammed onto one line: "(a) foo (b) bar (c) baz (d) qux"
    const inline = line.match(/\(?\s*[aA1]\s*[.)\]:-]\s*.+\(?\s*[bB2]\s*[.)\]:-]\s*.+/);
    if (inline && Object.keys(options).length === 0) {
      const parts = line.split(/\(?\s*([a-dA-D1-4])\s*[.)\]:-]\s*/).slice(1);
      for (let i = 0; i + 1 < parts.length; i += 2) {
        options[optionLetter(parts[i])] = parts[i + 1].trim();
      }
      lastLetter = "d";
      continue;
    }

    const opt = OPTION_START.exec(line);
    if (opt) {
      const letter = optionLetter(opt[1]);
      // Options must arrive in order; anything else is body text.
      const order = ["a", "b", "c", "d"];
      if (order.indexOf(letter) === Object.keys(options).length) {
        options[letter] = opt[2].trim();
        lastLetter = letter;
        continue;
      }
    }

    if (lastLetter && options[lastLetter] !== undefined) {
      options[lastLetter] = `${options[lastLetter]} ${line}`.trim();
    } else {
      questionLines.push(line);
    }
  }

  const question_text = questionLines.join(" ").replace(/\s+/g, " ").trim();
  const complete = ["a", "b", "c", "d"].every((l) => (options[l] || "").trim().length > 0);
  if (!complete || question_text.length < 12) return null;

  return {
    question_number: block.number,
    question_text,
    option_a: options.a.trim(),
    option_b: options.b.trim(),
    option_c: options.c.trim(),
    option_d: options.d.trim(),
    correct_option: inlineAnswer,
    source: "rules",
  };
}


/** Chunk leftover text so each AI request stays comfortably inside the context window. */
export function chunkText(text: string, max = 12000): string[] {
  const chunks: string[] = [];
  let buffer = "";
  for (const part of text.split(/\n(?=\s*(?:Q\s*\.?\s*)?\d{1,3}\s*[.)\]:-])/)) {
    if (buffer.length + part.length > max && buffer) {
      chunks.push(buffer);
      buffer = "";
    }
    buffer += (buffer ? "\n" : "") + part;
  }
  if (buffer.trim()) chunks.push(buffer);
  return chunks;
}

export function parseQuestions(paperText: string, answerKeyText?: string): ParseResult {
  const text = normalise(paperText);
  const { blocks } = splitIntoBlocks(text);

  const questions: ParsedQuestion[] = [];
  const failed: string[] = [];
  for (const block of blocks) {
    const q = buildQuestion(block);
    if (q) questions.push(q);
    else failed.push(`${block.number}. ${block.lines.join("\n")}`);
  }

  // The key may be printed inside the paper itself or supplied as a separate document.
  const key = parseAnswerKey(answerKeyText || "");
  if (key.size === 0) {
    const tail = text.slice(Math.floor(text.length * 0.75));
    if (/answer\s*key|उत्तर/i.test(tail)) {
      for (const [num, letter] of parseAnswerKey(tail)) key.set(num, letter);
    }
  }
  for (const q of questions) {
    const letter = key.get(q.question_number);
    if (letter) q.correct_option = letter;
  }

  return {
    questions,
    unparsedChunks: failed.length ? chunkText(failed.join("\n\n")) : [],
    keyEntries: key.size,
  };
}
