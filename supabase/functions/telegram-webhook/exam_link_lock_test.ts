import { assert, assertFalse } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { sameInternalLinks } from './exam_link_lock.ts';

const original = '<p>See <a href="https://www.thebulletinbriefs.in/article/ssc-gd-syllabus">SSC GD Syllabus</a> and <a href="http://ssc.gov.in">ssc.gov.in</a>.</p>';

Deno.test('exam article: rewording text but keeping links is allowed', () => {
  assert(sameInternalLinks(original, '<h2>What is new?</h2><p>Read <a href="https://www.thebulletinbriefs.in/article/ssc-gd-syllabus">SSC GD Syllabus</a> now.</p>'));
});

Deno.test('exam article: adding an internal link is blocked', () => {
  assertFalse(sameInternalLinks(original, original + '<p><a href="/article/other">Other</a></p>'));
});

Deno.test('exam article: removing an internal link is blocked', () => {
  assertFalse(sameInternalLinks(original, '<p>See SSC GD Syllabus.</p>'));
});

Deno.test('exam article: changing anchor text is blocked', () => {
  assertFalse(sameInternalLinks(original, '<p><a href="https://www.thebulletinbriefs.in/article/ssc-gd-syllabus">Syllabus</a></p>'));
});
