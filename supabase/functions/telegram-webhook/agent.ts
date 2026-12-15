/**
 * Supervised Autopilot for UPSC Briefs.
 *
 * Takes a captured Telegram post, decides what it is (MCQ, article, study note,
 * flashcard or junk), builds the full draft, saves it UNPUBLISHED, and replies in
 * Telegram with Publish / Discard inline buttons.
 *
 * Runs in the background from telegram-webhook.
 */
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { resolveEditorialByline } from '../_shared/editorial_authors.ts';
import {
  type Attachment,
  downloadTelegramFile,
  env,
  escapeHtml,
  generateText,
  parseJsonBlock,
  slugify,
  tgCall,
  toBase64,
} from '../_shared/tg.ts';
import { findAmazonUrl, runProductAgent } from './product_agent.ts';

/** Every destination hub under /upscbriefs, with the rule the agent must follow. */
const CATEGORY_RULES: Record<string, string> = {
  'polity': 'Constitution, Parliament, judiciary, elections, federalism, governance, rights (GS-2)',
  'upsc-international-relations': 'bilateral/multilateral ties, treaties, groupings, diaspora, global bodies (GS-2)',
  'upsc-economy': 'economy, budget, banking, taxation, trade, industry, infrastructure, ports, energy, agriculture markets (GS-3)',
  'science-tech': 'space, defence tech, biotech, IT, AI, semiconductors, health technology (GS-3)',
  'upsc-environment': 'climate, biodiversity, pollution, conservation, species, protected areas, disaster management (GS-3)',
  'geography': 'physical and human geography, resources, mapping, locations (GS-1)',
  'history': 'ancient, medieval, modern India, freedom struggle, world history (GS-1)',
  'art-culture': 'art forms, architecture, heritage, GI tags, festivals, classical traditions (GS-1)',
  'society': 'social issues, population, poverty, women, education, health, urbanisation (GS-1/GS-2)',
  'upsc-gs4': 'ethics, integrity, aptitude, case studies, probity in governance (GS-4)',
  'upsc-editorial-notes': 'opinion/editorial analysis that does not fit a single subject hub',
  'upsc-pib-summary': 'PIB / ministry press release summaries',
  'upsc-yojana-summary': 'summaries of Yojana magazine issues and articles',
  'upsc-kurukshetra-summary': 'summaries of Kurukshetra magazine (rural development) issues',
  'upsc-monthly-ca': 'monthly current-affairs compilations covering many topics at once',
  'upsc-gs1': 'GS Paper 1 cross-subject material (syllabus, strategy, topic overviews spanning history/geography/society)',
  'upsc-gs2': 'GS Paper 2 cross-subject material (governance, social justice, IR overviews and strategy)',
  'upsc-gs3': 'GS Paper 3 cross-subject material (internal security, disaster management, economy+tech overviews)',
  'upsc-essay-strategy': 'essay writing strategy, essay topics, sample essays, quotes for essays',
  'upsc-model-answers': 'Mains-style questions with structured model answers',
  'upsc-mains-pyq': 'previous-year Mains questions with analysis',
  'upsc-prelims-pyq': 'previous-year Prelims questions with explanations',
  'upsc-prelims-gs-notes': 'compact static Prelims fact notes across subjects',
  'upsc-prelims-mock-tests': 'full-length or sectional Prelims mock test sets',
  'upsc-topic-wise-mcqs': 'MCQ sets focused on one static topic (not news-based)',
  'upsc-daily-quiz': 'a short daily quiz of mixed current-affairs MCQs',
  'upsc-weekly-quiz': 'weekly revision quiz covering the week\'s news',
  'upsc-topic-test': 'topic tests for a single syllabus unit',
  'upsc-csat': 'CSAT: aptitude, reasoning, comprehension, basic numeracy',
  'upsc-ncert-notes': 'notes made from NCERT textbooks',
  'upsc-revision-notes': 'short revision notes and one-page summaries',
  'upsc-flashcards': 'flashcard-style memory aids and one-liners',
  'upsc-maps-infographics': 'maps, location-based facts, infographics',
  'upsc-booklist': 'booklists and source recommendations',
  'upsc-calendar': 'exam calendar, notification dates, timelines',
  'upsc-pdf-downloads': 'downloadable PDF compilations',
  'upsc-pyp': 'full previous-year question papers',
  'upsc-syllabus': 'official syllabus explanations',
  'upsc-psir': 'Political Science & International Relations optional',
  'upsc-sociology-optional': 'Sociology optional (thinkers, theory, Indian society)',
  'upsc-geography-optional': 'Geography optional',
  'upsc-history-optional': 'History optional',
  'upsc-anthropology': 'Anthropology optional',
  'upsc-public-admin': 'Public Administration optional',
  'upsc-philosophy': 'Philosophy optional',
  'upsc-literature-optional': 'Literature optionals',
  'upsc-economics-optional': 'Economics optional',
  'upsc-society': 'UPSC society topics (alias of society; prefer "society")',
  'upsc-daily-ca': 'LAST RESORT ONLY: generic daily news that genuinely cannot be mapped to any subject hub above',
};

