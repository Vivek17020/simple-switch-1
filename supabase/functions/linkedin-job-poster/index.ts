import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const SITE_BASE = "https://www.thebulletinbriefs.in";
const GATEWAY = "https://connector-gateway.lovable.dev/linkedin";

const HASHTAG_BUCKETS = {
  general: ["#hiring", "#jobs", "#careers", "#jobsearch", "#opportunities", "#nowhiring", "#joboftheday", "#jobalert"],
  india: ["#jobsinindia", "#indiahiring", "#hiringinindia", "#indianjobs"],
  tech: ["#techjobs", "#softwareengineering", "#developers", "#remotework", "#engineeringjobs", "#itjobs"],
  fresher: ["#freshers", "#entrylevel", "#campushiring", "#graduatejobs"],
  senior: ["#leadership", "#seniorhiring", "#management"],
  remote: ["#remotejobs", "#workfromhome", "#remotefirst"],
};

function pick<T>(arr: T[], n: number): T[] {
  const copy = [...arr];
  const out: T[] = [];
  while (out.length < n && copy.length) {
    out.push(copy.splice(Math.floor(Math.random() * copy.length), 1)[0]);
  }
  return out;
}

function buildHashtags(job: any): string[] {
  const tags: string[] = [];
  tags.push(...pick(HASHTAG_BUCKETS.general, 2));
  tags.push(...pick(HASHTAG_BUCKETS.india, 1));

  const titleLower = (job.title || "").toLowerCase();
  const isTech = /(developer|engineer|software|frontend|backend|fullstack|data|devops|cloud|sre|qa)/.test(titleLower);
  if (isTech) tags.push(...pick(HASHTAG_BUCKETS.tech, 2));

  const exp = (job.experience || "").toLowerCase();
  if (/0|fresher|entry/.test(exp)) tags.push(...pick(HASHTAG_BUCKETS.fresher, 1));
  else if (/8\+|senior|10\+/.test(exp)) tags.push(...pick(HASHTAG_BUCKETS.senior, 1));

  const loc = (job.location || "").toLowerCase();
  if (/remote|anywhere/.test(loc)) tags.push(...pick(HASHTAG_BUCKETS.remote, 1));

  // Dedupe, cap at 7
  return Array.from(new Set(tags)).slice(0, 7);
}

function buildCaption(job: any): string {
  const company = (job.company || "A great company").trim();
  const title = (job.title || "a new role").trim();
  const location = (job.location || "").trim();
  const experience = (job.experience || "").trim();
  const jobType = (job.job_type || "Full-time").trim();
  const salary = (job.salary || "").trim();
  const short = (job.short_description || "").trim();

  const lines: string[] = [];
  lines.push(`🚀 ${company} is hiring — ${title}!`);
  lines.push("");

  const details: string[] = [];
  if (location) details.push(`📍 Location: ${location}`);
  if (experience && experience.toLowerCase() !== "any") details.push(`💼 Experience: ${experience}`);
  if (jobType) details.push(`🕒 Type: ${jobType}`);
  if (salary && !/not disclosed/i.test(salary)) details.push(`💰 Salary: ${salary}`);
  if (details.length) {
    lines.push(details.join("\n"));
    lines.push("");
  }

  if (short) {
    lines.push(short.length > 240 ? short.slice(0, 237) + "…" : short);
    lines.push("");
  }

  lines.push("👉 Apply now — link below.");
  return lines.join("\n").trim();
}

async function getMemberUrn(supabase: any): Promise<string> {
  const { data: cached } = await supabase
    .from("linkedin_config")
    .select("member_urn")
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (cached?.member_urn) return cached.member_urn;

  const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
  const LINKEDIN_API_KEY = Deno.env.get("LINKEDIN_API_KEY");
  if (!LOVABLE_API_KEY || !LINKEDIN_API_KEY) throw new Error("LinkedIn connector secrets missing");

  const resp = await fetch(`${GATEWAY}/v2/userinfo`, {
    headers: {
      Authorization: `Bearer ${LOVABLE_API_KEY}`,
      "X-Connection-Api-Key": LINKEDIN_API_KEY,
    },
  });
  if (!resp.ok) throw new Error(`userinfo failed ${resp.status}: ${await resp.text()}`);
  const info = await resp.json();
  const sub = info.sub;
  if (!sub) throw new Error("No sub in userinfo");
  const urn = `urn:li:person:${sub}`;
  await supabase.from("linkedin_config").insert({
    member_sub: sub,
    member_urn: urn,
    name: info.name || null,
  });
  return urn;
}

