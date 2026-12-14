import { parseJsonBlock } from '../_shared/tg.ts';

// Format-specific structure — what makes each format "expert" for Google.
export const FORMAT_RULES: Record<string, { minWords: number; rules: string; needsDiagram: boolean; needsCode: boolean; needsTable: boolean }> = {
  'Pillar guide (2,000-3,000 words)': {
    minWords: 1800, needsDiagram: true, needsCode: false, needsTable: true,
    rules: 'A complete hub guide. One H2 per sub-topic with a 2-4 paragraph overview each. Include a taxonomy/overview Mermaid diagram near the top, a summary table of sub-topics, and a "Where to go next" learning path section.',
  },
  Explainer: {
    minWords: 1100, needsDiagram: true, needsCode: false, needsTable: true,
    rules: 'Definition first, then "How it works" with a Mermaid flowchart, a real-world example, a key-terms table, advantages/limitations, and common misconceptions.',
  },
  Comparison: {
    minWords: 1100, needsDiagram: true, needsCode: false, needsTable: true,
    rules: 'Open with a verdict. A detailed side-by-side comparison table (6+ criteria), a Mermaid decision flowchart ("which should you choose"), when-to-use sections for each option, and trade-offs.',
  },
  'Listicle / Use cases': {
    minWords: 1000, needsDiagram: false, needsCode: false, needsTable: true,
    rules: 'Numbered H2/H3 items, each with what it is, a concrete example and who uses it. Close with a summary table.',
  },
  Tutorial: {
    minWords: 1200, needsDiagram: true, needsCode: true, needsTable: false,
    rules: 'Prerequisites, then numbered steps. Every step has complete runnable code (never truncated, no "..." placeholders) with comments explaining WHY. Include a Mermaid diagram of the flow/architecture, expected output, troubleshooting and common errors.',
  },
  'Guide / Roadmap': {
    minWords: 1200, needsDiagram: true, needsCode: false, needsTable: true,
    rules: 'A staged roadmap rendered as a Mermaid flowchart, a stage-by-stage table (skills, tools, time), free resources types, and mistakes to avoid.',
  },
};

// Generic AI filler Google's helpful-content systems flag; any hit fails the gate.
export const FLUFF_PHRASES = [
  "in today's fast-paced", "in today's digital", "in today's world", "in this digital age", "ever-evolving",
  "ever-changing landscape", "in the realm of", "delve into", "let's dive in", "dive deep into",
  "unlock the power", "game-changer", "it is important to note that", "in conclusion,",
];

export function fluffHits(html: string): string[] {
  const t = html.replace(/<[^>]+>/g, ' ').replace(/\u2019/g, "'").toLowerCase();
  return FLUFF_PHRASES.filter((p) => t.includes(p));
}

/** Splits "<<<META>>> {json} <<<HTML>>> body" from the model. */
export function parseDraft(raw: string): { meta: Record<string, any>; html: string } | null {
  const mi = raw.indexOf('<<<META>>>');
  const hi = raw.indexOf('<<<HTML>>>');
  if (mi === -1 || hi === -1 || hi < mi) return null;
  const meta = parseJsonBlock(raw.slice(mi + 10, hi));
  const html = raw.slice(hi + 10).replace(/^\s*```html?/i, '').replace(/```\s*$/, '').trim();
  if (!meta || !html) return null;
  return { meta, html };
}

/** Quality gate — returns the list of problems (empty = passes). */
export function qualityIssues(html: string, format: string): { issues: string[]; words: number } {
  const rules = FORMAT_RULES[format] ?? FORMAT_RULES.Explainer;
  const text = html.replace(/<pre[\s\S]*?<\/pre>/g, ' ').replace(/<[^>]+>/g, ' ');
  const words = text.split(/\s+/).filter(Boolean).length;
  const issues: string[] = [];
  if (words < rules.minWords) issues.push(`Only ${words} words (target ${rules.minWords}+)`);
  if (rules.needsDiagram && !/class="mermaid"/.test(html)) issues.push('No diagram');
  if (rules.needsCode && !/<code class="language-/.test(html)) issues.push('No code example');
  if (rules.needsTable && !/<table/.test(html)) issues.push('No comparison/summary table');
  if ((html.match(/<h2/g) ?? []).length < 4) issues.push('Fewer than 4 sections');
  if (/<img/i.test(html)) issues.push('Contains an image tag');
  if (/\.\.\.\s*(rest|more) of (the )?code/i.test(html)) issues.push('Truncated code');
  const fluff = fluffHits(html);
  if (fluff.length) issues.push(`Filler phrases: ${fluff.join(', ')}`);
  const firstP = (html.match(/<p>([\s\S]*?)<\/p>/)?.[1] ?? '').replace(/<[^>]+>/g, '').trim();
  if (firstP.split(/(?<=[.!?])\s+/).slice(0, 2).join(' ').split(/\s+/).length > 70) issues.push('Opening does not answer in 2 short sentences');
  if (!/<a [^>]*href="https:\/\//.test(html)) issues.push('No official source link (docs, pricing page, GitHub repo)');
  return { issues, words };
}

