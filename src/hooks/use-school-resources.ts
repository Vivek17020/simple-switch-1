import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export interface SchoolResource {
  id: string;
  title: string;
  slug: string;
  description: string | null;
  class_level: number;
  board: string;
  subject: string;
  resource_type: string;
  audience: string;
  file_url: string | null;
  affiliate_url: string | null;
  affiliate_partner: string | null;
  image_url: string | null;
  price_inr: number;
  is_featured: boolean;
  is_published: boolean;
  sort_order: number;
  click_count: number;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const resourcesTable = () => (supabase as any).from("school_resources");

export function useSchoolResources(opts: { classLevel?: number; range?: [number, number]; featured?: boolean; includeDrafts?: boolean } = {}) {
  return useQuery({
    queryKey: ["school-resources", opts],
    queryFn: async (): Promise<SchoolResource[]> => {
      let q = resourcesTable().select("*").order("sort_order").order("created_at", { ascending: false }).limit(200);
      if (!opts.includeDrafts) q = q.eq("is_published", true);
      if (opts.classLevel) q = q.eq("class_level", opts.classLevel);
      if (opts.range) q = q.gte("class_level", opts.range[0]).lte("class_level", opts.range[1]);
      if (opts.featured) q = q.eq("is_featured", true);
      const { data, error } = await q;
      if (error) throw error;
      return data ?? [];
    },
    staleTime: 5 * 60 * 1000,
  });
}

export function trackResourceClick(resourceId: string, action: "click" | "download" = "click") {
  // fire-and-forget; never block navigation
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  (supabase as any)
    .from("school_resource_clicks")
    .insert({ resource_id: resourceId, action, source_path: window.location.pathname.slice(0, 290) })
    .then(() => undefined);
}