async function selectJob(supabase: any, mode: "newest" | "older"): Promise<any | null> {
  if (mode === "newest") {
    const { data } = await supabase
      .from("private_jobs")
      .select("*")
      .eq("is_published", true)
      .is("posted_to_linkedin_at", null)
      .order("posted_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    return data;
  } else {
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
    const { data } = await supabase
      .from("private_jobs")
      .select("*")
      .eq("is_published", true)
      .or(`posted_to_linkedin_at.is.null,posted_to_linkedin_at.lt.${thirtyDaysAgo}`)
      .limit(50);
    if (!data || data.length === 0) return null;
    return data[Math.floor(Math.random() * data.length)];
  }
}

async function postToLinkedIn(authorUrn: string, text: string, url: string, title: string, desc: string) {
  const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
  const LINKEDIN_API_KEY = Deno.env.get("LINKEDIN_API_KEY");

  const body = {
    author: authorUrn,
    lifecycleState: "PUBLISHED",
    specificContent: {
      "com.linkedin.ugc.ShareContent": {
        shareCommentary: { text },
        shareMediaCategory: "ARTICLE",
        media: [
          {
            status: "READY",
            originalUrl: url,
            title: { text: title.slice(0, 200) },
            description: { text: desc.slice(0, 256) },
          },
        ],
      },
    },
    visibility: { "com.linkedin.ugc.MemberNetworkVisibility": "PUBLIC" },
  };

  const resp = await fetch(`${GATEWAY}/v2/ugcPosts`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${LOVABLE_API_KEY}`,
      "X-Connection-Api-Key": LINKEDIN_API_KEY!,
      "Content-Type": "application/json",
      "X-Restli-Protocol-Version": "2.0.0",
    },
    body: JSON.stringify(body),
  });

  if (!resp.ok) {
    const txt = await resp.text();
    throw new Error(`LinkedIn ugcPosts ${resp.status}: ${txt}`);
  }
  const data = await resp.json();
  return data.id || resp.headers.get("x-restli-id") || null;
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  try {
    const payload = req.method === "POST" ? await req.json().catch(() => ({})) : {};
    const forcedJobId: string | undefined = payload.jobId;
    const requestedMode: "newest" | "older" | undefined = payload.mode;

    let job: any = null;
    if (forcedJobId) {
      const { data } = await supabase.from("private_jobs").select("*").eq("id", forcedJobId).maybeSingle();
      job = data;
    } else {
      // Decide selection mode: alternate based on UTC hour (matches cron pattern)
      const hour = new Date().getUTCHours();
      const mode = requestedMode ?? ([3, 10].includes(hour) ? "newest" : "older");
      job = await selectJob(supabase, mode);
    }

    if (!job) {
      return new Response(JSON.stringify({ ok: true, skipped: true, reason: "no eligible job" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const url = `${SITE_BASE}/private-jobs/${job.slug}`;
    const authorUrn = await getMemberUrn(supabase);
    const caption = buildCaption(job);
    const hashtags = buildHashtags(job);
    const fullText = `${caption}\n\n🔗 ${url}\n\n${hashtags.join(" ")}`;

    let postUrn: string | null = null;
    let status = "success";
    let errorMsg: string | null = null;

    try {
      postUrn = await postToLinkedIn(
        authorUrn,
        fullText,
        url,
        `${job.title} at ${job.company}`,
        job.short_description || `New ${job.job_type || "job"} opportunity at ${job.company}.`,
      );
    } catch (e) {
      status = "failed";
      errorMsg = e instanceof Error ? e.message : String(e);
      console.error("LinkedIn post failed:", errorMsg);
    }

    await supabase.from("linkedin_post_log").insert({
      job_id: job.id,
      post_urn: postUrn,
      caption: fullText,
      hashtags,
      status,
      error: errorMsg,
    });

    if (status === "success") {
      await supabase
        .from("private_jobs")
        .update({ posted_to_linkedin_at: new Date().toISOString(), linkedin_post_urn: postUrn })
        .eq("id", job.id);
    }

    return new Response(
      JSON.stringify({ ok: status === "success", jobId: job.id, postUrn, status, error: errorMsg }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: status === "success" ? 200 : 500 },
    );
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    console.error("linkedin-job-poster error:", msg);
    return new Response(JSON.stringify({ ok: false, error: msg }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});