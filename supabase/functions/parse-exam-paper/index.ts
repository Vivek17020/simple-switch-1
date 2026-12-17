import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { createClient } from "npm:@supabase/supabase-js@2";

const GATEWAY = "https://ai.gateway.lovable.dev/v1/chat/completions";
const MODEL = "openai/gpt-5.6-sol";

interface ExtractedQuestion {
  question_number?: number;
  question_text?: string;
  option_a?: string;
  option_b?: string;
  option_c?: string;
  option_d?: string;
  correct_option?: string | null;
  explanation?: string | null;
  subject?: string | null;
  topic?: string | null;
  difficulty?: string | null;
  confidence?: number | null;
}

interface IncomingQuestion extends ExtractedQuestion {
  source?: string;
}

const SYSTEM = `You extract multiple-choice questions from plain text taken from Indian government exam papers.
Return ONLY a JSON object: {"questions":[...]}. Each question object has:
question_number (integer), question_text (string), option_a, option_b, option_c, option_d (strings),
correct_option ("a"|"b"|"c"|"d" or null when the text gives no key),
explanation (string or null), subject (string or null), topic (string or null),
difficulty ("easy"|"medium"|"hard" or null), confidence (0-1 number).
Rules:
- Preserve the original wording and numbering. Do not invent questions or answers.
- If an answer key block appears, match it to the question numbers.
- Never guess a correct_option: use null when the text does not state it.
- Skip headers, footers, page numbers and instructions.
- Keep the output limited to at most 60 questions per response.`;

/** "Ans (A)", "Answer: B", "Correct Ans. 3", "उत्तर : (ब)" printed inline with the question. */
const ANSWER_ANNOTATION =
  /(?:correct\s*)?(?:ans(?:wer)?|उत्तर|सही\s*उत्तर)\s*[:.\-–]?\s*\(?\s*([a-dA-D1-4अबसद])\s*\)?\.?(?![\w\u0900-\u097F])/gi;

const HINDI_OPTION: Record<string, string> = { "अ": "a", "ब": "b", "स": "c", "द": "d" };

function answerLetter(raw: string): string | null {
  const v = raw.trim();
  if (HINDI_OPTION[v]) return HINDI_OPTION[v];
  const lower = v.toLowerCase();
  if (lower >= "1" && lower <= "4") return ["a", "b", "c", "d"][Number(lower) - 1];
  return ["a", "b", "c", "d"].includes(lower) ? lower : null;
}

/** Removes an inline answer annotation and reports the letter it stated. Never guesses. */
function extractInlineAnswer(raw: string | null | undefined): { text: string; answer: string | null } {
  if (!raw) return { text: (raw || "").trim(), answer: null };
  let answer: string | null = null;
  const text = raw.replace(ANSWER_ANNOTATION, (match, group: string) => {
    const letter = answerLetter(group);
    if (!letter) return match;
    answer = answer ?? letter;
    return " ";
  });
  return { text: text.replace(/\s+/g, " ").replace(/\s+([,.;:])/g, "$1").trim(), answer };
}

/** Strips annotations from every text field and back-fills correct_option from them. */
function applyInlineAnswers(q: ExtractedQuestion): ExtractedQuestion {
  let found: string | null = null;
  const clean = (v: string | null | undefined) => {
    const r = extractInlineAnswer(v);
    if (r.answer) found = found ?? r.answer;
    return r.text;
  };
  const out: ExtractedQuestion = {
    ...q,
    question_text: clean(q.question_text),
    option_a: clean(q.option_a),
    option_b: clean(q.option_b),
    option_c: clean(q.option_c),
    option_d: clean(q.option_d),
    explanation: q.explanation ? clean(q.explanation) : q.explanation ?? null,
  };
  const stated = (q.correct_option || "").toLowerCase();
  out.correct_option = ["a", "b", "c", "d"].includes(stated) ? stated : found;
  return out;
}

/** Validation flags decide whether a question can even be considered for approval. */
function validate(q: ExtractedQuestion, seen: Set<string>): string[] {
  const flags: string[] = [];
  const opts = [q.option_a, q.option_b, q.option_c, q.option_d].map((o) => (o || "").trim());
  if (opts.some((o) => !o)) flags.push("missing_option");
  const unique = new Set(opts.filter(Boolean));
  if (unique.size !== opts.filter(Boolean).length) flags.push("duplicate_option");
  const correct = (q.correct_option || "").toLowerCase();
  if (!correct) flags.push("missing_correct_answer");
  else if (!["a", "b", "c", "d"].includes(correct)) flags.push("invalid_answer");
  const text = (q.question_text || "").trim();
  if (text.length < 12) flags.push("short_question");
  const key = text.toLowerCase().slice(0, 120);
  if (key && seen.has(key)) flags.push("duplicate_question");
  if (key) seen.add(key);
  if ((q.confidence ?? 1) < 0.6) flags.push("low_confidence");
  return flags;
}

function toRow(paperId: string, incoming: ExtractedQuestion, fallbackNumber: number, source: string, seen: Set<string>) {
  const q = applyInlineAnswers(incoming);
  const flags = validate(q, seen);
  return {
    paper_id: paperId,
    question_number: Number.isFinite(q.question_number) ? Number(q.question_number) : fallbackNumber,
    question_text: (q.question_text || "").trim(),
    option_a: (q.option_a || "").trim(),
    option_b: (q.option_b || "").trim(),
    option_c: (q.option_c || "").trim(),
    option_d: (q.option_d || "").trim(),
    correct_option: ["a", "b", "c", "d"].includes((q.correct_option || "").toLowerCase())
      ? (q.correct_option || "").toLowerCase()
      : null,
    explanation: q.explanation || null,
    subject: q.subject || null,
    topic: q.topic || null,
    difficulty: q.difficulty || null,
    status: "needs_review",
    validation_flags: flags,
    extraction_confidence: q.confidence ?? (source === "rules" ? 0.9 : null),
  };
}


