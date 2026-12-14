// api/sitemap-index.xml.js
// Sitemap Index - References all sitemaps for unified site structure

export default async function handler(req, res) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const baseUrl = 'https://www.thebulletinbriefs.in';
    // All sitemaps in the site
    const sitemaps = [
      { loc: `${baseUrl}/sitemap.xml` },
      { loc: `${baseUrl}/web3-sitemap.xml` },
      { loc: `${baseUrl}/upsc-sitemap.xml` },
      { loc: `${baseUrl}/sitemap-tools.xml` },
      { loc: `${baseUrl}/web-stories-sitemap.xml` },
      { loc: `${baseUrl}/videos-sitemap.xml` },
      { loc: `${baseUrl}/news-sitemap.xml` },
      { loc: `${baseUrl}/exambriefs-sitemap.xml` },
      { loc: `${baseUrl}/ai-exam-hub-sitemap.xml` },
      { loc: `${baseUrl}/knowledge-sitemap.xml` },
    ];

    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${sitemaps.map(sitemap => `  <sitemap>
    <loc>${sitemap.loc}</loc>
  </sitemap>`).join('\n')}
</sitemapindex>`;

    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=3600, s-maxage=3600, stale-while-revalidate');
    
    return res.status(200).send(xml);

  } catch (error) {
    console.error('Sitemap index generation error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}