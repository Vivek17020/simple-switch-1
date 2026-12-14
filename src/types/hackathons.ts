import type { Database } from "@/integrations/supabase/types";

export type Hackathon = Database["public"]["Tables"]["hackathons"]["Row"];

export type HackathonFilters = {
  q?: string;
  mode?: "all" | "online" | "in_person" | "hybrid";
  citySlug?: string;
  theme?: string;
  status?: "all" | "open" | "closing" | "free";
};