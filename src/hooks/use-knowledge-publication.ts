import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

/**
 * Admin-side publication state. All writes go through the knowledge-publish
 * edge function, which re-checks eligibility server-side with the service role.
 */

export interface PublicationQuestion {
  id: string;
  slug: string | null;
  canonical_url: string | null;
  question_text: string;
  subject: string | null;
  status: string;
  verification_status: string;
  origin: string;
  language: string;
  tenant_id: string | null;
  is_indexable: boolean;
  duplicate_of_id: string | null;
  published_at: string | null;
  updated_at: string;
}

export interface PublicationConcept {
  id: string;
  slug: string | null;
  name: string;
  kind: string | null;
  subject: string | null;
  description_markdown: string | null;
  latex: string | null;
  status: string;
  verification_status: string;
  origin: string;
  language: string;
  tenant_id: string | null;
  is_published: boolean;
  exam_category_id: string | null;
  chapter_id: string | null;
  published_at: string | null;
  updated_at: string;
}

export interface PublishResult {
  action: string;
  kind: string;
  requested: number;
  succeeded: number;
  skipped: number;
  results: { id: string; ok: boolean; reason?: string; slug?: string; canonical_url?: string }[];
}

export interface PreviewResult {
  eligible_count: number;
  blocked_count: number;
  eligible: string[];
  blocked: { id: string; reason: string }[];
}

const QUESTION_FIELDS =
  "id, slug, canonical_url, question_text, subject, status, verification_status, origin, language, tenant_id, is_indexable, duplicate_of_id, published_at, updated_at";

const CONCEPT_FIELDS =
  "id, slug, name, kind, subject, description_markdown, latex, status, verification_status, origin, language, tenant_id, is_published, exam_category_id, chapter_id, published_at, updated_at";

async function invokePublish(body: Record<string, unknown>) {
  const { data, error } = await supabase.functions.invoke("knowledge-publish", { body });
  if (error) {
    let detail = error.message;
    const res = (error as { context?: Response }).context;
    if (res && typeof res.text === "function") {
      const raw = await res.text().catch(() => "");
      try {
        const parsed = JSON.parse(raw);
        if (parsed?.error) detail = `${res.status}: ${parsed.error}`;
        else if (parsed?.results) return parsed;
      } catch {
        if (raw) detail = `${res.status}: ${raw.slice(0, 300)}`;
      }
    }
    throw new Error(detail);
  }
  return data;
}

export function useKnowledgePublication() {
  const [questions, setQuestions] = useState<PublicationQuestion[]>([]);
  const [concepts, setConcepts] = useState<PublicationConcept[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    setLoading(true);
    const [qRes, cRes] = await Promise.all([
      supabase
        .from("knowledge_questions")
        .select(QUESTION_FIELDS)
        .in("status", ["approved", "published"])
        .order("updated_at", { ascending: false })
        .limit(200),
      supabase
        .from("knowledge_concepts")
        .select(CONCEPT_FIELDS)
        .in("status", ["approved", "published"])
        .order("updated_at", { ascending: false })
        .limit(200),
    ]);
    setQuestions((qRes.data as unknown as PublicationQuestion[]) || []);
    setConcepts((cRes.data as unknown as PublicationConcept[]) || []);
    setLoading(false);
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const preview = useCallback(async (kind: "question" | "concept", ids: string[]) => {
    return (await invokePublish({ action: "preview", kind, ids })) as PreviewResult;
  }, []);

  const publish = useCallback(
    async (kind: "question" | "concept", ids: string[], expectedUpdatedAt?: string) => {
      setBusy(true);
      try {
        const result = (await invokePublish({
          action: "publish",
          kind,
          ids,
          expected_updated_at: expectedUpdatedAt,
        })) as PublishResult;
        await refresh();
        return result;
      } finally {
        setBusy(false);
      }
    },
    [refresh],
  );

  const unpublish = useCallback(
    async (kind: "question" | "concept", ids: string[]) => {
      setBusy(true);
      try {
        const result = (await invokePublish({ action: "unpublish", kind, ids })) as PublishResult;
        await refresh();
        return result;
      } finally {
        setBusy(false);
      }
    },
    [refresh],
  );

  return { questions, concepts, loading, busy, refresh, preview, publish, unpublish };
}
