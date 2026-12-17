import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { discoverIssue } from './image_size.ts';
import { matchesSibling, nextYearLabel, parseExamDraft } from './exam_rules.ts';

const BODY = '<div class="geo-quick-answer"><p>Answer</p></div><h2>What is it?</h2><p>' + 'word '.repeat(60) + '</p>';

Deno.test('exam draft parser: standard markers', () => {
  const r = parseExamDraft(`<<<META>>>\n{"title":"SSC GD 2027"}\n<<<HTML>>>\n${BODY}`);
  assertEquals(r?.meta.title, 'SSC GD 2027');
});

Deno.test('exam draft parser: fenced blocks and bold markers still parse', () => {
  const r = parseExamDraft(`Sure!\n**<<<META>>>**\n\`\`\`json\n{"title":"A {b} 2027"}\n\`\`\`\n**<<<HTML>>>**\n\`\`\`html\n${BODY}\n\`\`\``);
  assertEquals(r?.meta.title, 'A {b} 2027');
  assertEquals(r?.html.startsWith('<div'), true);
});

Deno.test('exam draft parser: missing markers falls back to JSON then HTML', () => {
  const r = parseExamDraft(`{"title":"X 2027"}\n${BODY}`);
  assertEquals(r?.meta.title, 'X 2027');
});

Deno.test('exam draft parser: rejects empty body', () => {
  assertEquals(parseExamDraft('<<<META>>>{"title":"x"}<<<HTML>>>'), null);
});

Deno.test('Discover gate: images under 1200px wide are blocked', () => {
  assertEquals(discoverIssue({ width: 1199, height: 675 }) !== null, true);
  assertEquals(discoverIssue({ width: 1200, height: 675 }), null);
  assertEquals(discoverIssue(null) !== null, true);
});

Deno.test('Discover gate: portrait images are blocked', () => {
  assertEquals(discoverIssue({ width: 1300, height: 2000 }) !== null, true);
});

Deno.test('existing article on the same exam + topic counts as covered (no duplicate)', () => {
  assertEquals(matchesSibling('SSC GD', 'cutoff', 'SSC GD Cut Off 2025: Expected Marks', 'ssc-gd-cut-off'), true);
  assertEquals(matchesSibling('SSC GD', 'cutoff', 'SSC GD Syllabus 2026', 'ssc-gd-syllabus'), false);
  assertEquals(matchesSibling('SSC GD', 'syllabus', 'SSC CGL Syllabus', 'ssc-cgl-syllabus'), false);
});

Deno.test('year target: 2026-27 until October, then 2027-28 from November', () => {
  assertEquals(nextYearLabel(new Date('2026-06-01T00:00:00Z')), '2026-27');
  assertEquals(nextYearLabel(new Date('2026-11-08T00:00:00Z')), '2027');
});
