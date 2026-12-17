import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { Download, FileText } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { detectFamily, isPdfIntent, type ExamFamily } from "@/lib/pdf-cluster";

interface ClusterArticle {
  slug: string;
  title: string;
  published_at: string | null;
}

/**
 * In-content download cluster.
 *
 * Renders on any exam article and links to the family's PDF / answer-key hub
 * plus its sibling paper pages, so the hub finally receives internal links from
 * every page in its own topic instead of one stray link from another section.
 */
export function PdfClusterLinks({
  slug,
  title,
  tags,
}: {
  slug?: string | null;
  title?: string | null;
  tags?: string[] | null;
}) {
  const family = detectFamily(slug, title, (tags || []).join(" "));

  const { data: siblings = [] } = useQuery({
    queryKey: ["pdf-cluster", family?.key, slug],
    enabled: !!family,
    staleTime: 10 * 60 * 1000,
    queryFn: async () => {
      const f = family as ExamFamily;
      const filters = f.match.map((m) => `slug.ilike.%${m.replace(/ /g, "-")}%`).join(",");
      const { data, error } = await supabase
        .from("articles")
        .select("slug, title, published_at")
        .eq("published", true)
        .or(filters)
        .order("published_at", { ascending: false })
        .limit(60);
      if (error) throw error;
      return ((data || []) as ClusterArticle[])
        .filter((a) => a.slug !== slug && a.slug !== f.hubSlug && isPdfIntent(a.slug, a.title))
        .slice(0, 6);
    },
  });

  if (!family || slug === family.hubSlug) {
    // On the hub itself we still want outbound sibling links, handled below.
    if (!family) return null;
  }

  const isHub = slug === family.hubSlug;

  return (
    <aside
      className="my-10 rounded-xl border border-emerald-200 bg-emerald-50/60 p-5"
      aria-labelledby="pdf-cluster-heading"
    >
      <h2 id="pdf-cluster-heading" className="flex items-center gap-2 text-lg font-semibold text-slate-900">
        <Download className="h-5 w-5 text-emerald-700" aria-hidden="true" />
        {family.label} papers, PDFs &amp; answer keys
      </h2>

      {!isHub && (
        <p className="mt-2 text-sm text-slate-700">
          Download the full set here:{" "}
          <Link to={`/article/${family.hubSlug}`} className="font-medium text-emerald-800 underline">
            {family.hubAnchor}
          </Link>
          .
        </p>
      )}

      {siblings.length > 0 && (
        <ul className="mt-3 grid gap-2 sm:grid-cols-2">
          {siblings.map((a) => (
            <li key={a.slug} className="flex items-start gap-2 text-sm">
              <FileText className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
              <Link to={`/article/${a.slug}`} className="text-slate-800 hover:text-emerald-800 hover:underline">
                {a.title}
              </Link>
            </li>
          ))}
        </ul>
      )}

      <p className="mt-3 text-xs text-slate-600">
        Also browse the{" "}
        <Link to="/jobs/previous-year-papers" className="underline hover:text-emerald-800">
          full previous year papers library
        </Link>{" "}
        or practise them online in{" "}
        <Link to="/exambriefs" className="underline hover:text-emerald-800">
          ExamBriefs
        </Link>
        .
      </p>
    </aside>
  );
}

/** Hub-page version: every family, each linking to its PDF money page. */
export function PdfClusterDirectory() {
  return (
    <section className="mb-12 rounded-xl border bg-card p-6" aria-labelledby="pdf-directory-heading">
      <h2 id="pdf-directory-heading" className="mb-4 text-2xl font-bold">
        Free PDF &amp; answer key downloads by exam
      </h2>
      <ul className="grid gap-3 sm:grid-cols-2">
        {[
          { key: "ssc-gd", label: "SSC GD Constable", slug: "ssc-gd-previous-year-papers-2026-free-pdf-download-solutions" },
          { key: "ssc-cgl", label: "SSC CGL", slug: "ssc-cgl-previous-year-papers" },
          { key: "ssc-chsl", label: "SSC CHSL", slug: "ssc-chsl-previous-year-question-papers" },
          { key: "ssc-mts", label: "SSC MTS", slug: "ssc-mts-previous-year-papers" },
          { key: "rrb-group-d", label: "RRB Group D", slug: "rrb-group-d-previous-year-papers-solutions" },
          { key: "rrb-ntpc", label: "RRB NTPC", slug: "rrb-ntpc-previous-year-papers" },
          { key: "sbi-clerk", label: "SBI Clerk", slug: "sbi-clerk-previous-year-papers" },
        ].map((f) => (
          <li key={f.key} className="flex items-start gap-2">
            <Download className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
            <Link to={`/article/${f.slug}`} className="font-medium hover:underline">
              {f.label} previous year papers PDF &amp; answer key
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
