import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export interface MockPaper {
  id: string;
  exam_id: string | null;
  exam_title: string | null;
  year: number | null;
  tier: string | null;
  file_url: string | null;
  answer_key_url: string | null;
  paper_type: string;
  status: string;
  parsing_status: string | null;
  parse_error: string | null;
  parse_meta: Record<string, unknown> | null;
  questions_count: number | null;
  duration_minutes: number | null;
  marks_per_question: number | null;
  negative_marking: number | null;
  parsed_at: string | null;
  created_at: string;
}

export interface ReviewQuestion {
  id: string;
  paper_id: string;
  question_number: number;
  question_text: string;
  option_a: string;
  option_b: string;
  option_c: string;
  option_d: string;
  correct_option: string | null;
  explanation: string | null;
  subject: string | null;
  topic: string | null;
  difficulty: string | null;
  marks: number | null;
  status: string;
  validation_flags: string[] | null;
  extraction_confidence: number | null;
}

const PAPER_FIELDS =
  "id, exam_id, exam_title, year, tier, file_url, answer_key_url, paper_type, status, parsing_status, parse_error, parse_meta, questions_count, duration_minutes, marks_per_question, negative_marking, parsed_at, created_at";

const QUESTION_FIELDS =
  "id, paper_id, question_number, question_text, option_a, option_b, option_c, option_d, correct_option, explanation, subject, topic, difficulty, marks, status, validation_flags, extraction_confidence";

/**
 * exam_papers still points at the legacy exam_list table, so a mock created for an
 * ExamBriefs exam resolves (or creates) the matching legacy row once.
 */
export async function resolveLegacyExamId(exam: {
  slug: string;
  exam_name: string;
  category: string;
}): Promise<string> {
  const { data } = await supabase
    .from("exam_list")
    .select("id")
    .or(`slug.eq.${exam.slug},exam_name.eq.${exam.exam_name}`)
    .limit(1);
  if (data?.[0]?.id) return data[0].id as string;

  const { data: created, error } = await supabase
    .from("exam_list")
    .insert({ slug: exam.slug, exam_name: exam.exam_name, category: exam.category })
    .select("id")
    .single();
  if (error) throw error;
  return created.id as string;
}

export function useMockPapers() {
  return useQuery({
    queryKey: ["admin-mock-papers"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("exam_papers")
        .select(PAPER_FIELDS)
        .eq("paper_type", "mock")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data || []) as unknown as MockPaper[];
    },
    staleTime: 30 * 1000,
  });
}

export function useCreateMock() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      exam: { id: string; slug: string; exam_name: string; category: string };
      title: string;
      year: number | null;
      tier: string | null;
      fileUrl: string;
      answerKeyUrl: string | null;
      durationMinutes: number | null;
      marksPerQuestion: number | null;
      negativeMarking: number | null;
    }) => {
      const legacyId = await resolveLegacyExamId(input.exam);
      const { data, error } = await supabase
        .from("exam_papers")
        .insert({
          exam_id: legacyId,
          exam_title: input.title,
          year: input.year,
          tier: input.tier,
          file_url: input.fileUrl,
          answer_key_url: input.answerKeyUrl,
          paper_type: "mock",
          status: "draft",
          parsing_status: "pending",
          duration_minutes: input.durationMinutes,
          marks_per_question: input.marksPerQuestion,
          negative_marking: input.negativeMarking,
        })
        .select("id")
        .single();
      if (error) throw error;
      return data.id as string;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin-mock-papers"] }),
  });
}

export function useUpdateMock() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, patch }: { id: string; patch: Partial<MockPaper> }) => {
      const { error } = await supabase.from("exam_papers").update(patch as never).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin-mock-papers"] });
      qc.invalidateQueries({ queryKey: ["exam-mocks"] });
    },
  });
}

export function useDeleteMock() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      await supabase.from("exam_questions").delete().eq("paper_id", id);
      const { error } = await supabase.from("exam_papers").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin-mock-papers"] }),
  });
}

export interface ImportPayload {
  paperId: string;
  questions?: unknown[];
  chunks?: string[];
  answerKeyText?: string;
  replace?: boolean;
}

/** Imports rule-parsed questions and/or asks the AI to handle leftover text chunks. */
export function useImportMockQuestions() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (payload: ImportPayload) => {
      const { data, error } = await supabase.functions.invoke("parse-exam-paper", {
        body: payload,
      });
      if (error) throw error;
      if ((data as { error?: string })?.error) throw new Error((data as { error: string }).error);
      return data as { extracted: number; flagged: number; aiChunksUsed: number };
    },
    onSuccess: (_d, payload) => {
      qc.invalidateQueries({ queryKey: ["admin-mock-papers"] });
      qc.invalidateQueries({ queryKey: ["admin-mock-questions", payload.paperId] });
    },
  });
}

/** Tier 3 OCR: browser-rendered page images in, plain text out. */
export function useOcrPages() {
  return useMutation({
    mutationFn: async (images: { page: number; dataUrl: string }[]) => {
      const { data, error } = await supabase.functions.invoke("ocr-exam-pages", {
        body: { images },
      });
      if (error) throw error;
      if ((data as { error?: string })?.error) throw new Error((data as { error: string }).error);
      return (data as { pages: { page: number; text: string }[] }).pages;
    },
  });
}


export function useMockQuestions(paperId?: string) {
  return useQuery({
    queryKey: ["admin-mock-questions", paperId],
    enabled: !!paperId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("exam_questions")
        .select(QUESTION_FIELDS)
        .eq("paper_id", paperId!)
        .order("question_number", { ascending: true });
      if (error) throw error;
      return (data || []) as unknown as ReviewQuestion[];
    },
    staleTime: 0,
  });
}

export function useUpdateQuestion() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, patch }: { id: string; patch: Partial<ReviewQuestion> }) => {
      const { error } = await supabase.from("exam_questions").update(patch as never).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin-mock-questions"] }),
  });
}

export function useBulkQuestionStatus() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ ids, status }: { ids: string[]; status: string }) => {
      if (!ids.length) return;
      const { error } = await supabase.from("exam_questions").update({ status }).in("id", ids);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin-mock-questions"] });
      qc.invalidateQueries({ queryKey: ["admin-mock-papers"] });
    },
  });
}

export function useDeleteQuestions() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (ids: string[]) => {
      if (!ids.length) return;
      const { error } = await supabase.from("exam_questions").delete().in("id", ids);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin-mock-questions"] }),
  });
}
