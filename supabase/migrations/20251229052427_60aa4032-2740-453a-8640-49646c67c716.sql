-- Create profile for vivekghid@gmail.com user
INSERT INTO profiles (id, username, full_name, role, job_title, author_bio, email)
VALUES (
  '222f7648-5079-4761-92e9-987694b1defc',
  'vivekghid',
  'Vivek Ghid',
  'admin',
  'UPSC Content Expert',
  'Expert in UPSC content writing with deep knowledge of civil services examination preparation, current affairs analysis, and educational content creation.',
  'vivekghid@gmail.com'
)
ON CONFLICT (id) DO UPDATE SET
  username = EXCLUDED.username,
  full_name = EXCLUDED.full_name,
  role = EXCLUDED.role,
  job_title = EXCLUDED.job_title,
  author_bio = EXCLUDED.author_bio;