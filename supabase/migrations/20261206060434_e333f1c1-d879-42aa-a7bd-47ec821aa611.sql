INSERT INTO public.affiliate_products
  (name, description, price, currency, image_url, affiliate_url, commission_rate, category_id, is_active)
VALUES
  ('Hostinger Web Hosting',
   'Affordable web hosting with a control panel beginners can handle. Useful if you are setting up a portfolio, a blog, or a practice project and want a low-cost place to put it online.',
   NULL, 'USD', NULL,
   'https://www.hostinger.com/in?REFERRALCODE=X6NVGHIDOIPD', NULL,
   'fcd14395-60fe-414d-8824-047e1436997f'::uuid, true),

  ('DigitalOcean Cloud Hosting',
   'Cloud servers for developers who want full control over their stack. Good for deploying your own apps, databases, or self-hosted tools once shared hosting starts to feel limiting.',
   NULL, 'USD', NULL,
   'https://m.do.co/c/3a836bbb3d72', NULL,
   'bccbe9ea-cc17-463c-8057-952275f5b018'::uuid, true),

  ('Udemy Online Courses',
   'A wide catalogue of self-paced courses on coding, design, and exam skills. Useful when you want one structured video course instead of scattered free tutorials.',
   NULL, 'USD', NULL,
   'https://trk.udemy.com/VO7Voa', NULL,
   '28268520-a8fd-46d7-9696-861fc4fa2308'::uuid, true);