import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { discoverIssue } from './image_size.ts';
import { explainerIssues, explainerSlug, keepAllowedLinks, matchesPillar, parseExplainerDraft, sitePath, unwrapLinks } from './explainer_rules.ts';

const BRIDGES = [
  { label: 'Exam preparation', path: '/category/exams' },
  { label: 'Cricket', path: '/category/cricket' },
  { label: 'Technology Hub guides', path: '/category/technology' },
];
const answer = 'Hawk-Eye tracks the ball with several cameras. '.repeat(16);
const GOOD = [
  `<div class="geo-quick-answer"><p>${answer}</p></div>`,
  '<h2>How does the system work?</h2><p>' + 'mechanics '.repeat(600) + '</p>',
  '<pre class="mermaid">flowchart TD\nA["Cameras"] --> B["3D position"]</pre>',
  '<table class="geo-facts"><thead><tr><th>Stage</th></tr></thead><tbody><tr><td>Track</td></tr></tbody></table>',
  '<p>Source: <a href="https://www.icc-cricket.com/" rel="noopener">ICC playing conditions</a>.</p>',
  '<h2>Where does this appear in the JEE syllabus?</h2><p>' + 'physics '.repeat(250) + '</p>',
  '<p>Read <a href="/category/exams">exam preparation</a> and <a href="/category/technology">Technology Hub guides</a>.</p>',
  '<h2>Key terms</h2><ul><li>Triangulation</li></ul>',
  '<h2>Frequently asked questions</h2><h3>Is it exact?</h3><p>' + 'no '.repeat(250) + '</p>',
].join('\n');

Deno.test('explainer gate: a complete draft has nothing blocking', () => {
  const r = explainerIssues(GOOD, BRIDGES);
  assertEquals(r.blocking, []);
  assertEquals(r.warnings, []);
});

Deno.test('explainer gate: no diagram, no direct answer or no official source blocks publishing', () => {
  assertEquals(explainerIssues(GOOD.replace(/<pre class="mermaid">[\s\S]*?<\/pre>/, ''), BRIDGES).blocking, ['No diagram']);
  assertEquals(explainerIssues(GOOD.replace('geo-quick-answer', 'intro'), BRIDGES).blocking, ['No direct-answer box at the top']);
  assertEquals(explainerIssues(GOOD.replace(/<a href="https:[^>]*>([^<]*)<\/a>/, '$1'), BRIDGES).blocking, ['No link to an official source']);
});

Deno.test('explainer gate: needs at least two cross-section links', () => {
  const one = GOOD.replace('<a href="/category/technology">Technology Hub guides</a>', 'Technology Hub guides');
  assertEquals(explainerIssues(one, BRIDGES).blocking.length, 1);
  assertEquals(explainerIssues(one, BRIDGES).blocking[0].startsWith('Only 1 of the 3 cross-section links'), true);
});

Deno.test('explainer gate: filler phrases block, a short draft only warns', () => {
  assertEquals(explainerIssues(GOOD.replace('mechanics ', "In today's fast-paced world "), BRIDGES).blocking.length, 1);
  const short = explainerIssues(GOOD.replace('mechanics '.repeat(600), 'mechanics '), BRIDGES);
  assertEquals(short.blocking, []);
  assertEquals(short.warnings.length, 1);
});

Deno.test('links: only planned site pages and https sources stay, the words are kept', () => {
  const html = '<p><a href="/article/made-up-slug">a guess</a>, <a href="/category/exams/">exams</a>, '
    + '<a href="https://www.thebulletinbriefs.in/category/cricket">cricket</a>, <a href="http://old.example.com">old</a>, '
    + '<a href="https://drdo.gov.in/" rel="noopener">DRDO</a></p>';
  const r = keepAllowedLinks(html, ['/category/exams', '/category/cricket']);
  assertEquals(r.removed, ['/article/made-up-slug', 'http://old.example.com']);
  assertEquals(r.html.includes('a guess'), true);
  assertEquals(r.html.includes('href="/category/exams/"'), true);
  assertEquals(r.html.includes('href="https://drdo.gov.in/"'), true);
});

Deno.test('links: a dead source loses its link only', () => {
  assertEquals(unwrapLinks('<p><a href="https://x.in/gone">PIB note</a> and <a href="https://y.in/">Y</a></p>', ['https://x.in/gone']),
    '<p>PIB note and <a href="https://y.in/">Y</a></p>');
});

Deno.test('site paths: own domain and trailing slashes are normalised, other sites are not site paths', () => {
  assertEquals(sitePath('https://www.thebulletinbriefs.in/upscbriefs/?x=1'), '/upscbriefs');
  assertEquals(sitePath('https://drdo.gov.in/x'), null);
});

Deno.test('explainer link has no year', () => {
  assertEquals(explainerSlug('How Hawk-Eye Tracks a Cricket Ball in 2027'), 'how-hawk-eye-tracks-a-cricket-ball-in');
  assertEquals(explainerSlug('NavIC vs GPS: How India\'s Navigation System Works'), 'navic-vs-gps-how-indias-navigation-system-works');
});

Deno.test('pillar filter accepts the short code or the start of the name', () => {
  const row = { pillar: 'defence_systems', code: 'EXP-DEF-02' };
  assertEquals(matchesPillar('def', row), true);
  assertEquals(matchesPillar('defence', row), true);
  assertEquals(matchesPillar('sports', row), false);
});

Deno.test('explainer image gate: under 1200px wide or portrait is refused', () => {
  assertEquals(discoverIssue({ width: 1199, height: 675 }) !== null, true);
  assertEquals(discoverIssue({ width: 1080, height: 1920 }) !== null, true);
  assertEquals(discoverIssue({ width: 1200, height: 675 }), null);
});

Deno.test('explainer draft parser reads the two-part answer', () => {
  const r = parseExplainerDraft(`<<<META>>>\n{"title":"How UPI works"}\n<<<HTML>>>\n${GOOD}`);
  assertEquals(r?.meta.title, 'How UPI works');
});
