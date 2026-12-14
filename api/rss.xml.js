// api/rss.xml.js
// Vercel serverless function for RSS feed - serves proper XML directly

import { createClient } from '@supabase/supabase-js';

export default async function handler(req, res) {
  // Only allow GET requests
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    // Initialize Supabase client
    const supabaseUrl = 'https://tadcyglvsjycpgsjkywj.supabase.co';
    const supabaseServiceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InRhZGN5Z2x2c2p5Y3Bnc2preXdqIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTYxODM5MjcsImV4cCI6MjA3MTc1OTkyN30.iWxyE6ZuhknVbggP5Q7_jdj5-6C14RMOeLvcZ5erpSU');

    if (!supabaseServiceKey) {
      console.error('Missing Supabase service key');
      return res.status(500).json({ error: 'Server configuration error' });
    }

    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    // Query published articles with categories
    const { data: articles, error } = await supabase
      .from('articles')
      .select('slug, title, excerpt, content, author, image_url, published_at, created_at, categories(name, slug)')
      .eq('published', true)
      .order('published_at', { ascending: false })
      .limit(50);

    if (error) {
      console.error('Supabase query error:', error);
      return res.status(500).json({ error: 'Database query failed' });
    }

    const baseUrl = 'https://www.thebulletinbriefs.in';
    const pubDate = new Date().toUTCString();

    // Generate RSS items
    const rssItems = (articles || []).map(article => {
      const articleUrl = `${baseUrl}/article/${article.slug}`;
      const publishDate = article.published_at 
        ? new Date(article.published_at).toUTCString() 
        : new Date(article.created_at).toUTCString();
      
      // Strip HTML and truncate for description
      const plainTextContent = article.content 
        ? article.content.replace(/<[^>]*>/g, '').substring(0, 300) 
        : article.excerpt || '';
      
      // Escape special XML characters
      const escapeXml = (str) => {
        if (!str) return '';
        return str
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/"/g, '&quot;')
          .replace(/'/g, '&apos;');
      };

      const categorySlug = article.categories?.slug || '';
      const categoryName = article.categories?.name || 'General';

      return `  <item>
    <title><![CDATA[${article.title}]]></title>
    <description><![CDATA[${article.excerpt || plainTextContent}]]></description>
    <content:encoded><![CDATA[${article.content || article.excerpt || ''}]]></content:encoded>
    <link>${articleUrl}</link>
    <guid isPermaLink="true">${articleUrl}</guid>
    <pubDate>${publishDate}</pubDate>
    <dc:creator><![CDATA[${article.author || 'TheBulletinBriefs'}]]></dc:creator>
    <category domain="${baseUrl}/category/${categorySlug}">${escapeXml(categoryName)}</category>${article.image_url ? `
    <enclosure url="${article.image_url}" type="image/jpeg" />
    <media:content url="${article.image_url}" type="image/jpeg" medium="image">
      <media:title type="plain">${escapeXml(article.title)}</media:title>
      <media:description type="plain">${escapeXml(article.excerpt || '')}</media:description>
    </media:content>` : ''}
    <source url="${baseUrl}/rss">TheBulletinBriefs RSS</source>
  </item>`;
    }).join('\n');

    // Generate complete RSS XML
    const rssXml = `<?xml version="1.0" encoding="UTF-8" ?>
<rss version="2.0" 
     xmlns:atom="http://www.w3.org/2005/Atom"
     xmlns:media="http://search.yahoo.com/mrss/"
     xmlns:dc="http://purl.org/dc/elements/1.1/"
     xmlns:content="http://purl.org/rss/1.0/modules/content/">
  <channel>
    <title>TheBulletinBriefs - Latest News &amp; Articles</title>
    <description>Stay updated with the latest news in politics, technology, education, world events, sports, and business.</description>
    <link>${baseUrl}</link>
    <atom:link href="${baseUrl}/rss" rel="self" type="application/rss+xml" />
    <language>en-US</language>
    <copyright>© ${new Date().getFullYear()} TheBulletinBriefs. All rights reserved.</copyright>
    <lastBuildDate>${pubDate}</lastBuildDate>
    <pubDate>${pubDate}</pubDate>
    <managingEditor>editor@thebulletinbriefs.in (TheBulletinBriefs Editorial Team)</managingEditor>
    <webMaster>webmaster@thebulletinbriefs.in (TheBulletinBriefs Technical Team)</webMaster>
    <generator>TheBulletinBriefs RSS Generator v2.0</generator>
    <docs>https://www.rssboard.org/rss-specification</docs>
    <ttl>60</ttl>
    <image>
      <url>${baseUrl}/logo.png</url>
      <title>TheBulletinBriefs</title>
      <link>${baseUrl}</link>
      <width>144</width>
      <height>144</height>
      <description>TheBulletinBriefs Logo</description>
    </image>
${rssItems}
  </channel>
</rss>`;

    // Set proper headers for RSS
    res.setHeader('Content-Type', 'application/rss+xml; charset=utf-8');
    res.setHeader('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=1800');
    
    return res.status(200).send(rssXml);

  } catch (error) {
    console.error('RSS generation error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}