async function aiExtract(chunk: string, answerKeyText: string | undefined, apiKey: string) {
  const res = await fetch(GATEWAY, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({
      model: MODEL,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: SYSTEM },
        {
          role: "user",
          content:
            `Extract every multiple-choice question from this text.\n\nTEXT:\n${chunk}` +
            (answerKeyText ? `\n\nANSWER KEY:\n${answerKeyText.slice(0, 6000)}` : ""),
        },
      ],
    }),
  });

  if (!res.ok) {
    const detail = await res.text();
    if (res.status === 429) throw new Error("AI rate limit reached. Try again in a minute.");
    if (res.status === 402) throw new Error("AI credits exhausted. Add credits to continue extracting.");
    throw new Error(`AI pass failed (${res.status}): ${detail.slice(0, 300)}`);
  }

  const data = await res.json();
  const raw: string = data.choices?.[0]?.message?.content || "";
  const jsonText = raw.slice(raw.indexOf("{"), raw.lastIndexOf("}") + 1);
  try {
    const parsed = JSON.parse(jsonText) as { questions?: ExtractedQuestion[] };
    return Array.isArray(parsed.questions) ? parsed.questions : [];
  } catch {
    return [];
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  let paperId: string | null = null;
  try {
    const body = await req.json();
    paperId = typeof body?.paperId === "string" ? body.paperId : null;
    const questions: IncomingQuestion[] = Array.isArray(body?.questions) ? body.questions : [];
    const chunks: string[] = Array.isArray(body?.chunks)
      ? body.chunks.filter((c: unknown) => typeof c === "string" && c.trim().length > 40)
      : [];
    const answerKeyText: string | undefined =
      typeof body?.answerKeyText === "string" ? body.answerKeyText : undefined;
    const replace = body?.replace !== false;

    if (!paperId) {
      return new Response(JSON.stringify({ error: "paperId is required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    if (!questions.length && !chunks.length) {
      return new Response(
        JSON.stringify({ error: "Nothing to import: send parsed questions, text chunks, or both." }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    await supabase
      .from("exam_papers")
      .update({ parsing_status: "parsing", parse_error: null })
      .eq("id", paperId);

    // Replace only the not-yet-approved rows so a re-run never destroys reviewed work.
    if (replace) {
      await supabase.from("exam_questions").delete().eq("paper_id", paperId).neq("status", "approved");
    }

    const seen = new Set<string>();
    const rows: ReturnType<typeof toRow>[] = [];

    questions.forEach((q, i) => rows.push(toRow(paperId!, q, i + 1, q.source || "rules", seen)));

    let aiChunksUsed = 0;
    if (chunks.length) {
      const apiKey = Deno.env.get("LOVABLE_API_KEY");
      if (!apiKey) throw new Error("AI is not configured for this project");
      for (const chunk of chunks) {
        // Per-chunk so one bad chunk cannot lose the rest of the paper.
        try {
          const extracted = await aiExtract(chunk, answerKeyText, apiKey);
          extracted.forEach((q, i) => rows.push(toRow(paperId!, q, rows.length + i + 1, "ai", seen)));
          aiChunksUsed++;
        } catch (chunkErr) {
          console.error("chunk failed:", chunkErr instanceof Error ? chunkErr.message : chunkErr);
        }
      }
    }

    const usable = rows.filter((r) => r.question_text.length >= 12);
    if (!usable.length) throw new Error("No usable questions could be read from this paper");

    let inserted = 0;
    for (let i = 0; i < usable.length; i += 50) {
      const slice = usable.slice(i, i + 50);
      const { error } = await supabase.from("exam_questions").insert(slice);
      if (error) throw error;
      inserted += slice.length;
    }

    const { count } = await supabase
      .from("exam_questions")
      .select("id", { count: "exact", head: true })
      .eq("paper_id", paperId);

    const flagged = usable.filter((r) => r.validation_flags.length > 0).length;

    await supabase
      .from("exam_papers")
      .update({
        parsing_status: "parsed",
        parsed_at: new Date().toISOString(),
        questions_count: count ?? inserted,
        parse_error: null,
        parse_meta: {
          extracted: inserted,
          flagged,
          from_rules: questions.length,
          ai_chunks: aiChunksUsed,
          model: aiChunksUsed ? MODEL : "local-rules",
          at: new Date().toISOString(),
        },
      })
      .eq("id", paperId);

    return new Response(JSON.stringify({ extracted: inserted, flagged, aiChunksUsed }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("parse-exam-paper raw error:", JSON.stringify(err, Object.getOwnPropertyNames(err ?? {})));
    const message =
      err instanceof Error
        ? err.message
        : typeof err === "object" && err && "message" in err
          ? String((err as { message: unknown }).message)
          : "Extraction failed";
    if (paperId) {
      await supabase
        .from("exam_papers")
        .update({ parsing_status: "failed", parse_error: message })
        .eq("id", paperId);
    }
    console.error("parse-exam-paper", message);
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
