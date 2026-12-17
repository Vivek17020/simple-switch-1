import { MAX_NEW_PER_RUN, countryCodeFor, mapFeedItem } from './event_pulse.ts';

function assert(value: unknown, message: string): asserts value { if (!value) throw new Error(message); }
const now = new Date('2027-01-01T00:00:00Z');
const base = { name: 'PyCon Berlin', url: 'https://pycon.example.de/2027', startDate: '2027-03-10', endDate: '2027-03-12', city: 'Berlin', country: 'Germany', online: false };

Deno.test('maps a trusted feed record to a pending-ready conference', () => {
  const r = mapFeedItem(base, 'python', now);
  assert(r.ok, 'valid record must map');
  assert(r.data.country_code === 'DE' && r.data.format === 'in_person' && r.data.source_identity === 'conference-data', 'location and source');
  assert(r.data.starts_at === '2027-03-10T00:00:00.000Z' && r.data.ends_at === '2027-03-12T23:59:00.000Z', 'dates');
});

Deno.test('rejects events starting within 7 days or more than 365 days ahead', () => {
  assert(!mapFeedItem({ ...base, startDate: '2027-01-05', endDate: '2027-01-05' }, 'python', now).ok, 'too soon');
  assert(!mapFeedItem({ ...base, startDate: '2028-02-01', endDate: '2028-02-01' }, 'python', now).ok, 'too far');
  assert(mapFeedItem({ ...base, startDate: '2027-01-09', endDate: '2027-01-09' }, 'python', now).ok, '8 days ahead is fine');
});

Deno.test('rejects non-HTTPS sites, unknown countries and missing locations', () => {
  assert(!mapFeedItem({ ...base, url: 'http://pycon.example.de' }, 'python', now).ok, 'http');
  assert(!mapFeedItem({ ...base, country: 'Atlantis' }, 'python', now).ok, 'unknown country');
  assert(!mapFeedItem({ ...base, city: '', country: '', online: false }, 'python', now).ok, 'no location');
  const online = mapFeedItem({ ...base, city: '', country: '', online: true }, 'python', now);
  assert(online.ok && online.data.format === 'online' && online.data.country_code === null, 'online event');
});

Deno.test('country names resolve to ISO codes', () => {
  assert(countryCodeFor('United States') === 'US' && countryCodeFor('USA') === 'US' && countryCodeFor('United Kingdom') === 'GB' && countryCodeFor('U.K.') === 'GB' && countryCodeFor('U.S.A.') === 'US', 'codes');
  assert(MAX_NEW_PER_RUN === 40, 'weekly cap');
});
