-- Re-point children of duplicates to canonical concepts
UPDATE public.knowledge_concepts SET parent_id = '5dee8a95-d3bb-41e4-9bbd-db1e6ff06efa'
WHERE parent_id IN ('d05cba2b-0280-4b25-9ac6-b3464d383450','48e30f70-2ca8-4aa4-8fb6-16c846cc7298','0babd603-1914-4c35-bf35-dc8183efbea8');
UPDATE public.knowledge_concepts SET parent_id = 'bda4f09f-9d7a-4040-a14d-625b84a626f1' WHERE parent_id = 'a5d7401b-28a5-48ac-bb8b-3d10bad8d56d';
UPDATE public.knowledge_concepts SET parent_id = 'd8375f79-378a-4436-99a7-cf8a2dea42b4' WHERE parent_id IN ('78a0b9af-1aba-4aa0-a273-f34425b4b1b9','03e65bd5-3a6c-4295-8f7b-71d3d86b03ef');
UPDATE public.knowledge_concepts SET parent_id = '97c7d5ca-a53c-4f08-b3ec-4d5cad455345' WHERE parent_id = 'd1a6cf0b-d1a4-465b-8321-88900e52a4fd';

UPDATE public.knowledge_questions SET concept_id = '5dee8a95-d3bb-41e4-9bbd-db1e6ff06efa'
WHERE concept_id IN ('d05cba2b-0280-4b25-9ac6-b3464d383450','48e30f70-2ca8-4aa4-8fb6-16c846cc7298','0babd603-1914-4c35-bf35-dc8183efbea8');
UPDATE public.knowledge_questions SET concept_id = 'bda4f09f-9d7a-4040-a14d-625b84a626f1' WHERE concept_id = 'a5d7401b-28a5-48ac-bb8b-3d10bad8d56d';
UPDATE public.knowledge_questions SET concept_id = 'd8375f79-378a-4436-99a7-cf8a2dea42b4' WHERE concept_id IN ('78a0b9af-1aba-4aa0-a273-f34425b4b1b9','03e65bd5-3a6c-4295-8f7b-71d3d86b03ef');
UPDATE public.knowledge_questions SET concept_id = '97c7d5ca-a53c-4f08-b3ec-4d5cad455345' WHERE concept_id = 'd1a6cf0b-d1a4-465b-8321-88900e52a4fd';

DELETE FROM public.knowledge_concepts WHERE id IN (
  'd05cba2b-0280-4b25-9ac6-b3464d383450',
  '48e30f70-2ca8-4aa4-8fb6-16c846cc7298',
  '0babd603-1914-4c35-bf35-dc8183efbea8',
  'a5d7401b-28a5-48ac-bb8b-3d10bad8d56d',
  '78a0b9af-1aba-4aa0-a273-f34425b4b1b9',
  '03e65bd5-3a6c-4295-8f7b-71d3d86b03ef',
  'd1a6cf0b-d1a4-465b-8321-88900e52a4fd'
);