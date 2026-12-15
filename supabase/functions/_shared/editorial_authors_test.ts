import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { EDITORIAL_AUTHORS, editorialAuthorFor, resolveEditorialByline } from './editorial_authors.ts';

const sbWith = (row: unknown) => ({
  from: () => ({ select: () => ({ eq: () => ({ maybeSingle: () => Promise.resolve({ data: row }) }) }) }),
});

Deno.test('names use an abbreviated surname and bios state experience only', () => {
  for (const a of EDITORIAL_AUTHORS) {
    assertEquals(/^[A-Z][a-z]+ [A-Z]\.$/.test(a.full_name), true, a.full_name);
    assertEquals(a.bio.startsWith(`${a.full_name} has experience in `), true, a.bio);
    assertEquals(/\d|Ph\.?D|Dr\.|certified/i.test(a.bio + a.job_title), false, a.bio);
  }
});

Deno.test('UPSC goes to Aarav M., Defence to Vikram N., other sections to nobody', () => {
  assertEquals(editorialAuthorFor('upscbriefs')?.full_name, 'Aarav M.');
  assertEquals(editorialAuthorFor('defence')?.full_name, 'Vikram N.');
  assertEquals(editorialAuthorFor('technology'), null);
});

Deno.test('byline falls back to the desk name when the profile is missing', async () => {
  assertEquals(await resolveEditorialByline(sbWith({ id: 'u1', full_name: 'Aarav M.' }), 'upscbriefs', 'Desk'),
    { author: 'Aarav M.', author_id: 'u1' });
  assertEquals(await resolveEditorialByline(sbWith(null), 'upscbriefs', 'Desk'), { author: 'Desk', author_id: null });
  assertEquals(await resolveEditorialByline(sbWith({ id: 'u1', full_name: 'X' }), 'jobs', 'Desk'), { author: 'Desk', author_id: null });
});
