import { getIndexableGlobalEventTopics } from '../../src/lib/global-event-topics.js';

// Global Events sitemap URL builder (imported by api/sitemap.xml.js).
// Rendered inside the main sitemap so no extra Vercel serverless function is
// needed (Hobby plan caps functions at 12). Only published + verified events
// that have not ended are listed; past events drop out automatically.

function formatLastmod(value) {
  if (!value) return null;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString().split('T')[0];
}

function hasEnded(event, nowMs) {
  const end = Date.parse(event.ends_at || event.starts_at || '');
  return !Number.isNaN(end) && end < nowMs;
}

export function buildEventSitemapEntries(
  events,
  baseUrl = 'https://www.thebulletinbriefs.in',
  now = new Date(),
  countries = [],
  cities = [],
) {
  const nowMs = now.getTime();
  const seenSlugs = new Set();
  const upcomingEvents = [];
  const eventEntries = [];

  for (const event of events || []) {
    if (!event?.slug || seenSlugs.has(event.slug)) continue;
    if (event.status !== 'published' || event.is_verified !== true) continue;
    if (hasEnded(event, nowMs)) continue;
    seenSlugs.add(event.slug);
    upcomingEvents.push(event);
    const lastmod = formatLastmod(event.updated_at);
    eventEntries.push({
      loc: `${baseUrl}/events/${encodeURIComponent(event.slug)}`,
      ...(lastmod ? { lastmod } : {}),
      changefreq: 'daily',
      priority: '0.7',
    });
  }

  if (eventEntries.length === 0) return [];

  const countriesByCode = new Map((countries || []).map((country) => [country.iso_code, country]));
  const citiesById = new Map((cities || []).map((city) => [city.id, city]));
  const countryCodesWithEvents = new Set(upcomingEvents.map((event) => event.country_code).filter(Boolean));
  const locationEntries = [];

  for (const country of countriesByCode.values()) {
    if (!country?.slug || !countryCodesWithEvents.has(country.iso_code)) continue;
    locationEntries.push({
      loc: `${baseUrl}/events/${encodeURIComponent(country.slug)}`,
      changefreq: 'daily',
      priority: '0.8',
    });
  }

  const cityIdsWithEvents = new Set(upcomingEvents
    .filter((event) => event.city_id && countriesByCode.has(event.country_code))
    .map((event) => event.city_id));
  for (const city of citiesById.values()) {
    const country = countriesByCode.get(city.country_code);
    if (!city?.city_slug || !country?.slug || !cityIdsWithEvents.has(city.id)) continue;
    locationEntries.push({
      loc: `${baseUrl}/events/${encodeURIComponent(country.slug)}/${encodeURIComponent(city.city_slug)}`,
      changefreq: 'daily',
      priority: '0.7',
    });
  }

  const topicEntries = getIndexableGlobalEventTopics(upcomingEvents, nowMs).map((topic) => ({
    loc: `${baseUrl}/events/topic/${topic.slug}`,
    changefreq: 'daily',
    priority: '0.8',
  }));

  return [
    { loc: `${baseUrl}/events`, changefreq: 'daily', priority: '0.9' },
    ...topicEntries,
    ...locationEntries,
    ...eventEntries,
  ];
}

export function renderEventSitemapXml(
  events,
  baseUrl = 'https://www.thebulletinbriefs.in',
  now = new Date(),
  countries = [],
  cities = [],
) {
  return buildEventSitemapEntries(events, baseUrl, now, countries, cities)
    .map((entry) => `  <url>
    <loc>${entry.loc}</loc>
${entry.lastmod ? `    <lastmod>${entry.lastmod}</lastmod>\n` : ''}    <changefreq>${entry.changefreq}</changefreq>
    <priority>${entry.priority}</priority>
  </url>`)
    .join('\n');
}
