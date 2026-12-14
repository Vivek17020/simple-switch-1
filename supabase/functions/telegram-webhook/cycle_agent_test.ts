import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { bodyIssues, cycleRole, cycleStillRunning, cycleTargetYear, needsRollover } from './cycle_rules.ts';
import { cycleCommandYear, isCycleCallback } from './cycle_agent.ts';

const OLD = [
  '<h2>SSC MTS Cut Off 2026</h2>',
  '<p>The exam will be held in 2026. See the <a href="/article/ssc-mts-syllabus">SSC MTS syllabus</a> first.</p>',
  '<table><tr><th>Category</th><th>Cut Off 2026</th></tr><tr><td>UR</td><td>138.5</td></tr><tr><td>OBC</td><td>131.25</td></tr></table>',
  '<p>' + 'Candidates should plan their preparation early. '.repeat(12) + '</p>',
].join('');

const GOOD = [
  '<div class="geo-quick-answer"><p><strong>Quick answer:</strong> The SSC MTS 2027 cut off is expected after the exam; the 2026 marks below are the benchmark.</p></div>',
  '<h2>SSC MTS Cut Off 2027: What to Expect</h2>',
  '<p>The 2027 dates are to be announced; the previous exam was held in 2026. See the <a href="/article/ssc-mts-syllabus">SSC MTS syllabus</a> first.</p>',
  '<table><tr><th>Category</th><th>Cut Off 2026</th></tr><tr><td>UR</td><td>138.5</td></tr><tr><td>OBC</td><td>131.25</td></tr></table>',
  '<p>' + 'Candidates should plan their preparation early. '.repeat(12) + '</p>',
].join('');

Deno.test('target cycle switches to next year from November', () => {
  assertEquals(cycleTargetYear(new Date('2026-12-08T03:00:00Z')), 2027);
  assertEquals(cycleTargetYear(new Date('2026-10-31T23:00:00Z')), 2026);
  assertEquals(cycleTargetYear(new Date('2027-03-01T00:00:00Z')), 2027);
});

Deno.test('previous-year papers, answer keys, results and admit cards keep their year', () => {
  assertEquals(cycleRole('SSC GD Previous Year Papers 2026: Free PDF Download', 'ssc-gd-previous-year-papers-2026'), 'archive');
  assertEquals(cycleRole('SSC CHSL Tier 1 Result 2025 Soon'), 'archive');
  assertEquals(cycleRole('SSC GD Answer Key 2026'), 'archive');
  assertEquals(cycleRole('RRB NTPC Admit Card 2026'), 'archive');
  assertEquals(needsRollover('SSC GD Question Paper 2026 PDF', null, 'ssc-gd-question-paper', 2027), false);
});

Deno.test('forward-looking exam pages with the finished year are queued', () => {
  assertEquals(cycleRole('SSC MTS Cut Off 2026: Expected Scores and Previous Year Trends'), 'forward');
  assertEquals(needsRollover('SSC CHSL Syllabus 2026: Complete Guide', 'SSC CHSL Syllabus 2026', 'ssc-chsl-syllabus', 2027), true);
  assertEquals(needsRollover('SSC MTS Exam Pattern: Latest Updates', 'SSC MTS Exam Pattern 2026', 'ssc-mts-exam-pattern', 2027), true);
});

Deno.test('articles already on the target cycle or without a year are left alone', () => {
  assertEquals(needsRollover('SSC CHSL Syllabus 2027', 'SSC CHSL Syllabus 2027 & Pattern', 'ssc-chsl-syllabus', 2027), false);
  assertEquals(needsRollover('SSC GD Salary and Allowances', null, 'ssc-gd-salary', 2027), false);
});

Deno.test('an article waits while its exam still has a stage coming up', () => {
  const now = new Date('2026-12-08T00:00:00Z');
  assertEquals(cycleStillRunning([{ label: 'Tier 2 Exam', event_date: '2026-12-20' }], now)?.label, 'Tier 2 Exam');
  assertEquals(cycleStillRunning([{ label: 'Tier 2 Exam', event_date: '2026-11-20' }], now), null);
  assertEquals(cycleStillRunning([{ label: 'Application start', event_date: '2026-12-20' }], now), null);
  assertEquals(cycleStillRunning([{ label: 'Result', event_date: '2027-08-01' }], now), null);
});

