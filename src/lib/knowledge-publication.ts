/**
 * Single source of truth for knowledge publication eligibility and canonical URLs.
 *
 * The database is the real security boundary:
 *  - RLS on knowledge_questions / knowledge_concepts only exposes published +
 *    verified + non-student + en + tenant-less rows to anon.
 *  - The enforce_knowledge_publish_gate trigger clears is_indexable /
 *    is_published / published_at unless the gate passes.
 *
 * The helpers here mirror those rules so the UI, the admin publish flow and the
 * sitemap all agree. They never replace server-side filtering.
 */
import slugify from "@/lib/slugify";

export const SITE_ORIGIN = "https://www.thebulletinbriefs.in";

export const PUBLIC_LANGUAGE = "en";

export type PublishableQuestion = {
  id: string;
  slug: string | null;
  status: string;
  verification_status: string;
  origin: string;
  language: string;
  tenant_id: string | null;
  is_indexable: boolean;
  question_text: string | null;
  duplicate_of_id?: string | null;
};

export type PublishableConcept = {
  id: string;
  slug: string | null;
  name: string | null;
  status: string;
  verification_status: string;
  origin: string;
  language: string;
  tenant_id: string | null;
  is_published: boolean;
  description_markdown?: string | null;
  latex?: string | null;
  publishedQuestionCount?: number;
  publishedChildCount?: number;
};

export type PublishableChapter = {
  id: string;
  slug: string | null;
  title: string | null;
  language: string;
  is_published: boolean;
  publishedConceptCount?: number;
  publishedQuestionCount?: number;
};

const nonEmpty = (value: string | null | undefined) =>
  typeof value === "string" && value.trim().length > 0;

/** Mirrors the RLS predicate + the Phase 1 publish gate for questions. */
export function isPublishableQuestion(q: PublishableQuestion | null | undefined): boolean {
  if (!q) return false;
  return (
    q.status === "published" &&
    q.verification_status === "verified" &&
    q.origin !== "student" &&
    q.tenant_id === null &&
    q.language === PUBLIC_LANGUAGE &&
    q.is_indexable === true &&
    nonEmpty(q.question_text) &&
    nonEmpty(q.slug) &&
    !q.duplicate_of_id
  );
}

/** A question that an admin is allowed to publish (not yet public). */
export function isQuestionEligibleForPublication(q: PublishableQuestion | null | undefined): boolean {
  if (!q) return false;
  return (
    (q.status === "approved" || q.status === "published") &&
    q.verification_status === "verified" &&
    q.origin !== "student" &&
    q.tenant_id === null &&
    q.language === PUBLIC_LANGUAGE &&
    nonEmpty(q.question_text) &&
    !q.duplicate_of_id
  );
}

/** Mirrors the RLS predicate + thin-content protection for concepts. */
export function isPublishableConcept(c: PublishableConcept | null | undefined): boolean {
  if (!c) return false;
  const gateOk =
    c.status === "published" &&
    c.verification_status === "verified" &&
    c.origin !== "student" &&
    c.tenant_id === null &&
    c.language === PUBLIC_LANGUAGE &&
    c.is_published === true &&
    nonEmpty(c.name) &&
    nonEmpty(c.slug);
  if (!gateOk) return false;
  return hasMeaningfulConceptContent(c);
}

export function hasMeaningfulConceptContent(c: PublishableConcept): boolean {
  return (
    nonEmpty(c.description_markdown) ||
    nonEmpty(c.latex) ||
    (c.publishedQuestionCount ?? 0) > 0 ||
    (c.publishedChildCount ?? 0) > 0
  );
}

/** A concept an admin is allowed to publish. */
export function isConceptEligibleForPublication(c: PublishableConcept | null | undefined): boolean {
  if (!c) return false;
  return (
    (c.status === "approved" || c.status === "published") &&
    c.verification_status === "verified" &&
    c.origin !== "student" &&
    c.tenant_id === null &&
    c.language === PUBLIC_LANGUAGE &&
    nonEmpty(c.name) &&
    hasMeaningfulConceptContent(c)
  );
}

