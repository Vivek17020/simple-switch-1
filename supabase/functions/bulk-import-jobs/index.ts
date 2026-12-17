import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.0';
import { corsHeaders } from '../_shared/cors.ts';

function slugify(s: string) {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 80);
}

const ALLOWED_JOB_TYPES = new Set(['Full-time','Part-time','Internship','Remote','Contract','Freelance']);
function mapExperience(seniority?: string): string {
  const s = (seniority || '').toLowerCase();
  if (s.includes('intern')) return '0-1';
  if (s.includes('entry')) return '0-1';
  if (s.includes('associate')) return '1-3';
  if (s.includes('mid') || s.includes('senior')) return '3-5';
  if (s.includes('director') || s.includes('executive')) return '5+';
  return 'Any';
}
function mapJobType(t?: string): string {
  if (t && ALLOWED_JOB_TYPES.has(t)) return t;
  const s = (t || '').toLowerCase();
  if (s.includes('part')) return 'Part-time';
  if (s.includes('intern')) return 'Internship';
  if (s.includes('contract') || s.includes('temporary')) return 'Contract';
  if (s.includes('freelance')) return 'Freelance';
  return 'Full-time';
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: corsHeaders });
  try {
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    );
    const body = await req.json();
    const items: any[] = Array.isArray(body) ? body : (body.jobs || []);
    const rows = [];
    const seen = new Set<string>();
    for (const j of items) {
      const title = j.title || j.jobTitle || '';
      const company = j.companyName || j.company || '';
      const jid = j.id || j.jobId || crypto.randomUUID();
      const slug = slugify(`${title}-${company}-${jid}`);
      if (!slug || seen.has(slug)) continue;
      seen.add(slug);
      const apply_url = j.applyUrl || j.jobUrl || j.link || '';
      if (!apply_url) continue;
      const rawDesc = j.descriptionHtml || j.descriptionText || j.jobDescription || '';
      const desc = rawDesc.slice(0, 8000);
      const shortSrc = j.descriptionText || j.jobDescription || '';
      const short = shortSrc.replace(/\s+/g, ' ').trim().slice(0, 240);
      const tags: string[] = [];
      if (j.jobFunction) tags.push(j.jobFunction);
      if (j.workType) tags.push(j.workType);
      if (j.sector) tags.push(j.sector);
      if (j.industries) String(j.industries).split(',').map((t: string) => t.trim()).filter(Boolean).forEach((t: string) => tags.push(t));
      let salary = j.salary || 'Not disclosed';
      if (!j.salary && Array.isArray(j.salaryInfo) && j.salaryInfo.length) {
        salary = String(j.salaryInfo[0]?.text || j.salaryInfo[0] || 'Not disclosed');
      }
      rows.push({
        slug,
        title,
        company,
        logo: j.companyLogo || '',
        location: j.location || 'Remote',
        salary,
        experience: mapExperience(j.seniorityLevel || j.experienceLevel),
        job_type: mapJobType(j.employmentType || j.contractType),
        description: desc,
        short_description: short,
        tags: Array.from(new Set(tags)),
        apply_url,
        source: 'LinkedIn',
        posted_at: j.postedAt || j.publishedAt || new Date().toISOString(),
        is_new: true,
        is_published: true,
        recommended_score: 0,
      });
    }
    // batch in chunks of 100
    let inserted = 0;
    for (let i = 0; i < rows.length; i += 100) {
      const chunk = rows.slice(i, i + 100);
      const { error, count } = await supabase
        .from('private_jobs')
        .upsert(chunk, { onConflict: 'slug', ignoreDuplicates: true, count: 'exact' });
      if (error) throw error;
      inserted += count ?? chunk.length;
    }
    return new Response(JSON.stringify({ ok: true, received: items.length, prepared: rows.length, inserted }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (e) {
    return new Response(JSON.stringify({ ok: false, error: String(e?.message || e) }), {
      status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});