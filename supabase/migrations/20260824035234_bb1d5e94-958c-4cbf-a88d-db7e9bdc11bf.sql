
CREATE EXTENSION IF NOT EXISTS vector;

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS selected_exam text NOT NULL DEFAULT 'JEE Main',
  ADD COLUMN IF NOT EXISTS daily_free_queries_used integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS free_queries_reset_on date NOT NULL DEFAULT CURRENT_DATE,
  ADD COLUMN IF NOT EXISTS is_premium boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS bonus_ai_credits integer NOT NULL DEFAULT 0;

CREATE TABLE public.exam_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  slug text NOT NULL UNIQUE,
  description text,
  icon text,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.exam_categories TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.exam_categories TO authenticated;
GRANT ALL ON public.exam_categories TO service_role;
ALTER TABLE public.exam_categories ENABLE ROW LEVEL SECURITY;
CREATE POLICY "exam_categories public read" ON public.exam_categories FOR SELECT USING (true);
CREATE POLICY "exam_categories admin write" ON public.exam_categories FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE TABLE public.chapters_and_topics (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  category_id uuid NOT NULL REFERENCES public.exam_categories(id) ON DELETE CASCADE,
  subject text NOT NULL,
  title text NOT NULL,
  slug text NOT NULL,
  summary text,
  notes_markdown text,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (category_id, slug)
);
GRANT SELECT ON public.chapters_and_topics TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.chapters_and_topics TO authenticated;
GRANT ALL ON public.chapters_and_topics TO service_role;
ALTER TABLE public.chapters_and_topics ENABLE ROW LEVEL SECURITY;
CREATE POLICY "chapters public read" ON public.chapters_and_topics FOR SELECT USING (true);
CREATE POLICY "chapters admin write" ON public.chapters_and_topics FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE TABLE public.pyq_questions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  chapter_id uuid NOT NULL REFERENCES public.chapters_and_topics(id) ON DELETE CASCADE,
  question_latex text NOT NULL,
  options_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  correct_option text NOT NULL,
  solution_latex text,
  exam_year integer,
  difficulty text NOT NULL DEFAULT 'Medium',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.pyq_questions TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.pyq_questions TO authenticated;
