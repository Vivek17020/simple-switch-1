import { useQuery } from "@tanstack/react-query";
import { ExternalLink, BookOpen } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";

// AdSense-safe affiliate block: clearly boxed, disclosed, sponsored links, and
// isolated with generous margins so Auto Ads never lands inside or touching it.
export const AFFILIATE_REL = "sponsored nofollow noopener noreferrer";

// Button copy follows the programme a link belongs to, so readers always see where
// they are going instead of a generic "check price on Amazon".
const OFFER_LABELS: Array<[string, string]> = [
  ["amazon", "Check price on Amazon"],
  ["amzn.", "Check price on Amazon"],
  ["a.co", "Check price on Amazon"],
  ["hostinger", "See hosting plans"],
  ["digitalocean", "Get started on DigitalOcean"],
  ["do.co", "Get started on DigitalOcean"],
  ["udemy", "Browse courses"],
];

export function offerLabel(url: string): string {
  const host = (() => {
    try {
      return new URL(url).hostname.toLowerCase();
    } catch {
      return "";
    }
  })();
  return OFFER_LABELS.find(([needle]) => host.includes(needle))?.[1] ?? "View offer";
}

interface Props {
  categoryId?: string | null;
  enabled?: boolean | null;
  max?: number;
  /** Top up with general (category-less) picks. Off for exam sections so only subject-relevant books show. */
  allowGeneral?: boolean;
}

export function AffiliateRecommendations({ categoryId, enabled, max = 3, allowGeneral = true }: Props) {
  const { data: products = [] } = useQuery({
    queryKey: ["affiliate-recs", categoryId, allowGeneral],
    enabled: !!categoryId && enabled !== false,
    staleTime: 10 * 60 * 1000,
    queryFn: async () => {
      // Category-specific picks first, then general picks (no category) fill the rest.
      const cols = "id,name,description,image_url,price,currency,affiliate_url";
      // Match the article's own category, then its parent hub (e.g. UPSC Economy → UPSC Briefs).
      const { data: cat } = await supabase
        .from("categories").select("parent_id").eq("id", categoryId!).maybeSingle();
      const ids = [categoryId!, ...(cat?.parent_id ? [cat.parent_id] : [])];
      const { data: specific } = await supabase
        .from("affiliate_products").select(cols)
        .eq("is_active", true).in("category_id", ids).limit(max);
      const picks = specific ?? [];
      if (picks.length >= max || !allowGeneral) return picks;
      const { data: general } = await supabase
        .from("affiliate_products").select(cols)
        .eq("is_active", true).is("category_id", null).limit(max - picks.length);
      return [...picks, ...(general ?? [])];
    },
  });

  if (enabled === false || products.length === 0) return null;

  const track = (p: (typeof products)[number]) => {
    supabase.from("monetization_analytics").insert({
      event_type: "affiliate_click",
      revenue_amount: 0,
      metadata: { product_id: p.id, product_name: p.name, page: window.location.pathname },
    }).then(() => {});
  };

  return (
    <aside
      aria-label="Recommended resources"
      className="google-auto-ads-ignore my-12 rounded-xl border border-border bg-muted/40 p-6"
      data-ad-exclude="true"
    >
      <div className="mb-1 flex items-center gap-2">
        <BookOpen className="h-5 w-5 text-primary" />
        <h2 className="text-lg font-semibold text-foreground">Recommended resources</h2>
      </div>
      <p className="mb-5 text-xs text-muted-foreground">
        Reader-supported: some links below are affiliate links, and we earn a commission if you buy through
        them at no extra cost to you. As an Amazon Associate we earn from qualifying purchases.
      </p>
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {products.map((p) => (
          <li key={p.id} className="flex flex-col rounded-lg border border-border bg-card p-4">
            {p.image_url && (
              <img src={p.image_url} alt={p.name} loading="lazy" className="mx-auto mb-3 h-32 w-auto object-contain" />
            )}
            <h3 className="text-sm font-semibold text-foreground line-clamp-2">{p.name}</h3>
            {p.description && (
              <p className="mt-1 flex-1 text-xs text-muted-foreground line-clamp-3">{p.description}</p>
            )}
            <a
              href={p.affiliate_url}
              target="_blank"
              rel={AFFILIATE_REL}
              onClick={() => track(p)}
              className="mt-4 inline-flex items-center justify-center gap-1.5 rounded-md bg-primary px-3 py-2 text-xs font-medium text-primary-foreground hover:bg-primary/90"
            >
              {offerLabel(p.affiliate_url)} <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </li>
        ))}
      </ul>
    </aside>
  );
}

export default AffiliateRecommendations;