const CATEGORY_SLUGS = Object.keys(CATEGORY_RULES);

/** Fallback routing when the model returns an unusable slug. */
const SUBJECT_TO_SLUG: Record<string, string> = {
  'Polity': 'polity',
  'Economy': 'upsc-economy',
  'Science & Technology': 'science-tech',
  'Environment': 'upsc-environment',
  'Geography': 'geography',
  'History': 'history',
  'Art & Culture': 'art-culture',
  'Ethics': 'upsc-gs4',
  'International Relations': 'upsc-international-relations',
  'Society': 'society',
  'Current Affairs': 'upsc-daily-ca',
};

const SUBJECTS = [
  'History', 'Geography', 'Polity', 'Economy', 'Environment',
  'Science & Technology', 'Current Affairs', 'Ethics', 'Art & Culture',
  'International Relations', 'Society',
];


const SYSTEM_PROMPT = `You are the senior editorial AI for UPSC Briefs, an Indian Civil Services preparation site. You act like a human UPSC content editor: you choose the format that helps an aspirant most, not one format for everything.

You receive one raw post from the editor's Telegram channel — text, and often an attached image (PNG/JPG screenshot, infographic, newspaper clipping) or a PDF. Read every attachment fully. Decide what the post is and produce publication-ready content.

ATTACHMENT EXTRACTION RULES
- Read all text visible in images and all pages of a PDF, including tables, captions, charts and handwritten notes.
- If the attachment contains objective questions (numbered questions, options a/b/c/d or 1/2/3/4, answer keys), extract EVERY question verbatim with its options, the correct option and any explanation given. That post is kind "mcq".
- If an answer key is present anywhere in the file, map each question to its correct option. If no key exists, mark the option you are confident is correct and say so in the explanation.
- If the attachment is study material, a mind map, a compilation or an infographic with no questions, kind is "note" and the description must summarise what it actually contains.
- If the attachment is a news clipping or editorial, kind is "article" and the article must be built from what the clipping says.
- Never describe the file generically ("an image was attached"). Always work from its real content.

AUTONOMOUS FORMAT DECISION ENGINE (you own this decision)
You decide the format yourself, from the content, every single time. Formatting style (emoji bullets, headings like "MUST REMEMBER", 📍 markers) tells you NOTHING about the right format — judge only the substance.
Apply this test in order:
1. "mcq" — the post is FACT-DENSE: numbers, costs, capacities, lengths, dates, locations, rankings, members of a grouping, specifications, report/index names, species, sites, exercises, schemes with hard data, OR it already contains objective questions. This is the DEFAULT for factual news. Produce 3-5 UPSC-standard statement-based questions ("Consider the following statements ... Which of the statements given above is/are correct?") with a rationale for each.
2. "flashcard" — the post is SHORT (roughly under 150 words) and is a single definition, Constitutional Article, body/committee, landmark judgment, key quote, term or one-liner worth memorising. Produce 2-3 active-recall cards.
3. "article" — reserve this for genuinely ANALYTICAL, MULTI-DIMENSIONAL material: a policy debate with more than one side, a constitutional or federal question, a Supreme Court verdict and its implications, a diplomatic or security issue with causes and consequences, an editorial. If the post is mostly a list of facts with no argument, it is NOT an article — choose "mcq".
4. "note" — the post is mainly an uploaded file: infographic, flowchart, mind map, PIB/PDF compilation, static study material.
5. "skip" — promotional text, greetings, links with no substance, spam, or anything unusable for UPSC preparation.
State the real reason for your choice in "reason" (e.g. "fact-dense project data — best retained as Prelims MCQs"). Never write that an override decided it.

TAXONOMY AND ROUTING ENGINE (you own this too)
Assign the exact GS paper (GS1/GS2/GS3/GS4, or Prelims for pure factual sets) and route the post to the single best hub in "category_slug". The hubs and their scope:
${Object.entries(CATEGORY_RULES).map(([s, d]) => `- "${s}" — ${d}`).join('\n')}
"upsc-daily-ca" is a last resort. If the topic touches economy, infrastructure, ports, energy or trade, it is "upsc-economy". If it touches foreign policy or a treaty, it is "upsc-international-relations". Always prefer the specific hub. Format-specific hubs win when the post matches them: a magazine summary goes to the Yojana/Kurukshetra hub, previous-year questions to the PYQ hubs, an optional-subject topic to that optional, an essay topic to "upsc-essay-strategy", a Mains question with answer to "upsc-model-answers", CSAT material to "upsc-csat", NCERT-based notes to "upsc-ncert-notes". Never put a post in a hub whose scope it does not genuinely fit just to fill it.

EDITOR HINT
If the input contains "EDITOR HINT:", the editor has suggested a format. Follow it unless the content clearly cannot support it (e.g. a hint of "mcq" on a post with no factual substance), in which case choose the right format and explain why in "reason".


AUTHORITY AND SAFETY RULES (critical — the site's Google standing depends on them)
- Use ONLY facts present in the post or its attachments. NEVER invent statistics, dates, article numbers, scheme names or committee names.
- Name the originating body (ministry, court, committee, report) whenever the post states it; if it does not, say the source is the post itself rather than guessing.
- If there is not enough substance for a real page, return kind "skip" with a reason.
- No promotional language, no coaching advertisements, no external referral links.
- Write clean semantic HTML for articles: <h2>, <h3>, <p>, <ul><li>. No markdown, no <html>/<body> wrapper.

GOOGLE QUALITY STANDARDS FOR ARTICLES (E-E-A-T / Helpful Content)
- LENGTH IS DRIVEN BY THE SOURCE, NEVER PADDED. If the post is a rich editorial or multi-part analysis, write 700-1100 words. If the post is a short, focused news item or a 4-6 bullet summary, write a dense 400-600 word brief. Never stretch thin material with filler, restatement or generic paragraphs — padded text is penalised by Google.
- Open with real substance, never a throat-clearing sentence about the topic's importance.
- Required section order, each as an <h2> (omit "Background" only when the post gives no prior context at all):
  1. "Why in News" — the concrete trigger, dated if the post gives a date.
  2. "Background" — the prior context a first-time reader needs.
  3. "Key Provisions and Analysis" — the substance, with <h3> sub-heads where it helps.
  4. "Significance and Challenges" — balanced, both sides.
  5. "Prelims Pointers" — a <ul> of 5-8 crisp factual one-liners.
  6. "Mains Practice Question" — one 150/250-word question plus a short answer framework.
- Every claim must be traceable to the post. No filler, no repetition, no keyword stuffing.
- meta_title must read naturally and carry the main exam keyword; meta_description must summarise the page, not tease it.
- Tag the relevant GS paper and the exact syllabus micro-topic in "syllabus_topic" (e.g. "GS-2: Separation of Powers").
- ALWAYS supply "practice_questions": exactly 2 statement-based Prelims questions drawn from the article's own facts, each with 4 options, the correct index and a one-line answer note. They are embedded inside the article so the reader can self-test.

OUTPUT — strict JSON only, no commentary:
{
  "kind": "mcq" | "article" | "note" | "flashcard" | "skip",
  "reason": "one short sentence explaining the decision",
  "subject": one of ${JSON.stringify(SUBJECTS)},
  "gs_paper": "GS1" | "GS2" | "GS3" | "GS4" | "Prelims",
  "syllabus_topic": "exact UPSC syllabus micro-topic this maps to",
  "category_slug": one of ${JSON.stringify(CATEGORY_SLUGS)},
  "topic": "short topic name",
  "title": "headline / deck title",
  "article": {
    "excerpt": "1-2 sentences",
    "content": "<h2>Why in News</h2><p>...</p><h2>Background</h2>...<h2>Key Provisions and Analysis</h2>...<h2>Significance and Challenges</h2>...<h2>Prelims Pointers</h2><ul><li>...</li></ul><h2>Mains Practice Question</h2><p>...</p>",
    "meta_title": "under 60 chars",
    "meta_description": "under 160 chars",
    "tags": ["..."],
    "seo_keywords": ["..."],
    "practice_questions": [
      { "question": "Consider the following statements ...", "options": ["...","...","...","..."], "correct_answer": 0, "note": "one-line reason" }
    ]
  },
  "quiz": {
    "difficulty": "easy" | "medium" | "hard",
    "questions": [
      { "question": "...", "options": ["A text","B text","C text","D text"], "correct_answer": 0, "explanation": "...", "topic": "..." }
    ]
  },
  "note": { "description": "2-3 sentence summary of what the material covers" },
  "flashcards": [
    { "front": "question / prompt", "back": "answer with the key fact or mnemonic", "difficulty": "easy" | "medium" | "hard" }
  ]
}

Include ONLY the sub-object matching the chosen kind (for "flashcard" return the "flashcards" array with 2-3 cards). "kind", "reason", "subject", "gs_paper", "syllabus_topic", "topic" and "title" are ALWAYS required, for every kind including "mcq", "note" and "flashcard" — a quiz title must name the set and its topic (e.g. "Indian Polity Prelims Practice Set: Constitutional Provisions"). Articles must be fully grounded in the post.`;

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

