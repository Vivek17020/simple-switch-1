import { assert, assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { isWeekendIST, repairArticle } from './web3_agent.ts';

Deno.test('bulk fixes only run on Saturday and Sunday (IST)', () => {
  assertEquals(isWeekendIST(new Date('2026-11-07T06:00:00Z')), true);  // Sat
  assertEquals(isWeekendIST(new Date('2026-11-08T06:00:00Z')), true);  // Sun
  assertEquals(isWeekendIST(new Date('2026-11-04T06:00:00Z')), false); // Wed
  assertEquals(isWeekendIST(new Date('2026-11-06T19:00:00Z')), true);  // Fri 19:00 UTC = Sat 00:30 IST
});

Deno.test('missing guide link falls back to the hub; thin article gets a related box', () => {
  const r = repairArticle(
    { slug: 'a', content: '<p><a href="/article/what-are-smart-contracts">x</a></p>', hub: 'smart-contracts' },
    new Map([['b', 'smart-contracts']]), new Set(), [{ slug: 'b', title: 'B' }], 'Smart Contracts');
  assert(r.html.includes('href="/web3forindia/smart-contracts"'));
  assert(r.html.includes('/web3forindia/smart-contracts/b'));
  assertEquals(r.linksFixed, 1);
});

Deno.test('repair is idempotent', () => {
  const idx = new Map([['b', 'defi'], ['c', 'defi']]);
  const html = '<a href="/web3forindia/defi/b">b</a><a href="/web3forindia/defi/c">c</a>';
  const r = repairArticle({ slug: 'a', content: html, hub: 'defi' }, idx, new Set(), [], 'DeFi');
  assertEquals(r.html, html);
});
