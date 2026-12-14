
CREATE TABLE public.courses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  slug text NOT NULL UNIQUE,
  provider text,
  start_date date,
  mode text NOT NULL DEFAULT 'LIVE',
  rating numeric(2,1) DEFAULT 0,
  url text NOT NULL,
  category text NOT NULL DEFAULT 'general',
  is_active boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT ON public.courses TO anon;
GRANT SELECT ON public.courses TO authenticated;
GRANT ALL ON public.courses TO service_role;

ALTER TABLE public.courses ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can view active courses"
  ON public.courses FOR SELECT
  USING (is_active = true);

CREATE POLICY "Admins can manage courses"
  ON public.courses FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

CREATE TRIGGER update_courses_updated_at
  BEFORE UPDATE ON public.courses
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

INSERT INTO public.courses (title, slug, provider, start_date, mode, rating, url, category, sort_order) VALUES
  ('MERN Full Stack Development', 'mern-full-stack', 'Bulletin Academy', CURRENT_DATE + 7, 'LIVE', 4.7, '/tools', 'fullstack', 1),
  ('DevOps Engineer Bootcamp', 'devops-bootcamp', 'Bulletin Academy', CURRENT_DATE + 14, 'LIVE', 4.7, '/tools', 'devops', 2),
  ('System Design Masterclass', 'system-design', 'Bulletin Academy', CURRENT_DATE + 14, 'LIVE', 5.0, '/tools', 'system-design', 3),
  ('Web3 & Blockchain Fundamentals', 'web3-fundamentals', 'Web3ForIndia', CURRENT_DATE + 5, 'LIVE', 4.8, '/web3forindia', 'web3', 4),
  ('Solidity Smart Contracts', 'solidity-smart-contracts', 'Web3ForIndia', CURRENT_DATE + 10, 'LIVE', 4.9, '/web3forindia', 'web3', 5),
  ('Python for Data Science', 'python-data-science', 'Bulletin Academy', CURRENT_DATE + 21, 'LIVE', 4.6, '/tools', 'data-science', 6);