/** A chapter page is only publishable when it has published child content. */
export function isPublishableChapter(ch: PublishableChapter | null | undefined): boolean {
  if (!ch) return false;
  return (
    ch.is_published === true &&
    ch.language === PUBLIC_LANGUAGE &&
    nonEmpty(ch.slug) &&
    nonEmpty(ch.title) &&
    ((ch.publishedConceptCount ?? 0) > 0 || (ch.publishedQuestionCount ?? 0) > 0)
  );
}

/* ---------------------------------------------------------------- slugs --- */

/** Deterministic slug. Never used to overwrite an already-published slug. */
export function knowledgeSlug(input: string): string {
  return slugify(input, { lower: true, strict: true, trim: true });
}

/** Keeps canonical identity stable: an existing slug always wins. */
export function stableSlug(existing: string | null | undefined, fallbackSource: string, id: string): string {
  if (nonEmpty(existing)) return existing!.trim();
  const base = knowledgeSlug(fallbackSource || "question");
  const suffix = id.slice(0, 8);
  return base ? `${base}-${suffix}` : `knowledge-${suffix}`;
}

/* ----------------------------------------------------------------- urls --- */

export const knowledgeHomePath = () => "/knowledge";
export const examPath = (examSlug: string) => `/knowledge/${examSlug}`;
export const chapterPath = (examSlug: string, chapterSlug: string) => `/knowledge/${examSlug}/${chapterSlug}`;
export const conceptPath = (examSlug: string, chapterSlug: string, conceptSlug: string) =>
  `/knowledge/${examSlug}/${chapterSlug}/${conceptSlug}`;
export const questionPath = (questionSlug: string) => `/knowledge/questions/${questionSlug}`;

const absolute = (path: string) => `${SITE_ORIGIN}${path}`;

export const getKnowledgeHomeCanonicalUrl = () => absolute(knowledgeHomePath());
export const getExamCanonicalUrl = (examSlug: string) => absolute(examPath(examSlug));
export const getChapterCanonicalUrl = (examSlug: string, chapterSlug: string) =>
  absolute(chapterPath(examSlug, chapterSlug));
export const getConceptCanonicalUrl = (examSlug: string, chapterSlug: string, conceptSlug: string) =>
  absolute(conceptPath(examSlug, chapterSlug, conceptSlug));
export const getQuestionCanonicalUrl = (questionSlug: string) => absolute(questionPath(questionSlug));

/* -------------------------------------------------------------- filters --- */

/**
 * Applied to every public Supabase query so the predicate runs on the server.
 * Usage: applyPublicQuestionFilter(supabase.from("knowledge_questions").select(...))
 */
export function applyPublicQuestionFilter<T extends {
  eq: (c: string, v: unknown) => T;
  neq: (c: string, v: unknown) => T;
  is: (c: string, v: unknown) => T;
}>(query: T): T {
  return query
    .eq("status", "published")
    .eq("verification_status", "verified")
    .eq("is_indexable", true)
    .neq("origin", "student")
    .is("tenant_id", null)
    .is("duplicate_of_id", null)
    .eq("language", PUBLIC_LANGUAGE);
}

export function applyPublicConceptFilter<T extends {
  eq: (c: string, v: unknown) => T;
  neq: (c: string, v: unknown) => T;
  is: (c: string, v: unknown) => T;
}>(query: T): T {
  return query
    .eq("status", "published")
    .eq("verification_status", "verified")
    .eq("is_published", true)
    .neq("origin", "student")
    .is("tenant_id", null)
    .eq("language", PUBLIC_LANGUAGE);
}

/** Fields safe to expose publicly — never provenance/QA metadata. */
export const PUBLIC_QUESTION_FIELDS =
  "id, slug, question_text, question_type, options_json, correct_answer, solution_markdown, difficulty, exam_year, subject, seo_title, seo_description, canonical_url, published_at, updated_at, exam_category_id, chapter_id, concept_id";

export const PUBLIC_CONCEPT_FIELDS =
  "id, slug, name, kind, description_markdown, latex, subject, exam_category_id, chapter_id, parent_id, published_at, updated_at";
