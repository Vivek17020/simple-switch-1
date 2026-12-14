import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

/** Per-paper scoring overrides (mocks set their own duration and marking scheme). */
export function usePaperScoring(paperId?: string) {
  return useQuery({
    queryKey: ["paper-scoring", paperId],
    enabled: !!paperId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("exam_papers")
        .select("duration_minutes, marks_per_question, negative_marking")
        .eq("id", paperId!)
        .maybeSingle();
      if (error) throw error;
      return (data as {
        duration_minutes: number | null;
        marks_per_question: number | null;
        negative_marking: number | null;
      } | null);
    },
    staleTime: 5 * 60 * 1000,
  });
}
