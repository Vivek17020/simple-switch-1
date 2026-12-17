/**
 * AI article drafting grounded strictly in approved + verified knowledge.
 * Output is always a draft: needs_review / unverified, never public, never indexable.
 */

import { callGateway, parseJsonPayload } from "./knowledge-extraction.ts";
import { cleanSourceText } from "./knowledge-normalization.ts";
import { renderSourceBlock, type ApprovedContext } from "./knowledge-context.ts";
import { sanitizeSourceText } from "./prompt-safety.ts";
import type { CandidateArticle } from "./generation-validation.ts";

export const ARTICLE_MODEL = "openai/gpt-5.6-sol";
export const MAX_ARTICLES_PER_REQUEST = 10;

const SYSTEM_PROMPT = `You are a source-grounded educational article writer.

Absolute rules:
- Use ONLY the supplied approved source material. Never add outside facts, statistics, citations, references or exam claims.
- Preserve the factual meaning, formulas and notation of the source exactly (LaTeX for formulas).
- Do not invent examples, common mistakes, practice questions or data. Omit a section entirely when the source does not support it.
- You MAY reorganise the approved material: introduce the topic, group related approved concepts, add headings and simple transitions, and explain formulas that are already present.
- You must NOT silently add new factual knowledge.
- Cite the chunk ids you used.

Preferred structure, but include a section ONLY when the source supports it:
# Title
## Overview
## Key Concepts
## Important Formulas
## Examples
## Common Mistakes
## Practice Questions
## Quick Revision

Return STRICT JSON only:
{
  "title": "...",
  "excerpt": "...",
  "content_markdown": "# ...",
  "seo_title": "...",
  "seo_description": "...",
  "source_chunk_ids": ["<chunk id from the source block>"],
  "confidence": 0.0
}

"confidence" is your own 0-1 estimate of how fully the article is supported by the supplied source.`;

const LENGTH_HINT: Record<string, string> = {
  short: "Aim for roughly 600-900 words.",
  medium: "Aim for roughly 1000-1600 words.",
  long: "Aim for roughly 1800-2500 words.",
};

export interface ArticleGenerationResult {
  article: CandidateArticle | null;
  usage: { prompt_tokens: number | null; completion_tokens: number | null };
  error?: string;
}

export function buildArticlePrompt(ctx: ApprovedContext, length: string) {
  const questions = ctx.sourceQuestions.length
    ? `\n\nAPPROVED SOURCE QUESTIONS (you may reference these only as-is):\n${
      ctx.sourceQuestions.map((q) => `- ${sanitizeSourceText(q.question_text).slice(0, 240)}`).join("\n")
    }`
    : "";

  return `${renderSourceBlock(ctx)}${questions}

TASK
Write one educational article using ONLY the source above. ${LENGTH_HINT[length] ?? LENGTH_HINT.medium}
Never pad the article with unsupported content — a shorter, fully grounded article is correct.`;
}

export async function generateArticle(
  apiKey: string,
  ctx: ApprovedContext,
  length: string,
): Promise<ArticleGenerationResult> {
  const result = await callGateway(
    apiKey,
    ARTICLE_MODEL,
    [
      { role: "system", content: SYSTEM_PROMPT },
      { role: "user", content: buildArticlePrompt(ctx, length) },
    ],
    true,
  );

  if (!result.ok) {
    return { article: null, usage: { prompt_tokens: null, completion_tokens: null }, error: result.error };
  }

  const payload = parseJsonPayload(result.content) as Record<string, unknown> | null;
  if (!payload || typeof payload !== "object") {
    return { article: null, usage: result.usage, error: "Model returned malformed JSON" };
  }

  const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);

  return {
    article: {
      title: str(payload.title) ?? "",
      excerpt: str(payload.excerpt) ? cleanSourceText(payload.excerpt as string) : null,
      content_markdown: typeof payload.content_markdown === "string" ? payload.content_markdown : "",
      seo_title: str(payload.seo_title),
      seo_description: str(payload.seo_description),
      source_chunk_ids: Array.isArray(payload.source_chunk_ids)
        ? (payload.source_chunk_ids as unknown[]).filter((id): id is string => typeof id === "string")
        : [],
      confidence: typeof payload.confidence === "number" ? payload.confidence : null,
    },
    usage: result.usage,
  };
}
