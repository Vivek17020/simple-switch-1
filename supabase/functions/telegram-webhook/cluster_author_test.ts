import { assertEquals, assertRejects } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { resolveTechAuthor, TECH_AUTHOR_ID } from './cluster_author.ts';

function client(data: unknown) {
  return { from: (table: string) => {
    assertEquals(table, 'profiles');
    return { select: () => ({ eq: (_: string, id: string) => {
      assertEquals(id, TECH_AUTHOR_ID);
      return { single: async () => ({ data, error: null }) };
    } }) };
  } };
}
Deno.test('tech guides use Aditya Verma and the existing author ID', async () => {
  assertEquals(await resolveTechAuthor(client({ id: TECH_AUTHOR_ID, full_name: 'Aditya Verma' })), { author: 'Aditya Verma', author_id: TECH_AUTHOR_ID });
});
Deno.test('missing author blocks drafting instead of inventing a persona', async () => {
  await assertRejects(() => resolveTechAuthor(client(null)), Error, 'Technology publishing author is missing');
});