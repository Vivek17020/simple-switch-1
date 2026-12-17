INSERT INTO public.knowledge_questions (
  id, exam_category_id, chapter_id, concept_id, subject,
  question_text, question_type, options_json, correct_answer, solution_markdown,
  difficulty, origin, status, verification_status, language,
  slug, canonical_url, seo_title, seo_description, is_indexable, published_at
) VALUES (
  '00000000-0000-4000-8000-0000000007a1',
  '612821e5-edfc-4d88-bfc7-11b6df185785',
  '8a9fd0a6-674a-4b6d-bff1-7edc36cc2610',
  'e81d3ea5-29d3-4783-9275-f399953686f2',
  'Physics',
  'A force of 10 N is applied perpendicular to a rod at a distance of 0.5 m from the pivot. What is the magnitude of the torque about the pivot?',
  'mcq',
  '{"A":"2.5 N m","B":"5 N m","C":"10 N m","D":"20 N m"}'::jsonb,
  'B',
  'Torque is $\tau = r F \sin\theta$. With $r = 0.5$ m, $F = 10$ N and $\theta = 90^\circ$, $\tau = 0.5 \times 10 = 5$ N m.',
  'Easy', 'source', 'published', 'verified', 'en',
  'torque-on-a-rod-test-fixture',
  'https://www.thebulletinbriefs.in/knowledge/questions/torque-on-a-rod-test-fixture',
  'Torque on a rod — JEE Main practice question',
  'Compute the torque produced by a 10 N perpendicular force acting 0.5 m from the pivot of a rod.',
  true, now()
);