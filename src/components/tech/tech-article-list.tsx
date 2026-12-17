import { useAdContentReady } from "@/components/ads/adsense-spa-handler";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Calendar, Clock } from "lucide-react";
import { format } from "date-fns";
import { supabase } from "@/integrations/supabase/client";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";

export const TECH_HUB_SLUGS = [
  "technology", "ai", "machine-learning", "cloud-ai", "automation-dev",
  "iot-edge", "emerging-tech", "web3forindia", "cybersecurity",
];

interface Row {
  id: string;
  title: string;
  slug: string;
  excerpt: string | null;
  published_at: string | null;
  created_at: string;
  reading_time: number | null;
  categories: { name: string; slug: string } | null;
}

export function TechArticleList({ categorySlug, adEligible = false }: { categorySlug: string; adEligible?: boolean }) {
  const { data = [], isLoading, error } = useQuery({
    queryKey: ["tech-list", categorySlug],
    staleTime: 1000 * 60 * 2,
    queryFn: async () => {
      const { data: cat } = await supabase
        .from("categories")
        .select("id, subcategories:categories!parent_id(id)")
        .eq("slug", categorySlug)
        .single();
      if (!cat) return [];
      const ids = [cat.id, ...((cat.subcategories as any[]) ?? []).map((s) => s.id)];
      const { data, error } = await supabase
        .from("articles")
        .select("id, title, slug, excerpt, published_at, created_at, reading_time, categories:category_id(name, slug)")
        .eq("published", true)
        .in("category_id", ids)
        .order("published_at", { ascending: false })
        .limit(200);
      if (error) throw error;
      return (data ?? []) as unknown as Row[];
    },
  });

  useAdContentReady(adEligible && !isLoading && !error && data.length > 0);

  return (
    <div className="max-w-4xl mx-auto rounded-lg border border-border bg-card">
      <div className="px-4 py-3 border-b border-border text-sm text-muted-foreground">
        {isLoading ? "Loading guides…" : `${data.length} guides`}
      </div>
      <div className="divide-y divide-border px-4">
        {isLoading &&
          [...Array(6)].map((_, i) => (
            <div key={i} className="py-4">
              <Skeleton className="h-5 w-3/4 mb-2" />
              <Skeleton className="h-4 w-1/3" />
            </div>
          ))}
        {!isLoading && !data.length && (
          <p className="py-12 text-center text-muted-foreground">Guides coming soon</p>
        )}
        {data.map((a) => (
          <article key={a.id} className="py-2">
            <Link to={`/article/${a.slug}`} className="group block -mx-2 px-2 py-2 rounded-md hover:bg-muted transition-colors">
              <div className="flex flex-col gap-1.5 md:flex-row md:items-start md:gap-3">
                {a.categories && (
                  <Badge variant="secondary" className="w-fit text-xs md:mt-0.5 shrink-0">{a.categories.name}</Badge>
                )}
                <div className="flex-1 min-w-0">
                  <h3 className="font-semibold text-foreground group-hover:text-primary leading-snug line-clamp-2">{a.title}</h3>
                  {a.excerpt && <p className="text-sm text-muted-foreground mt-1 line-clamp-2 hidden sm:block">{a.excerpt}</p>}
                  <div className="flex items-center gap-4 mt-1.5 text-xs text-muted-foreground">
                    <span className="flex items-center gap-1"><Calendar className="w-3.5 h-3.5" />{format(new Date(a.published_at || a.created_at), "MMM d, yyyy")}</span>
                    <span className="flex items-center gap-1"><Clock className="w-3.5 h-3.5" />{a.reading_time || 5} min</span>
                  </div>
                </div>
              </div>
            </Link>
          </article>
        ))}
      </div>
    </div>
  );
}
