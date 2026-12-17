// AI Exam Hub sitemap generator — merged into api/exam-sections-sitemap.xml.js
// Logic unchanged from the former api/ai-exam-hub-sitemap.xml.js

import { createClient } from '@supabase/supabase-js';

export default async function generate(req, res) {
  const supabaseUrl = 'https://tadcyglvsjycpgsjkywj.supabase.co';
  const supabaseKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InRhZGN5Z2x2c2p5Y3Bnc2preXdqIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTYxODM5MjcsImV4cCI6MjA3MTc1OTkyN30.iWxyE6ZuhknVbggP5Q7_jdj5-6C14RMOeLvcZ5erpSU');
  if (!supabaseKey) throw new Error('Missing Supabase service role key');

  const supabase = createClient(supabaseUrl, supabaseKey);
  const baseUrl = 'https://www.thebulletinbriefs.in';
  const today = new Date().toISOString().split('T')[0];

  const { data: exams } = await supabase
    .from('exam_categories')
    .select('id, slug, updated_at')
    .order('sort_order');

  const { data: chapters } = await supabase
    .from('chapters_and_topics')
    .select('slug, category_id, updated_at')
    .order('sort_order');

  const examById = Object.fromEntries((exams || []).map(e => [e.id, e.slug]));
  const chapterCounts = {};
  (chapters || []).forEach(ch => {
    chapterCounts[ch.category_id] = (chapterCounts[ch.category_id] || 0) + 1;
  });

  const lastmodLine = (value) =>
    value ? `    <lastmod>${String(value).split('T')[0]}</lastmod>\n` : '';

  let xml = '<?xml version="1.0" encoding="UTF-8"?>\n';
  xml += '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n';
  xml += `<!-- AI Exam Hub Sitemap - Generated ${today} -->\n\n`;

  xml += '  <url>\n';
  xml += `    <loc>${baseUrl}/ai-exam-hub</loc>\n`;
  xml += '    <changefreq>weekly</changefreq>\n';
  xml += '    <priority>0.8</priority>\n';
  xml += '  </url>\n';

  // Only list exams that actually have at least one chapter behind them.
  (exams || []).forEach(exam => {
    if (!chapterCounts[exam.id]) return;
    xml += '  <url>\n';
    xml += `    <loc>${baseUrl}/ai-exam-hub/${exam.slug}</loc>\n`;
    xml += lastmodLine(exam.updated_at);
    xml += '    <changefreq>weekly</changefreq>\n';
    xml += '    <priority>0.7</priority>\n';
    xml += '  </url>\n';
  });

  (chapters || []).forEach(ch => {
    const examSlug = examById[ch.category_id];
    if (!examSlug) return;
    ['', '/pyq'].forEach(suffix => {
      xml += '  <url>\n';
      xml += `    <loc>${baseUrl}/ai-exam-hub/${examSlug}/${ch.slug}${suffix}</loc>\n`;
      xml += lastmodLine(ch.updated_at);
      xml += '    <changefreq>monthly</changefreq>\n';
      xml += '    <priority>0.6</priority>\n';
      xml += '  </url>\n';
    });
  });

  xml += '</urlset>';

  res.setHeader('Content-Type', 'application/xml; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=120, s-maxage=120, stale-while-revalidate=60');
  return res.status(200).send(xml);
}
