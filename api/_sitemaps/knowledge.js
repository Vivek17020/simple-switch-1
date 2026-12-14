// Knowledge base sitemap generator — merged into api/exam-sections-sitemap.xml.js
// Logic unchanged from the former api/knowledge-sitemap.xml.js

import { createClient } from '@supabase/supabase-js';

const BASE_URL = 'https://www.thebulletinbriefs.in';
const PUBLIC_LANGUAGE = 'en';

const day = (value) => (value ? String(value).split('T')[0] : undefined);

export default async function generate(req, res) {
  const supabaseUrl = 'https://tadcyglvsjycpgsjkywj.supabase.co';
  const supabaseKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InRhZGN5Z2x2c2p5Y3Bnc2preXdqIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTYxODM5MjcsImV4cCI6MjA3MTc1OTkyN30.iWxyE6ZuhknVbggP5Q7_jdj5-6C14RMOeLvcZ5erpSU');
  if (!supabaseKey) throw new Error('Missing Supabase service role key');

  const supabase = createClient(supabaseUrl, supabaseKey);

  const [conceptRes, questionRes] = await Promise.all([
    supabase
      .from('knowledge_concepts')
      .select('id, slug, exam_category_id, chapter_id, published_at, updated_at')
      .eq('status', 'published')
      .eq('verification_status', 'verified')
      .eq('is_published', true)
      .eq('language', PUBLIC_LANGUAGE)
      .neq('origin', 'student')
      .is('tenant_id', null),
    supabase
      .from('knowledge_questions')
      .select('id, slug, canonical_url, published_at, updated_at')
      .eq('status', 'published')
      .eq('verification_status', 'verified')
      .eq('is_indexable', true)
      .eq('language', PUBLIC_LANGUAGE)
      .neq('origin', 'student')
      .is('tenant_id', null)
      .is('duplicate_of_id', null),
  ]);

  if (conceptRes.error) throw new Error(conceptRes.error.message);
  if (questionRes.error) throw new Error(questionRes.error.message);

  const concepts = (conceptRes.data || []).filter((c) => c.slug && c.exam_category_id && c.chapter_id);
  const questions = (questionRes.data || []).filter((q) => q.slug);

  const examIds = [...new Set(concepts.map((c) => c.exam_category_id))];
  const chapterIds = [...new Set(concepts.map((c) => c.chapter_id))];

  const [examRes, chapterRes] = await Promise.all([
    examIds.length
      ? supabase.from('exam_categories').select('id, slug, updated_at').in('id', examIds)
      : Promise.resolve({ data: [] }),
    chapterIds.length
      ? supabase
          .from('chapters_and_topics')
          .select('id, slug, updated_at, is_published, language')
          .in('id', chapterIds)
          .eq('is_published', true)
          .eq('language', PUBLIC_LANGUAGE)
      : Promise.resolve({ data: [] }),
  ]);

  const examById = new Map((examRes.data || []).filter((e) => e.slug).map((e) => [e.id, e]));
  const chapterById = new Map((chapterRes.data || []).filter((c) => c.slug).map((c) => [c.id, c]));

  const urls = [];
  const seen = new Set();
  const push = (loc, lastmod, priority, changefreq) => {
    if (!loc || seen.has(loc)) return;
    seen.add(loc);
    urls.push({ loc, lastmod, priority, changefreq });
  };

  const usedExams = new Set();
  const usedChapters = new Set();

  for (const concept of concepts) {
    const exam = examById.get(concept.exam_category_id);
    const chapter = chapterById.get(concept.chapter_id);
    if (!exam || !chapter) continue;
    usedExams.add(exam.id);
    usedChapters.add(chapter.id);
    push(
      `${BASE_URL}/knowledge/${exam.slug}/${chapter.slug}/${concept.slug}`,
      day(concept.updated_at || concept.published_at),
      '0.7',
      'weekly'
    );
  }

  for (const question of questions) {
    push(
      question.canonical_url || `${BASE_URL}/knowledge/questions/${question.slug}`,
      day(question.updated_at || question.published_at),
      '0.7',
      'weekly'
    );
  }

  // Hub pages only exist when they have published children.
  if (usedExams.size > 0 || questions.length > 0) {
    push(`${BASE_URL}/knowledge`, day(new Date().toISOString()), '0.8', 'daily');
  }
  for (const id of usedChapters) {
    const chapter = chapterById.get(id);
    const exam = examById.get(
      concepts.find((c) => c.chapter_id === id)?.exam_category_id
    );
    if (!chapter || !exam) continue;
    push(
      `${BASE_URL}/knowledge/${exam.slug}/${chapter.slug}`,
      day(chapter.updated_at),
      '0.7',
      'weekly'
    );
  }
  for (const id of usedExams) {
    const exam = examById.get(id);
    if (!exam) continue;
    push(`${BASE_URL}/knowledge/${exam.slug}`, day(exam.updated_at), '0.8', 'weekly');
  }

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls
  .map(
    (u) => `  <url>
    <loc>${u.loc}</loc>
${u.lastmod ? `    <lastmod>${u.lastmod}</lastmod>\n` : ''}    <changefreq>${u.changefreq}</changefreq>
    <priority>${u.priority}</priority>
  </url>`
  )
  .join('\n')}
</urlset>`;

  res.setHeader('Content-Type', 'application/xml; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=300, stale-while-revalidate=60');
  return res.status(200).send(xml);
}
