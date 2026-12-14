// ExamBriefs sitemap generator — merged into api/exam-sections-sitemap.xml.js
// Logic unchanged from the former api/exambriefs-sitemap.xml.js

import { createClient } from '@supabase/supabase-js';

const CATEGORY_SLUGS = ['ssc', 'banking', 'railway', 'teaching', 'defence', 'state-psc', 'police'];

export default async function generate(req, res) {
  const supabaseUrl = 'https://tadcyglvsjycpgsjkywj.supabase.co';
  const supabaseKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InRhZGN5Z2x2c2p5Y3Bnc2preXdqIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTYxODM5MjcsImV4cCI6MjA3MTc1OTkyN30.iWxyE6ZuhknVbggP5Q7_jdj5-6C14RMOeLvcZ5erpSU');
  if (!supabaseKey) {
    throw new Error('Missing Supabase service role key');
  }

  const supabase = createClient(supabaseUrl, supabaseKey);
  const baseUrl = 'https://www.thebulletinbriefs.in';

  const { data: exams, error } = await supabase
    .from('exam_master')
    .select('slug, updated_at')
    .eq('status', 'active')
    .order('priority', { ascending: false });

  if (error) throw new Error('Error fetching exams');

  const urls = [
    { loc: `${baseUrl}/exambriefs`, priority: '0.9', changefreq: 'daily' },
    ...CATEGORY_SLUGS.map((slug) => ({
      loc: `${baseUrl}/exambriefs/category/${slug}`,
      priority: '0.8',
      changefreq: 'daily',
    })),
  ];

  for (const exam of exams || []) {
    const lastmod = exam.updated_at ? exam.updated_at.split('T')[0] : undefined;
    urls.push({ loc: `${baseUrl}/exambriefs/${exam.slug}`, lastmod, priority: '0.8', changefreq: 'daily' });
    urls.push({ loc: `${baseUrl}/exambriefs/${exam.slug}/papers`, lastmod, priority: '0.7', changefreq: 'weekly' });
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
