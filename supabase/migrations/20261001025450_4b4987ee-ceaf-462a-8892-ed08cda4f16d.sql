INSERT INTO public.categories (name, slug, description, parent_id)
SELECT 'UPSC Economy', 'upsc-economy', 'UPSC Economy, infrastructure and energy briefs (GS-3)', '2362daf6-738c-4dc5-a1cd-16c1345ad418'
WHERE NOT EXISTS (SELECT 1 FROM public.categories WHERE slug = 'upsc-economy');