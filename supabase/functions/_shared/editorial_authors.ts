/**
 * Owner-chosen editorial bylines for non-tech sections (E-E-A-T). Fixed data, no user input.
 * Names use an abbreviated surname and bios state field experience only: no degrees,
 * employers or year counts. Technology guides keep their own author (cluster_author.ts).
 */
export type EditorialAuthor = {
  email: string; username: string; full_name: string; job_title: string; bio: string;
  /** Top-level category slugs this author covers. */
  sections: string[];
};

export const EDITORIAL_AUTHORS: EditorialAuthor[] = [
  {
    email: 'aarav.mehta@thebulletinbriefs.in', username: 'aarav-m', full_name: 'Aarav M.',
    job_title: 'Policy & Governance Analyst',
    bio: 'Aarav M. has experience in Indian public policy, governance and civil services exam analysis.',
    sections: ['upscbriefs', 'politics'],
  },
  {
    email: 'vikram.n@thebulletinbriefs.in', username: 'vikram-n', full_name: 'Vikram N.',
    job_title: 'Defence Systems & Technology Analyst',
    bio: 'Vikram N. has experience in defence technology, aerospace systems and strategic affairs.',
    sections: ['defence'],
  },
];

export function editorialAuthorFor(section: string | null | undefined): EditorialAuthor | null {
  return EDITORIAL_AUTHORS.find((a) => !!section && a.sections.includes(section)) ?? null;
}

/**
 * Byline for a new article in a section: the section's editorial author when their
 * profile exists, otherwise the desk name passed in (drafting never fails on a missing profile).
 */
export async function resolveEditorialByline(
  sb: any, section: string, fallback: string,
): Promise<{ author: string; author_id: string | null }> {
  const persona = editorialAuthorFor(section);
  if (!persona) return { author: fallback, author_id: null };
  try {
    const { data } = await sb.from('profiles').select('id, full_name').eq('username', persona.username).maybeSingle();
    if (data?.id && data.full_name?.trim()) return { author: data.full_name.trim(), author_id: data.id };
  } catch { /* fall through to the desk name */ }
  return { author: fallback, author_id: null };
}

function password(): string {
  const b = crypto.getRandomValues(new Uint8Array(24));
  return btoa(String.fromCharCode(...b)).replace(/[^A-Za-z0-9]/g, 'x') + '!9a';
}

/**
 * Idempotent: creates a missing account and (re)writes its public profile.
 * Never reassigns articles and never returns a password (nobody signs in as these accounts).
 */
export async function seedEditorialAuthors(sb: any) {
  const { data: list, error: listError } = await sb.auth.admin.listUsers({ perPage: 1000 });
  if (listError) throw listError;
  const authors: { username: string; created: boolean }[] = [];
  for (const a of EDITORIAL_AUTHORS) {
    let user = list?.users?.find((x: any) => x.email === a.email);
    const created = !user;
    if (!user) {
      const { data, error } = await sb.auth.admin.createUser({
        email: a.email, password: password(), email_confirm: true, user_metadata: { full_name: a.full_name },
      });
      if (error) throw error;
      user = data.user;
    }
    const { error } = await sb.from('profiles').upsert({
      id: user.id, email: a.email, username: a.username, full_name: a.full_name,
      job_title: a.job_title, author_bio: a.bio, bio: a.bio,
    }, { onConflict: 'id' });
    if (error) throw error;
    authors.push({ username: a.username, created });
  }
  return { authors };
}
