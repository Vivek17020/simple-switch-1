// api/sitemap.xml.js
// Vercel serverless function for dynamic sitemap

// Load environment variables
import { createClient } from '@supabase/supabase-js';
import { renderHackathonSitemapXml } from './_sitemaps/hackathons.js';
import { renderEventSitemapXml } from './_sitemaps/events.js';

export default async function handler(req, res) {
  // Only allow GET requests
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    // Initialize Supabase client with server-side env vars
    const supabaseUrl = 'https://tadcyglvsjycpgsjkywj.supabase.co';
    const supabaseServiceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InRhZGN5Z2x2c2p5Y3Bnc2preXdqIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTYxODM5MjcsImV4cCI6MjA3MTc1OTkyN30.iWxyE6ZuhknVbggP5Q7_jdj5-6C14RMOeLvcZ5erpSU');

    if (!supabaseUrl || !supabaseServiceKey) {
      console.error('Missing Supabase environment variables');
      return res.status(500).json({ error: 'Server configuration error' });
    }

    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    // Query all published articles WITH parent category slug so we can
    // exclude Web3/UPSC articles — those have their own canonical URLs at
    // /web3forindia/<cat>/<slug> and /upscbriefs/<cat>/<slug>. Listing them
    // again at /article/<slug> creates duplicate-URL "Crawled - not indexed"
    // signals in Google Search Console.
    const { data: articles, error } = await supabase
      .from('articles')
      .select('slug, updated_at, categories:category_id(slug, parent:parent_id(slug))')
      .eq('published', true)
      .order('updated_at', { ascending: false });

    if (error) {
      console.error('Supabase query error:', error);
      return res.status(500).json({ error: 'Database query failed' });
    }

    // Generate sitemap XML
    const baseUrl = 'https://www.thebulletinbriefs.in';

    // Query all categories and subcategories
    const { data: categories, error: categoriesError } = await supabase
      .from('categories')
      .select('id, name, slug, parent_id')
      .order('name');

    if (categoriesError) {
      console.error('Categories query error:', categoriesError);
    }

    // Query all published web stories
    const { data: webStories, error: webStoriesError } = await supabase
      .from('web_stories')
      .select('slug, category, updated_at')
      .eq('status', 'published')
      .order('updated_at', { ascending: false });

    if (webStoriesError) {
      console.error('Web stories query error:', webStoriesError);
    }

    // Query published, verified hackathons for Hackathon Radar URLs
    const { data: hackathons, error: hackathonsError } = await supabase
      .from('hackathons')
      .select('slug, city_slug, tech_themes, event_status, registration_deadline, event_end_date, updated_at')
      .eq('status', 'published')
      .eq('is_verified', true)
      .order('updated_at', { ascending: false });

    if (hackathonsError) {
      console.error('Hackathons query error:', hackathonsError);
    }

    // Published, verified global events (Phase 6) — rendered here so no new
    // Vercel function is added.
    const [globalEventsResult, eventCountriesResult, eventCitiesResult] = await Promise.all([
      supabase
        .from('global_events')
        .select('slug, status, is_verified, starts_at, ends_at, updated_at, country_code, city_id')
        .eq('status', 'published')
        .eq('is_verified', true)
        .order('starts_at', { ascending: true }),
      supabase
        .from('event_countries')
        .select('iso_code, slug')
        .eq('is_active', true),
      supabase
        .from('event_cities')
        .select('id, country_code, city_slug')
        .eq('is_active', true),
    ]);
    const { data: globalEvents, error: globalEventsError } = globalEventsResult;
    const { data: eventCountries, error: eventCountriesError } = eventCountriesResult;
    const { data: eventCities, error: eventCitiesError } = eventCitiesResult;

    if (globalEventsError) {
      console.error('Global events query error:', globalEventsError);
    }
    if (eventCountriesError) {
      console.error('Event countries query error:', eventCountriesError);
    }
    if (eventCitiesError) {
      console.error('Event cities query error:', eventCitiesError);
    }

    // Static pages - INCLUDING Web3ForIndia and Tools as major sections
    const staticPages = [
      { path: '/', changefreq: 'daily', priority: '1.0' },
      // Major sections - CRITICAL for cross-section linking
      { path: '/web3forindia', changefreq: 'daily', priority: '0.9' },
      
      { path: '/web3forindia/about', changefreq: 'monthly', priority: '0.7' },
      { path: '/tools', changefreq: 'weekly', priority: '0.9' },
      { path: '/tools/pdf-tools', changefreq: 'weekly', priority: '0.8' },
      { path: '/tools/image-tools', changefreq: 'weekly', priority: '0.8' },
      // Other static pages
      { path: '/about', changefreq: 'monthly', priority: '0.7' },
      { path: '/contact', changefreq: 'monthly', priority: '0.7' },
      { path: '/subscription', changefreq: 'weekly', priority: '0.7' },
      { path: '/privacy', changefreq: 'monthly', priority: '0.7' },
      { path: '/terms', changefreq: 'monthly', priority: '0.7' },
      { path: '/cookies', changefreq: 'monthly', priority: '0.7' },
      { path: '/disclaimer', changefreq: 'monthly', priority: '0.7' },
      { path: '/editorial-guidelines', changefreq: 'monthly', priority: '0.7' },
      { path: '/rss', changefreq: 'daily', priority: '0.5' },
    ];

    // Generate static page URLs
    const staticUrls = staticPages.map(page => `  <url>
    <loc>${baseUrl}${page.path}</loc>
    <changefreq>${page.changefreq}</changefreq>
    <priority>${page.priority}</priority>
  </url>`).join('\n');

    // Generate category URLs
    const parentCategories = (categories || []).filter(cat => !cat.parent_id);
    const childCategories = (categories || []).filter(cat => cat.parent_id);

    const categoryUrls = parentCategories.map(category => `  <url>
    <loc>${baseUrl}/category/${category.slug}</loc>
    <changefreq>weekly</changefreq>
    <priority>0.8</priority>
  </url>`).join('\n');

    // Generate subcategory URLs with proper parent/child structure
    const subcategoryUrls = childCategories.map(subcat => {
      const parent = parentCategories.find(p => p.id === subcat.parent_id);
      if (!parent) return '';
      
      return `  <url>
    <loc>${baseUrl}/${parent.slug}/${subcat.slug}</loc>
    <changefreq>weekly</changefreq>
    <priority>0.7</priority>
  </url>`;
    }).filter(Boolean).join('\n');

    // Generate article URLs — skip Web3/UPSC and any URL that contains a stray
    // AI placeholder. Also dedupes by slug.
    const seenSlugs = new Set();
    const articleUrls = (articles || [])
      .filter(article => {
        if (!article.slug || article.slug.includes('[INTERNAL:')) return false;
        const parentSlug = article.categories?.parent?.slug;
        if (parentSlug === 'web3forindia' || parentSlug === 'upscbriefs') return false;
        if (seenSlugs.has(article.slug)) return false;
        seenSlugs.add(article.slug);
        return true;
      })
      .map(article => {
        const lastmod = article.updated_at
          ? new Date(article.updated_at).toISOString().split('T')[0]
          : null;
        return `  <url>
    <loc>${baseUrl}/article/${article.slug}</loc>
${lastmod ? `    <lastmod>${lastmod}</lastmod>\n` : ''}    <changefreq>daily</changefreq>
    <priority>0.8</priority>
  </url>`;
      }).join('\n');

    // Generate web stories index URL
    const webStoriesIndexUrl = `  <url>
    <loc>${baseUrl}/web-stories</loc>
    <changefreq>daily</changefreq>
    <priority>0.8</priority>
  </url>`;

    // Individual web stories are listed in /web-stories-sitemap.xml using the
    // canonical /amp-story/<cat>/<slug> URL. Listing the /webstories/ path
    // here as well caused duplicate-URL "Crawled - not indexed" reports.
    const webStoryUrls = '';
    const hackathonUrls = renderHackathonSitemapXml(hackathons || [], baseUrl);
    const eventUrls = renderEventSitemapXml(
      globalEvents || [],
      baseUrl,
      new Date(),
      eventCountries || [],
      eventCities || [],
    );

    // Combine all URLs
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${staticUrls}
${categoryUrls}
${subcategoryUrls}
${articleUrls}
${hackathonUrls}
${eventUrls}
${webStoriesIndexUrl}
${webStoryUrls}
</urlset>`;

    // Set proper headers
    res.setHeader('Content-Type', 'application/xml');
    res.setHeader('Cache-Control', 's-maxage=3600, stale-while-revalidate');
    
    return res.status(200).send(xml);

  } catch (error) {
    console.error('Sitemap generation error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}
