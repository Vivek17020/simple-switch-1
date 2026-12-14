/** Expert author personas for Technology hubs (E-E-A-T bylines). Fixed data, no user input. */
export type Expert = {
  email: string; username: string; full_name: string; job_title: string; bio: string;
  slugs: string[]; reviewer: string;
};

export const EXPERTS: Expert[] = [
  {
    email: 'aarav.mehta@thebulletinbriefs.in', username: 'aarav-mehta', full_name: 'Dr. Aarav Mehta',
    job_title: 'Principal AI Research Scientist',
    bio: 'Dr. Aarav Mehta has 12+ years of experience building language and vision models for enterprise products. He holds a Ph.D. in Computer Science and writes about generative AI, LLM fine-tuning and prompt engineering with production-tested examples.',
    slugs: ['ai', 'technology'], reviewer: 'Priya Ramanathan',
  },
  {
    email: 'priya.ramanathan@thebulletinbriefs.in', username: 'priya-ramanathan', full_name: 'Priya Ramanathan',
    job_title: 'Lead Machine Learning & MLOps Architect',
    bio: 'Priya Ramanathan has spent 10+ years shipping machine learning systems to production, from feature pipelines to model monitoring. She explains ML math, PyTorch workflows and deployment patterns in clear, hands-on guides.',
    slugs: ['machine-learning'], reviewer: 'Dr. Aarav Mehta',
  },
  {
    email: 'kunal.deshmukh@thebulletinbriefs.in', username: 'kunal-deshmukh', full_name: 'Kunal Deshmukh',
    job_title: 'Staff Cloud Infrastructure Architect (AWS, CKA)',
    bio: 'Kunal Deshmukh is a certified AWS Solutions Architect and Kubernetes Administrator with 11+ years designing cloud platforms. He covers Kubernetes, Terraform, CI/CD and cloud AI infrastructure.',
    slugs: ['cloud-ai'], reviewer: 'Ananya Sen',
  },
  {
    email: 'ananya.sen@thebulletinbriefs.in', username: 'ananya-sen', full_name: 'Ananya Sen',
    job_title: 'Principal Platform & Automation Engineer',
    bio: 'Ananya Sen has 9+ years building developer platforms, workflow automation and distributed services in fintech. She writes practical guides on Python, APIs, automation tools and developer productivity.',
    slugs: ['automation-dev'], reviewer: 'Kunal Deshmukh',
  },
  {
    email: 'vikram.nair@thebulletinbriefs.in', username: 'vikram-nair', full_name: 'Vikramaditya Nair',
    job_title: 'Senior Embedded Systems & Edge AI Engineer',
    bio: 'Vikramaditya Nair has 9+ years of experience in embedded systems, robotics and sensor networks. He writes about IoT, edge AI, TinyML, MQTT and emerging hardware with tested device setups.',
    slugs: ['iot-edge', 'emerging-tech'], reviewer: 'Kunal Deshmukh',
  },
  {
    email: 'devika.sundaram@thebulletinbriefs.in', username: 'devika-sundaram', full_name: 'Devika Sundaram, CISSP',
    job_title: 'Information Security Architect (CISSP)',
    bio: 'Devika Sundaram is a CISSP-certified security architect with 10+ years in application security, cryptography and threat modelling. She covers cybersecurity, zero-trust design and blockchain security.',
    slugs: ['cybersecurity', 'web3forindia'], reviewer: 'Ananya Sen',
  },
];

export function expertFor(slug: string | null | undefined): Expert {
  return EXPERTS.find((e) => slug && e.slugs.includes(slug)) ?? EXPERTS[0];
}

function password(): string {
  const b = crypto.getRandomValues(new Uint8Array(15));
  return btoa(String.fromCharCode(...b)).replace(/[^A-Za-z0-9]/g, 'x') + '!9a';
}

/** Idempotent: creates missing accounts, (re)writes profiles, reassigns Technology articles. */
export async function seedExperts(sb: any) {
  const created: { email: string; password: string }[] = [];
  const { data: list } = await sb.auth.admin.listUsers({ perPage: 1000 });
  const ids: Record<string, string> = {};
  for (const e of EXPERTS) {
    let u = list?.users?.find((x: any) => x.email === e.email);
    if (!u) {
      const pw = password();
      const { data, error } = await sb.auth.admin.createUser({
        email: e.email, password: pw, email_confirm: true, user_metadata: { full_name: e.full_name },
      });
      if (error) throw error;
      u = data.user; created.push({ email: e.email, password: pw });
    }
    ids[e.email] = u.id;
    const { error: pe } = await sb.from('profiles').upsert({
      id: u.id, email: e.email, username: e.username, full_name: e.full_name,
      job_title: e.job_title, author_bio: e.bio, bio: e.bio, role: 'author',
    }, { onConflict: 'id' });
    if (pe) throw pe;
  }

  // Reassign Technology articles to the matching expert.
  const { data: cats } = await sb.from('categories').select('id, slug, parent_id');
  const bySlug = new Map((cats ?? []).map((c: any) => [c.id, c]));
  let reassigned = 0;
  for (const e of EXPERTS) {
    const catIds = (cats ?? []).filter((c: any) => e.slugs.includes(c.slug)).map((c: any) => c.id);
    if (!catIds.length) continue;
    const { data, error } = await sb.from('articles')
      .update({ author_id: ids[e.email], author: e.full_name })
      .in('category_id', catIds).select('id');
    if (error) throw error;
    reassigned += data?.length ?? 0;
  }
  void bySlug;
  return { created, reassigned };
}