GRANT ALL ON public.pyq_questions TO service_role;
ALTER TABLE public.pyq_questions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "pyq public read" ON public.pyq_questions FOR SELECT USING (true);
CREATE POLICY "pyq admin write" ON public.pyq_questions FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE TABLE public.document_embeddings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  chapter_id uuid REFERENCES public.chapters_and_topics(id) ON DELETE CASCADE,
  user_id uuid,
  source_label text,
  content_chunk text NOT NULL,
  embedding vector(1536),
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.document_embeddings TO service_role;
ALTER TABLE public.document_embeddings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "embeddings service only" ON public.document_embeddings FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE TABLE public.semantic_cache (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  query_text text NOT NULL,
  response_text text NOT NULL,
  sources jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX semantic_cache_query_idx ON public.semantic_cache (lower(query_text));
GRANT ALL ON public.semantic_cache TO service_role;
ALTER TABLE public.semantic_cache ENABLE ROW LEVEL SECURITY;
CREATE POLICY "cache service only" ON public.semantic_cache FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE TABLE public.ai_query_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  question text NOT NULL,
  answer text,
  chapter_id uuid REFERENCES public.chapters_and_topics(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.ai_query_log TO authenticated;
GRANT ALL ON public.ai_query_log TO service_role;
ALTER TABLE public.ai_query_log ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own ai log read" ON public.ai_query_log FOR SELECT TO authenticated USING (user_id = auth.uid());

CREATE TABLE public.user_pdf_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  file_name text NOT NULL,
  storage_path text NOT NULL,
  file_size integer,
  status text NOT NULL DEFAULT 'uploaded',
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.user_pdf_documents TO authenticated;
GRANT ALL ON public.user_pdf_documents TO service_role;
ALTER TABLE public.user_pdf_documents ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own pdfs" ON public.user_pdf_documents FOR ALL TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

CREATE TABLE public.pyq_bookmarks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  question_id uuid NOT NULL REFERENCES public.pyq_questions(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, question_id)
);
GRANT SELECT, INSERT, DELETE ON public.pyq_bookmarks TO authenticated;
GRANT ALL ON public.pyq_bookmarks TO service_role;
ALTER TABLE public.pyq_bookmarks ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own bookmarks" ON public.pyq_bookmarks FOR ALL TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

CREATE OR REPLACE FUNCTION public.match_chapter_chunks(query_embedding vector(1536), match_count integer DEFAULT 5, filter_user uuid DEFAULT NULL)
RETURNS TABLE(content_chunk text, source_label text, similarity float)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT d.content_chunk, d.source_label, 1 - (d.embedding <=> query_embedding) AS similarity
  FROM public.document_embeddings d
  WHERE d.embedding IS NOT NULL
    AND (d.user_id IS NULL OR d.user_id = filter_user)
  ORDER BY d.embedding <=> query_embedding
  LIMIT match_count;
$$;

CREATE TRIGGER exam_categories_updated_at BEFORE UPDATE ON public.exam_categories FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER chapters_updated_at BEFORE UPDATE ON public.chapters_and_topics FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER pyq_updated_at BEFORE UPDATE ON public.pyq_questions FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

INSERT INTO public.exam_categories (name, slug, description, sort_order) VALUES
  ('JEE Main', 'jee-main', 'JEE Main previous year questions, formula sheets and AI doubt solving.', 1),
  ('JEE Advanced', 'jee-advanced', 'JEE Advanced PYQs and concept notes.', 2),
  ('NEET', 'neet', 'NEET Physics, Chemistry and Biology PYQs and notes.', 3),
  ('MHT CET', 'mht-cet', 'MHT CET PCM/PCB formula sheets and previous year questions.', 4),
  ('UPSC CSAT', 'upsc-csat', 'UPSC CSAT aptitude and reasoning practice.', 5),
  ('SSC CGL', 'ssc-cgl', 'SSC CGL quantitative aptitude, reasoning and English practice.', 6),
  ('DSA / Placement Prep', 'dsa-placement', 'Data Structures, Algorithms, Machine Learning and Deep Learning placement prep.', 7);

INSERT INTO public.chapters_and_topics (category_id, subject, title, slug, summary, sort_order, notes_markdown)
SELECT id, 'Physics', 'Rotational Motion', 'rotational-motion',
  'Complete JEE Main rotational motion formula sheet: moment of inertia, torque, angular momentum and rolling.', 1,
$md$## Rotational Motion — Formula Sheet (JEE Main)

### 1. Angular kinematics
$\omega = \omega_0 + \alpha t$

$\theta = \omega_0 t + \tfrac{1}{2}\alpha t^2$

$\omega^2 = \omega_0^2 + 2\alpha\theta$

### 2. Moment of inertia
$I = \sum m_i r_i^2 = \int r^2\, dm$

| Body (axis) | $I$ |
|---|---|
| Ring (central) | $MR^2$ |
| Disc (central) | $\tfrac{1}{2}MR^2$ |
| Solid sphere (diameter) | $\tfrac{2}{5}MR^2$ |
| Hollow sphere (diameter) | $\tfrac{2}{3}MR^2$ |
| Rod (centre, perpendicular) | $\tfrac{1}{12}ML^2$ |

**Parallel axis:** $I = I_{cm} + Md^2$

**Perpendicular axis (lamina):** $I_z = I_x + I_y$

### 3. Torque and angular momentum
$\vec{\tau} = \vec{r}\times\vec{F} = I\vec{\alpha}$

$\vec{L} = I\vec{\omega}, \qquad \vec{\tau} = \dfrac{d\vec{L}}{dt}$

Conservation: if $\tau_{ext}=0$ then $I_1\omega_1 = I_2\omega_2$.

### 4. Rolling without slipping
$v_{cm} = \omega R$

$KE = \tfrac{1}{2}Mv_{cm}^2 + \tfrac{1}{2}I\omega^2 = \tfrac{1}{2}Mv_{cm}^2\left(1+\dfrac{k^2}{R^2}\right)$

Acceleration on an incline: $a = \dfrac{g\sin\theta}{1 + \dfrac{k^2}{R^2}}$

### 5. Exam tips
- Most JEE Main questions come from **rolling on an incline**, **parallel axis theorem** and **angular momentum conservation**.
- Memorise $k^2/R^2$: ring $1$, disc $0.5$, solid sphere $0.4$, hollow sphere $0.667$.
$md$
FROM public.exam_categories WHERE slug = 'jee-main';

INSERT INTO public.chapters_and_topics (category_id, subject, title, slug, summary, sort_order, notes_markdown)
SELECT id, 'Mathematics', 'Integration', 'integration',
  'MHT CET integration formula sheet: standard integrals, substitution, by parts and definite integral properties.', 1,
$md$## Integration — Formula Sheet (MHT CET Mathematics)

### 1. Standard integrals
$\int x^n dx = \dfrac{x^{n+1}}{n+1} + C,\ n \neq -1$

$\int \dfrac{1}{x} dx = \ln|x| + C$

$\int e^x dx = e^x + C \qquad \int a^x dx = \dfrac{a^x}{\ln a} + C$

$\int \sin x\, dx = -\cos x + C \qquad \int \cos x\, dx = \sin x + C$

$\int \sec^2 x\, dx = \tan x + C$

### 2. Special forms
$\int \dfrac{dx}{a^2 + x^2} = \dfrac{1}{a}\tan^{-1}\dfrac{x}{a} + C$

$\int \dfrac{dx}{\sqrt{a^2 - x^2}} = \sin^{-1}\dfrac{x}{a} + C$

$\int \dfrac{dx}{x^2 - a^2} = \dfrac{1}{2a}\ln\left|\dfrac{x-a}{x+a}\right| + C$

### 3. Integration by parts
$\int u\,v\,dx = u\int v\,dx - \int\left(\dfrac{du}{dx}\int v\,dx\right)dx$

Order of $u$: **ILATE** (Inverse, Log, Algebraic, Trig, Exponential).

$\int e^x\left(f(x) + f'(x)\right)dx = e^x f(x) + C$

### 4. Definite integral properties
$\int_a^b f(x)dx = \int_a^b f(a+b-x)dx$

$\int_{-a}^{a} f(x)dx = 2\int_0^a f(x)dx$ for even $f$, $0$ for odd $f$.

### 5. Exam tips
- MHT CET repeats **king's property** and **$e^x(f+f')$** questions almost every year.
- Always check for an odd/even symmetry shortcut before integrating.
$md$
FROM public.exam_categories WHERE slug = 'mht-cet';

INSERT INTO public.pyq_questions (chapter_id, question_latex, options_json, correct_option, solution_latex, exam_year, difficulty)
SELECT c.id,
  'A solid sphere of mass $M$ and radius $R$ rolls without slipping down an incline of angle $30^\circ$. What is the acceleration of its centre of mass? (Take $g = 10\ \mathrm{m/s^2}$)',
  '{"A": "$2.50\\ \\mathrm{m/s^2}$", "B": "$3.57\\ \\mathrm{m/s^2}$", "C": "$5.00\\ \\mathrm{m/s^2}$", "D": "$6.67\\ \\mathrm{m/s^2}$"}'::jsonb,
  'B',
  E'**Step 1.** For rolling without slipping, $a = \\dfrac{g\\sin\\theta}{1 + k^2/R^2}$.\n\n**Step 2.** For a solid sphere $I = \\tfrac{2}{5}MR^2$, so $k^2/R^2 = 0.4$.\n\n**Step 3.** $a = \\dfrac{10 \\times 0.5}{1.4} = 3.57\\ \\mathrm{m/s^2}$.\n\nHence option **B**.',
  2023, 'Medium'
FROM public.chapters_and_topics c JOIN public.exam_categories e ON e.id = c.category_id
WHERE e.slug = 'jee-main' AND c.slug = 'rotational-motion';

INSERT INTO public.pyq_questions (chapter_id, question_latex, options_json, correct_option, solution_latex, exam_year, difficulty)
SELECT c.id,
  'A dancer spins with angular velocity $\omega$ and moment of inertia $I$. She pulls her arms in, reducing her moment of inertia to $I/4$. Her new angular velocity is:',
  '{"A": "$\\omega/4$", "B": "$\\omega/2$", "C": "$2\\omega$", "D": "$4\\omega$"}'::jsonb,
  'D',
  E'**Step 1.** No external torque acts about the spin axis, so angular momentum is conserved: $I_1\\omega_1 = I_2\\omega_2$.\n\n**Step 2.** $I\\omega = \\dfrac{I}{4}\\omega_2 \\Rightarrow \\omega_2 = 4\\omega$.\n\nHence option **D**. Note that kinetic energy increases — the dancer does work pulling her arms in.',
  2022, 'Easy'
FROM public.chapters_and_topics c JOIN public.exam_categories e ON e.id = c.category_id
WHERE e.slug = 'jee-main' AND c.slug = 'rotational-motion';

INSERT INTO public.pyq_questions (chapter_id, question_latex, options_json, correct_option, solution_latex, exam_year, difficulty)
SELECT c.id,
  'Evaluate $\displaystyle\int_0^{\pi/2} \frac{\sin x}{\sin x + \cos x}\,dx$',
  '{"A": "$\\dfrac{\\pi}{2}$", "B": "$\\dfrac{\\pi}{4}$", "C": "$\\dfrac{\\pi}{3}$", "D": "$1$"}'::jsonb,
  'B',
  E'**Step 1.** Let $I = \\int_0^{\\pi/2}\\dfrac{\\sin x}{\\sin x+\\cos x}dx$.\n\n**Step 2.** Apply king''s property $\\int_0^a f(x)dx = \\int_0^a f(a-x)dx$: $I = \\int_0^{\\pi/2}\\dfrac{\\cos x}{\\cos x+\\sin x}dx$.\n\n**Step 3.** Adding the two forms: $2I = \\int_0^{\\pi/2} 1\\,dx = \\dfrac{\\pi}{2}$.\n\n**Step 4.** $I = \\dfrac{\\pi}{4}$. Hence option **B**.',
  2023, 'Medium'
FROM public.chapters_and_topics c JOIN public.exam_categories e ON e.id = c.category_id
WHERE e.slug = 'mht-cet' AND c.slug = 'integration';

INSERT INTO public.pyq_questions (chapter_id, question_latex, options_json, correct_option, solution_latex, exam_year, difficulty)
SELECT c.id,
  'Evaluate $\displaystyle\int e^x\left(\frac{1}{x} - \frac{1}{x^2}\right)dx$',
  '{"A": "$\\dfrac{e^x}{x} + C$", "B": "$-\\dfrac{e^x}{x} + C$", "C": "$e^x\\ln x + C$", "D": "$\\dfrac{e^x}{x^2} + C$"}'::jsonb,
  'A',
  E'**Step 1.** Use the standard result $\\int e^x\\left(f(x) + f''(x)\\right)dx = e^x f(x) + C$.\n\n**Step 2.** Take $f(x) = \\dfrac{1}{x}$, then $f''(x) = -\\dfrac{1}{x^2}$, which matches the integrand exactly.\n\n**Step 3.** Therefore the integral is $\\dfrac{e^x}{x} + C$. Hence option **A**.',
  2021, 'Easy'
FROM public.chapters_and_topics c JOIN public.exam_categories e ON e.id = c.category_id
WHERE e.slug = 'mht-cet' AND c.slug = 'integration';

CREATE POLICY "student notes own read" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'student-notes' AND auth.uid()::text = (storage.foldername(name))[1]);
CREATE POLICY "student notes own insert" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'student-notes' AND auth.uid()::text = (storage.foldername(name))[1]);
CREATE POLICY "student notes own delete" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'student-notes' AND auth.uid()::text = (storage.foldername(name))[1]);
