import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export type SlotKind = "structured" | "knowledge" | "utility";
export type SlotPriority = "P0" | "P1" | "P2";
export type ContentState =
  | "missing"
  | "researching"
  | "draft"
  | "review"
  | "approved"
  | "published"
  | "stale"
  | "archived";
export type ContentSource = "manual" | "extracted" | "ai_drafted";

export interface BlueprintItem {
  id: string;
  exam_category: string;
  exam_type: string | null;
  slot_key: string;
  label: string;
  kind: SlotKind;
  required: boolean;
  priority: SlotPriority;
  display_order: number;
  description: string | null;
}

export interface ContentStatusRow {
  id: string;
  exam_id: string;
  slot_key: string;
  state: ContentState;
  source: ContentSource;
  quality_flag: string | null;
  notes: string | null;
  last_verified_at: string | null;
}

/** Active build targets — the controlled rollout batch. */
export const ACTIVE_TARGET_SLUGS = [
  "ssc-cgl",
  "ssc-chsl",
  "ssc-gd-constable",
  "rrb-ntpc",
  "rrb-group-d",
];

export const DONE_STATES: ContentState[] = ["approved", "published"];

export function useBlueprintItems() {
  return useQuery({
    queryKey: ["exam-blueprint-items"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("exam_blueprint_items")
        .select("*")
        .order("display_order", { ascending: true });
      if (error) throw error;
      return (data || []) as unknown as BlueprintItem[];
    },
    staleTime: 5 * 60 * 1000,
  });
}

/** Blueprint slots that apply to a given exam category (category-specific rows override defaults). */
export function slotsForCategory(items: BlueprintItem[], category?: string | null) {
  const specific = items.filter(
    (i) => category && i.exam_category.toLowerCase() === category.toLowerCase()
  );
  const defaults = items.filter((i) => i.exam_category === "default");
  const bySlot = new Map<string, BlueprintItem>();
  for (const item of [...defaults, ...specific]) bySlot.set(item.slot_key, item);
  return [...bySlot.values()].sort((a, b) => a.display_order - b.display_order);
}

export function useContentStatus() {
  return useQuery({
    queryKey: ["exam-content-status"],
    queryFn: async () => {
      const { data, error } = await supabase.from("exam_content_status").select("*");
      if (error) throw error;
      return (data || []) as unknown as ContentStatusRow[];
    },
    staleTime: 60 * 1000,
  });
}

export function useUpsertContentStatus() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (row: {
      exam_id: string;
      slot_key: string;
      state: ContentState;
      source: ContentSource;
      notes?: string | null;
      quality_flag?: string | null;
    }) => {
      const payload = {
        ...row,
        last_verified_at: DONE_STATES.includes(row.state) ? new Date().toISOString() : null,
      };
      const { error } = await supabase
        .from("exam_content_status")
        .upsert(payload, { onConflict: "exam_id,slot_key" });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["exam-content-status"] }),
  });
}

export function useSetExamStatus() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ examId, status }: { examId: string; status: string }) => {
      const { error } = await supabase
        .from("exam_master")
        .update({ status })
        .eq("id", examId);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["exam-master-list"] });
      qc.invalidateQueries({ queryKey: ["exam-foundation-exams"] });
    },
  });
}

export interface FoundationExam {
  id: string;
  slug: string;
  exam_name: string;
  category: string;
  priority: number;
  status: string;
}

export function useFoundationExams() {
  return useQuery({
    queryKey: ["exam-foundation-exams"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("exam_master")
        .select("id, slug, exam_name, category, priority, status")
        .order("priority", { ascending: false });
      if (error) throw error;
      return (data || []) as unknown as FoundationExam[];
    },
    staleTime: 60 * 1000,
  });
}

/** Publish gate: every required P0 slot must be approved or published. */
export function passesPublishGate(
  slots: BlueprintItem[],
  statusBySlot: Map<string, ContentStatusRow>
) {
  const p0 = slots.filter((s) => s.priority === "P0" && s.required);
  if (p0.length === 0) return false;
  return p0.every((s) => {
    const st = statusBySlot.get(s.slot_key);
    return st ? DONE_STATES.includes(st.state) : false;
  });
}