Deno.test('an exam of the finished year with no fixed date still holds its articles', () => {
  const now = new Date('2026-12-08T00:00:00Z');
  assertEquals(cycleStillRunning([{ label: 'SSC MTS 2026 Exam', event_date: null, status: 'awaited' }], now, 2027)?.label, 'SSC MTS 2026 Exam');
  assertEquals(cycleStillRunning([{ label: 'SSC CGL 2026 Tier II Exam', event_date: null, status: 'upcoming' }], now, 2027)?.label, 'SSC CGL 2026 Tier II Exam');
  assertEquals(cycleStillRunning([{ label: 'SSC CGL 2026 Tier I Exam', event_date: null, status: 'completed' }], now, 2027), null);
  assertEquals(cycleStillRunning([{ label: 'Tier II Exam', event_date: null, status: 'upcoming' }], now, 2027), null);
});

Deno.test('a next-year exam never holds articles back from the next year', () => {
  const now = new Date('2026-12-08T00:00:00Z');
  assertEquals(cycleStillRunning([{ label: 'SSC GD Constable 2027 Exam', event_date: null, status: 'tentative' }], now, 2027), null);
  assertEquals(cycleStillRunning([{ label: 'SSC GD Constable 2027 Exam', event_date: '2027-01-15' }], now, 2027), null);
  assertEquals(cycleStillRunning([{ label: 'SSC CHSL 2026 Tier I Exam', event_date: '2026-12-31', status: 'ongoing' }], now, 2027)?.event_date, '2026-12-31');
});

Deno.test('a careful rollover that keeps tables, figures and links passes', () => {
  assertEquals(bodyIssues(OLD, GOOD, 2027), []);
});

Deno.test('changing a previous-cycle cut-off figure blocks the body', () => {
  const bad = GOOD.replace('138.5', '140.5');
  assertEquals(bodyIssues(OLD, bad, 2027).length > 0, true);
});

Deno.test('year-swapping a benchmark table blocks the body', () => {
  const bad = GOOD.replace('Cut Off 2026</th>', 'Cut Off 2027</th>');
  assertEquals(bodyIssues(OLD, bad, 2027).some((i) => i.includes('table row')), true);
});

Deno.test('inventing a new date or figure blocks the body', () => {
  const bad = GOOD.replace('are to be announced', 'start on 14 March with 11000 vacancies');
  assertEquals(bodyIssues(OLD, bad, 2027).some((i) => i.includes('new figures')), true);
});

Deno.test('touching an editor-placed link blocks the body', () => {
  const bad = GOOD.replace('>SSC MTS syllabus<', '>SSC MTS syllabus 2027<');
  assertEquals(bodyIssues(OLD, bad, 2027).some((i) => i.includes('internal links')), true);
  const added = GOOD.replace('</h2>', '</h2><p><a href="/article/other">Other</a></p>');
  assertEquals(bodyIssues(OLD, added, 2027).some((i) => i.includes('internal links')), true);
});

Deno.test('a blind 2026 to 2027 swap that drops the benchmark year blocks the body', () => {
  assertEquals(bodyIssues(OLD, OLD.replaceAll('2026', '2027'), 2027).length > 0, true);
});

Deno.test('a shortened article blocks the body', () => {
  const bad = GOOD.replace('Candidates should plan their preparation early. '.repeat(12), 'Plan early.');
  assertEquals(bodyIssues(OLD, bad, 2027).some((i) => i.includes('shortened')), true);
});

Deno.test('cycle commands and buttons are recognised', () => {
  assertEquals(cycleCommandYear('/cycle2027'), 2027);
  assertEquals(cycleCommandYear('/cycle'), null);
  assertEquals(cycleCommandYear('/cycle_next'), undefined);
  assertEquals(isCycleCallback('cya:abc'), true);
  assertEquals(isCycleCallback('ctr:abc'), false);
  assertEquals(isCycleCallback('cl' + 'pub:abc'), false);
});
