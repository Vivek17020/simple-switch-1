// Hackathon Radar sitemap URL builder (imported by api/sitemap.xml.js)
// Keeps programmatic city/theme landing pages aligned with the >= 2 active events
// indexing threshold in src/lib/hackathon-taxonomy.ts.

const MIN_INDEXABLE_FACET_EVENTS = 2;

function slugifyFacet(value) {
  return String(value || '')
    .trim()
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function isConcluded(event, nowMs) {
  if (event.event_status === 'cancelled') return true;
  const deadline = event.registration_deadline ? Date.parse(event.registration_deadline) : null;
  const eventEnd = event.event_end_date ? Date.parse(event.event_end_date) : null;
  return (
    (deadline !== null && !Number.isNaN(deadline) && deadline < nowMs) ||
    (eventEnd !== null && !Number.isNaN(eventEnd) && eventEnd < nowMs)
  );
}

function formatLastmod(value) {
  if (!value) return null;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString().split('T')[0];
}

export function buildHackathonSitemapEntries(hackathons, baseUrl = 'https://www.thebulletinbriefs.in', now = new Date()) {
  const nowMs = now.getTime();
  const entries = [
    { loc: `${baseUrl}/hackathons`, changefreq: 'daily', priority: '0.9' },
  ];

  const cityCounts = new Map();
  const themeCounts = new Map();
  const seenSlugs = new Set();

  for (const event of hackathons || []) {
    if (!event?.slug || seenSlugs.has(event.slug)) continue;
    seenSlugs.add(event.slug);

    const lastmod = formatLastmod(event.updated_at);
    entries.push({
      loc: `${baseUrl}/hackathons/${event.slug}`,
      ...(lastmod ? { lastmod } : {}),
      changefreq: 'daily',
      priority: '0.8',
    });

    if (!isConcluded(event, nowMs)) {
      if (event.city_slug) {
        cityCounts.set(event.city_slug, (cityCounts.get(event.city_slug) || 0) + 1);
      }
      if (Array.isArray(event.tech_themes)) {
        for (const theme of event.tech_themes) {
          const themeSlug = slugifyFacet(theme);
          if (!themeSlug) continue;
          themeCounts.set(themeSlug, (themeCounts.get(themeSlug) || 0) + 1);
        }
      }
    }
  }

  for (const citySlug of [...cityCounts.keys()].sort()) {
    if (cityCounts.get(citySlug) >= MIN_INDEXABLE_FACET_EVENTS) {
      entries.push({
        loc: `${baseUrl}/hackathons/in/${citySlug}`,
        changefreq: 'daily',
        priority: '0.8',
      });
    }
  }

  for (const themeSlug of [...themeCounts.keys()].sort()) {
    if (themeCounts.get(themeSlug) >= MIN_INDEXABLE_FACET_EVENTS) {
      entries.push({
        loc: `${baseUrl}/hackathons/theme/${themeSlug}`,
        changefreq: 'daily',
        priority: '0.8',
      });
    }
  }

  return entries;
}

export function renderHackathonSitemapXml(hackathons, baseUrl = 'https://www.thebulletinbriefs.in', now = new Date()) {
  return buildHackathonSitemapEntries(hackathons, baseUrl, now)
    .map((entry) => `  <url>
    <loc>${entry.loc}</loc>
${entry.lastmod ? `    <lastmod>${entry.lastmod}</lastmod>\n` : ''}    <changefreq>${entry.changefreq}</changefreq>
    <priority>${entry.priority}</priority>
  </url>`)
    .join('\n');
}