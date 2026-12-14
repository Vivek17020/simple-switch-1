import { assertEquals, assert } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { parseDraft, qualityIssues } from './cluster_quality.ts';

Deno.test('parseDraft splits meta and html', () => {
  const r = parseDraft('<<<META>>>\n{"title":"T"}\n<<<HTML>>>\n<h2>A</h2>');
  assertEquals(r?.meta.title, 'T');
  assertEquals(r?.html, '<h2>A</h2>');
});

Deno.test('tutorial without code fails the quality gate', () => {
  const html = '<h2>a</h2><h2>b</h2><h2>c</h2><h2>d</h2><pre class="mermaid">flowchart TD</pre>' + '<p>word </p>'.repeat(1300);
  const { issues } = qualityIssues(html, 'Tutorial');
  assert(issues.includes('No code example'));
});

Deno.test('featured images are rejected inside tech articles', () => {
  const { issues } = qualityIssues('<img src="x.jpg">', 'Explainer');
  assert(issues.includes('Contains an image tag'));
});

Deno.test('generic AI filler phrases fail the quality gate', () => {
  const { issues } = qualityIssues("<p>In today's fast-paced digital world, AI matters.</p>", 'Explainer');
  assert(issues.some((i) => i.startsWith('Filler phrases')));
});

Deno.test('articles without an official source link fail the quality gate', () => {
  const { issues } = qualityIssues('<p>Short answer.</p><a href="/article/x">x</a>', 'Explainer');
  assert(issues.includes('No official source link (docs, pricing page, GitHub repo)'));
  const ok = qualityIssues('<p>Short answer.</p><a href="https://docs.python.org">docs</a>', 'Explainer');
  assert(!ok.issues.includes('No official source link (docs, pricing page, GitHub repo)'));
});
