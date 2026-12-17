// api/exam-sections-sitemap.xml.js
// Single serverless function serving three sitemaps (merged to stay under the
// Vercel Hobby 12-function limit). The public URLs are unchanged — vercel.json
// rewrites /exambriefs-sitemap.xml, /ai-exam-hub-sitemap.xml and
// /knowledge-sitemap.xml here with a ?s= selector.

import exambriefs from './_sitemaps/exambriefs.js';
import aiExamHub from './_sitemaps/ai-exam-hub.js';
import knowledge from './_sitemaps/knowledge.js';

const GENERATORS = {
  exambriefs: exambriefs,
  'ai-exam-hub': aiExamHub,
  knowledge: knowledge,
};

export default async function handler(req, res) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const name = req.query?.s;
  const generate = GENERATORS[name];
  if (!generate) {
    return res.status(400).json({ error: 'Unknown sitemap. Use ?s=exambriefs|ai-exam-hub|knowledge' });
  }

  try {
    return await generate(req, res);
  } catch (error) {
    console.error(`Sitemap generation error (${name}):`, error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}