const KIND_LABEL: Record<string, string> = {
  mcq: '🎯 Prelims MCQ Set',
  article: '📰 Editorial Brief',
  note: '📁 Study Note',
  flashcard: '⚡ Rapid Flashcards',
};

/** Editor hashtag overrides — force a format regardless of what the AI would choose. */
const HASHTAG_KINDS: Record<string, string> = {
  quiz: 'mcq',
  mcq: 'mcq',
  flashcard: 'flashcard',
  flashcards: 'flashcard',
  brief: 'article',
  article: 'article',
  note: 'note',
  notes: 'note',
};

function readOverride(text: string): { kind: string | null; cleaned: string } {
  let kind: string | null = null;
  const cleaned = text.replace(/#([a-zA-Z]+)/g, (match, tag: string) => {
    const hit = HASHTAG_KINDS[String(tag).toLowerCase()];
    if (hit && !kind) {
      kind = hit;
      return '';
    }
    return match;
  }).replace(/[ \t]{2,}/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
  return { kind, cleaned };
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D', 'E'];

/** Two self-test Prelims questions embedded inside an editorial brief. */
function buildPracticeBox(raw: unknown): string {
  const list = Array.isArray(raw) ? raw : [];
  const usable = list
    .filter((q: any) => q?.question && Array.isArray(q.options) && q.options.length >= 2)
    .slice(0, 2);
  if (!usable.length) return '';

  const blocks = usable.map((q: any, i: number) => {
    const opts = q.options.map(String).slice(0, 5);
    const idx = Number.isInteger(q.correct_answer) && q.correct_answer < opts.length ? q.correct_answer : 0;
    const items = opts
      .map((o: string, oi: number) => `<li>${escapeHtml(`${OPTION_LETTERS[oi]}. ${o}`)}</li>`)
      .join('');
    const answer = `${OPTION_LETTERS[idx]}. ${opts[idx]}`;
    const note = q.note ? ` — ${escapeHtml(String(q.note))}` : '';
    return [
      `<p><strong>Q${i + 1}. ${escapeHtml(String(q.question))}</strong></p>`,
      `<ul>${items}</ul>`,
      `<details><summary>Show answer</summary><p><strong>Answer:</strong> ${escapeHtml(answer)}${note}</p></details>`,
    ].join('');
  }).join('');

  return [
    `<div class="upsc-prelims-practice">`,
    `<h2>Check Your Prelims Readiness</h2>`,
    blocks,
    `<p>Practise the full question bank in the <a href="/upscbriefs/practice">UPSC Practice Section</a>.</p>`,
    `</div>`,
  ].join('');
}

/** Contextual internal links so no brief is left orphaned. */
function buildRelatedLinks(categorySlug: string, subject: string): string {
  const links = new Map<string, string>();
  links.set(`/upscbriefs/${categorySlug}`, `More ${subject} briefs`);
  links.set('/upscbriefs/upsc-daily-ca', 'Daily Current Affairs for UPSC');
  links.set('/upscbriefs/practice', 'UPSC Practice & Mock Questions');
  links.set('/upscbriefs/flashcards', 'Rapid Revision Flashcards');
  links.set('/upscbriefs/resources', 'Downloadable Study Material');

  const items = [...links.entries()]
    .map(([href, label]) => `<li><a href="${href}">${escapeHtml(label)}</a></li>`)
    .join('');
  return `<h2>Related UPSC Preparation</h2><ul>${items}</ul>`;
}

/**
 * In-body internal links: pick up to 3 published UPSC briefs (same hub first, then
 * tag overlap) and place an "Also read" line after the 2nd and 4th section. Only
 * real published slugs are used, so no link can ever 404.
 */
async function insertInBodyLinks(supabase: any, html: string, categoryId: string | null, tags: string[]): Promise<string> {
  try {
    const { data: root } = await supabase.from('categories').select('id').eq('slug', 'upscbriefs').maybeSingle();
    if (!root?.id) return html;
    const { data: subs } = await supabase.from('categories').select('id, slug').eq('parent_id', root.id);
    const slugById = new Map<string, string>((subs ?? []).map((c: any) => [c.id, c.slug]));
    if (!slugById.size) return html;
    const { data: pool } = await supabase.from('articles')
      .select('title, slug, category_id, tags')
      .eq('published', true).in('category_id', [...slugById.keys()])
      .order('published_at', { ascending: false }).limit(200);
    const want = new Set(tags.map((t) => t.toLowerCase()));
    const scored = (pool ?? []).map((a: any) => {
      const overlap = (a.tags ?? []).filter((t: string) => want.has(String(t).toLowerCase())).length;
      return { a, score: overlap * 2 + (a.category_id === categoryId ? 3 : 0) };
    }).filter((x: any) => x.score > 0).sort((x: any, y: any) => y.score - x.score).slice(0, 3);
    if (!scored.length) return html;
    const link = (a: any) =>
      `<a href="/upscbriefs/${slugById.get(a.category_id)}/${a.slug}">${escapeHtml(String(a.title))}</a>`;
    const lines = [
      `<p><strong>Also read:</strong> ${link(scored[0].a)}</p>`,
      scored.length > 1 ? `<p><strong>Related:</strong> ${scored.slice(1).map((s: any) => link(s.a)).join(' · ')}</p>` : '',
    ].filter(Boolean);
    // Insert before the 3rd and 5th <h2> (i.e. after sections 2 and 4).
    let h2 = 0;
    let li = 0;
    return html.replace(/<h2\b/gi, (m) => {
      h2++;
      if ((h2 === 3 || h2 === 5) && li < lines.length) return lines[li++] + m;
      return m;
    }) + (li < lines.length ? lines.slice(li).join('') : '');
  } catch (e) {
    console.warn('in-body links skipped', e);
    return html;
  }
}

export async function runAgent(postId: string): Promise<unknown> {
  let supabase;

  try {
    if (!postId) return json({ error: 'post_id is required' }, 400);

    supabase = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'));

    const { data: post, error: postErr } = await supabase
      .from('telegram_channel_posts')
      .select('*')
      .eq('id', postId)
      .maybeSingle();
    if (postErr) throw postErr;
    if (!post) return json({ error: 'Post not found' }, 404);
    if (post.ai_status === 'drafted' || post.ai_status === 'published') {
      return json({ ok: true, skipped: 'already processed' });
    }

    await supabase
      .from('telegram_channel_posts')
      .update({ ai_status: 'processing', ai_error: null })
      .eq('id', postId);

    // ---- 1. Media: pull any attached photo / document into storage AND keep the
    //      bytes so the model can read the file itself (OCR / PDF extraction).
    let mediaUrl: string | null = post.media_url ?? null;
    let mediaFileSize = 0;
    const attachments: Attachment[] = [];
    // Gemini reads images and PDFs inline; keep well inside the request limit.
    const MAX_INLINE_BYTES = 8 * 1024 * 1024;

    if (post.media_file_id && (post.media_type === 'photo' || post.media_type === 'document')) {
      const file = await downloadTelegramFile(post.media_file_id);
      if (file) {
        const isPhoto = post.media_type === 'photo';
        const bucket = isPhoto ? 'article-images' : 'exam-papers';
        const ext = (file.path.split('.').pop() || (isPhoto ? 'jpg' : 'pdf')).toLowerCase();
        const key = `telegram/${postId}.${ext}`;
        const contentType = isPhoto
          ? (ext === 'png' ? 'image/png' : 'image/jpeg')
          : (ext === 'pdf' ? 'application/pdf'
            : ext === 'png' ? 'image/png'
            : (ext === 'jpg' || ext === 'jpeg') ? 'image/jpeg'
            : 'application/octet-stream');
        mediaFileSize = file.bytes.byteLength;

        if (!mediaUrl) {
          const { error: upErr } = await supabase.storage
            .from(bucket)
            .upload(key, file.bytes, { contentType, upsert: true });
          if (upErr) console.error('media upload failed:', upErr.message);
          else mediaUrl = supabase.storage.from(bucket).getPublicUrl(key).data.publicUrl;
        }

        const readable = contentType.startsWith('image/') || contentType === 'application/pdf';
        if (readable && file.bytes.byteLength <= MAX_INLINE_BYTES) {
          attachments.push({ mime: contentType, b64: toBase64(file.bytes) });
        } else if (readable) {
          console.warn(`attachment too large to read inline: ${file.bytes.byteLength} bytes`);
        }
      }
    }

    // ---- 2. Classify + generate ----
    const rawText = (post.text ?? '').trim();
    if (findAmazonUrl(rawText)) {
      return json(await runProductAgent(supabase, post, rawText, mediaUrl, attachments));
    }
    const { kind: forcedKind, cleaned } = readOverride(rawText);
    const text = cleaned;
    if (!text && !mediaUrl) {
      await supabase
        .from('telegram_channel_posts')
        .update({ ai_status: 'skipped', ai_error: 'The post had no text and no usable file.' })
        .eq('id', postId);
      return json({ ok: true, kind: 'skip' });
    }

    const input = [
      `TELEGRAM POST`,
      post.chat_title ? `Channel: ${post.chat_title}` : '',
      post.media_type ? `Attachment: ${post.media_type}${attachments.length ? ' (attached below — read it in full)' : mediaUrl ? ' (stored)' : ''}` : 'Attachment: none',
      forcedKind ? `EDITOR HINT: the editor suggests kind "${forcedKind}".` : '',
      '',
      text || '(no text — the attached file is the whole post; extract everything from it)',
    ].filter(Boolean).join('\n').slice(0, 30000);

    let ai: Record<string, any> | null = null;
    for (let attempt = 0; attempt < 2 && !ai?.kind; attempt++) {
      const raw = await generateText(
        SYSTEM_PROMPT,
        attempt === 0
          ? `${input}\n\nReturn strict JSON only.`
          : `${input}\n\nReturn strict, valid JSON only. Escape every double quote inside string values as \\". Keep article HTML concise (under 6,000 characters) so the JSON is complete.`,
        attachments,
      );
      ai = parseJsonBlock(raw);
      if (!ai?.kind) console.warn(`Unparseable AI output (attempt ${attempt + 1}, ${raw.length} chars)`);
    }
    if (!ai?.kind) throw new Error('The AI returned an unusable decision.');

    // The agent owns the format decision; a hashtag is only a hint it already saw.
    let kind = String(ai.kind);
    // A file-only post that yielded neither questions nor an article is study material.
    if (kind !== 'skip' && kind !== 'mcq' && kind !== 'article' && mediaUrl && !text) kind = 'note';


    if (kind === 'skip') {
      await supabase
        .from('telegram_channel_posts')
        .update({
          ai_status: 'skipped',
          ai_kind: 'skip',
          ai_summary: ai.reason ? String(ai.reason) : 'Not usable for UPSC preparation.',
          processed_at: new Date().toISOString(),
        })
        .eq('id', postId);
      return json({ ok: true, kind: 'skip' });
    }

    const title = String(ai.title ?? '').trim() || 'Untitled UPSC Brief';
    const subject = SUBJECTS.includes(String(ai.subject)) ? String(ai.subject) : 'Current Affairs';
    const topic = ai.topic ? String(ai.topic) : null;

    // ---- Taxonomy: the agent's hub choice, with a subject-based fallback (never a silent daily-CA dump).
    let categorySlug = CATEGORY_SLUGS.includes(String(ai.category_slug))
      ? String(ai.category_slug)
      : (SUBJECT_TO_SLUG[subject] ?? 'upsc-daily-ca');
    const { data: catRow } = await supabase
      .from('categories').select('id, name').eq('slug', categorySlug).maybeSingle();
    let categoryId: string | null = catRow?.id ?? null;
    let categoryName = catRow?.name ?? categorySlug;
    if (!categoryId) {
      console.warn(`category slug "${categorySlug}" not found — falling back to upsc-daily-ca`);
      const { data: fb } = await supabase
        .from('categories').select('id, name').eq('slug', 'upsc-daily-ca').maybeSingle();
      categorySlug = 'upsc-daily-ca';
      categoryId = fb?.id ?? null;
      categoryName = fb?.name ?? 'UPSC Daily Current Affairs';
    }


    let draftTable = '';
    let draftId = '';
    let previewLine = '';
    let draftIds: string[] | null = null;

    // ---- 3. Create the unpublished draft ----
    if (kind === 'mcq') {
      const questions = Array.isArray(ai.quiz?.questions) ? ai.quiz.questions : [];
      const clean = questions
        .filter((q: any) => q?.question && Array.isArray(q.options) && q.options.length >= 2)
        .slice(0, 25)
        .map((q: any, i: number) => ({
          id: `q${i + 1}`,
          question: String(q.question),
          options: q.options.map(String).slice(0, 4),
          correct_answer: Number.isInteger(q.correct_answer) ? q.correct_answer : 0,
          explanation: q.explanation ? String(q.explanation) : '',
          topic: q.topic ? String(q.topic) : (topic ?? subject),
        }));
      if (!clean.length) throw new Error('No usable questions could be extracted.');

      const { data, error } = await supabase
        .from('upsc_quizzes')
        .insert({
          title,
          description: ai.reason ? String(ai.reason) : null,
          category: 'prelims',
          subject,
          difficulty: ['easy', 'medium', 'hard'].includes(ai.quiz?.difficulty) ? ai.quiz.difficulty : 'medium',
          duration_minutes: Math.max(5, clean.length * 2),
          total_marks: clean.length * 2,
          negative_marking: 0.33,
          questions: clean,
          is_published: false,
        })
        .select('id')
        .single();
      if (error) throw error;
      draftTable = 'upsc_quizzes';
      draftId = data.id;
      previewLine = `${clean.length} question(s) — ${clean[0].question.slice(0, 120)}`;
    } else if (kind === 'article') {
      let content = String(ai.article?.content ?? '');
      if (content.replace(/<[^>]+>/g, '').trim().length < 400) {
        throw new Error('The post was too thin to make a publishable article.');
      }
      content = await insertInBodyLinks(
        supabase, content, categoryId,
        Array.isArray(ai.article?.tags) ? ai.article.tags.map(String) : [],
      );
      const slugBase = slugify(title) || `upsc-brief-${Date.now()}`;
      const { data: clash } = await supabase.from('articles').select('id').eq('slug', slugBase).maybeSingle();
      const slug = clash ? `${slugBase}-${Date.now().toString().slice(-5)}` : slugBase;

      // Content-multiplying loop: embed 2 self-test Prelims questions, then
      // internal links back to the relevant hubs so the brief is never orphaned.
      const fullContent = [
        content,
        buildPracticeBox(ai.article?.practice_questions),
        buildRelatedLinks(categorySlug, subject),
      ].filter(Boolean).join('');


      const words = fullContent.replace(/<[^>]+>/g, ' ').split(/\s+/).filter(Boolean).length;
      const { data, error } = await supabase
        .from('articles')
        .insert({
          title,
          slug,
          content: fullContent,
          excerpt: ai.article?.excerpt ? String(ai.article.excerpt) : null,
          ...(await resolveEditorialByline(supabase, 'upscbriefs', 'TheBulletinBriefs UPSC Desk')),
          category_id: categoryId,
          image_url: post.media_type === 'photo' ? mediaUrl : null,
          meta_title: ai.article?.meta_title ? String(ai.article.meta_title) : null,
          meta_description: ai.article?.meta_description ? String(ai.article.meta_description) : null,
          tags: Array.isArray(ai.article?.tags) ? ai.article.tags.map(String).slice(0, 10) : [],
          seo_keywords: Array.isArray(ai.article?.seo_keywords)
            ? ai.article.seo_keywords.map(String).slice(0, 15) : [],
          reading_time: Math.max(1, Math.round(words / 220)),
          published: false,
          status: 'draft',
        })
        .select('id, slug')
        .single();
      if (error) throw error;
      draftTable = 'articles';
      draftId = data.id;
      previewLine = ai.article?.excerpt ? String(ai.article.excerpt).slice(0, 200) : `${words} words`;
    } else if (kind === 'note') {
      if (!mediaUrl) throw new Error('Study material needs an attached file or image.');
      const { data, error } = await supabase
        .from('upsc_notes')
        .insert({
          title,
          description: ai.note?.description ? String(ai.note.description) : (text || null),
          subject,
          topic,
          file_url: mediaUrl,
          file_size: mediaFileSize,
          is_published: false,
        })
        .select('id')
        .single();
      if (error) throw error;
      draftTable = 'upsc_notes';
      draftId = data.id;
      previewLine = ai.note?.description ? String(ai.note.description).slice(0, 200) : 'Study material file';
    } else {
      // 2-3 active-recall cards from one post.
      const rawCards = Array.isArray(ai.flashcards)
        ? ai.flashcards
        : (ai.flashcard ? [ai.flashcard] : []);
      const cards = rawCards
        .map((c: any) => ({
          front: String(c?.front ?? '').slice(0, 500).trim(),
          back: String(c?.back ?? '').slice(0, 1000).trim(),
          difficulty: ['easy', 'medium', 'hard'].includes(c?.difficulty) ? c.difficulty : 'medium',
        }))
        .filter((c: any) => c.front && c.back)
        .slice(0, 5);
      if (!cards.length) throw new Error('No usable flashcards could be built from this post.');

      const { data, error } = await supabase
        .from('upsc_flashcards')
        .insert(cards.map((c: any, i: number) => ({
          title: cards.length > 1 ? `${title} (${i + 1}/${cards.length})` : title,
          front_content: c.front,
          back_content: c.back,
          subject,
          topic,
          difficulty: c.difficulty,
          is_published: false,
          generated_by: 'ai',
          source_type: 'custom',
        })))
        .select('id');
      if (error) throw error;
      draftTable = 'upsc_flashcards';
      draftId = data[0].id;
      draftIds = data.map((r: any) => r.id);
      previewLine = `${cards.length} card(s) — ${cards[0].front.slice(0, 110)} → ${cards[0].back.slice(0, 70)}`;
      kind = 'flashcard';
    }

    // ---- 4. Send the approval card back to Telegram ----
    const gsPaper = ai.gs_paper ? String(ai.gs_paper) : '';
    const syllabus = ai.syllabus_topic ? String(ai.syllabus_topic) : '';
    const rationale = ai.reason ? String(ai.reason) : '';
    const cardText = [
      `📋 <b>UPSC Briefs draft prepared</b>`,
      ``,
      `📌 Format: <b>${escapeHtml(KIND_LABEL[kind] ?? kind)}</b> (agent's choice)`,
      rationale ? `🤖 Why: ${escapeHtml(rationale)}` : '',
      `🗂️ Section: <b>${escapeHtml(categoryName)}</b>`,
      `📚 ${escapeHtml(subject)}${gsPaper ? ` | ${escapeHtml(gsPaper)}` : ''}`,
      syllabus ? `🧭 Syllabus: ${escapeHtml(syllabus)}` : '',
      `🎯 Topic: ${escapeHtml(topic ?? title)}`,
      ``,
      `📝 <b>${escapeHtml(title)}</b>`,
      previewLine ? `<i>${escapeHtml(previewLine)}</i>` : '',
      ``,
      `Status: 🟡 Saved as draft — not public yet.`,
    ].filter(Boolean).join('\n');

    const cardPayload: Record<string, unknown> = {
      chat_id: post.chat_id,
      text: cardText,
      parse_mode: 'HTML',
      reply_to_message_id: post.message_id,
      reply_markup: {
        inline_keyboard: [[
          { text: '✅ Publish to Live', callback_data: `pub:${postId}` },
          { text: '🗑️ Discard', callback_data: `del:${postId}` },
        ]],
      },
    };

    let sent = await tgCall('sendMessage', cardPayload);
    if (!sent) {
      // Most common causes: a stale reply target, or HTML the parser rejects.
      console.error('approval card failed — retrying without reply target and HTML');
      delete cardPayload.reply_to_message_id;
      sent = await tgCall('sendMessage', cardPayload);
    }
    if (!sent) {
      const plain = cardText.replace(/<[^>]+>/g, '');
      sent = await tgCall('sendMessage', {
        chat_id: post.chat_id,
        text: plain,
        reply_markup: cardPayload.reply_markup,
      });
    }
    if (!sent) console.error(`approval card could not be delivered for post ${postId}`);


    await supabase
      .from('telegram_channel_posts')
      .update({
        ai_status: 'drafted',
        ai_kind: kind,
        ai_title: title,
        ai_summary: ai.reason ? String(ai.reason) : null,
        draft_table: draftTable,
        draft_id: draftId,
        draft_ids: draftIds,
        media_url: mediaUrl,
        bot_message_id: sent?.message_id ?? null,
        processed_at: new Date().toISOString(),
        ai_error: sent ? null : 'Draft saved, but the Telegram approval card could not be delivered.',
      })
      .eq('id', postId);

    return json({ ok: true, kind, draft_table: draftTable, draft_id: draftId });
  } catch (e) {
    const msg = e instanceof Error
      ? e.message
      : (e && typeof e === 'object'
        ? [(e as any).message, (e as any).details, (e as any).hint, (e as any).code].filter(Boolean).join(' | ') || JSON.stringify(e)
        : String(e));
    console.error('telegram-agent error:', msg, JSON.stringify(e, Object.getOwnPropertyNames(e ?? {})));
    if (supabase && postId) {
      await supabase
        .from('telegram_channel_posts')
        .update({ ai_status: 'failed', ai_error: msg })
        .eq('id', postId);
    }
    return json({ error: msg }, 500);
  }
}
