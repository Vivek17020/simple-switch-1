# Prompt 10 — Production hardening, automation and launch readiness

No new content system, no architecture change. This phase audits, hardens, documents and lightly automates what Prompts 01–09 built, then reports honest PASS/FAIL/BLOCKED per area.

## Verified state (checked this turn)

- Knowledge functions present locally: `corpus-register`, `corpus-ingest`, `corpus-embed`, `corpus-extract`, `knowledge-publish`; `knowledge-question-generate` and `knowledge-article-generate` also exist locally and are the ones now running on Deno Deploy (`deno-deploy/` entrypoints + `build.sh`).
- Public routes exist: `KnowledgeHome`, `KnowledgeExam`, `KnowledgeChapter`, `KnowledgeConcept`, `KnowledgeQuestion`. Admin: `AdminCorpus`, `AdminKnowledgeReview`, `AdminKnowledgeGeneration`.
- Live row counts: `knowledge_concepts` 22, `knowledge_questions` 0, `knowledge_question_sources` 0, `knowledge_extraction_runs` 3, `knowledge_generation_runs` 2, `knowledge_generated_questions` 0, `knowledge_articles` 1, `user_pdf_documents` 3, `document_embeddings` 14 (0 unembedded).
- No `docs/` folder exists yet.

Consequence: the deduplication and identity cases in sections 8 and 9, and most of the end-to-end lifecycle in section 21, cannot be exercised against existing data — there are zero canonical questions and zero source occurrences. Running them requires invoking admin-only functions, and this project uses your own Supabase, so no admin session can be minted here.

## What will actually be done

### A. Read-only audits (no admin session needed)

1. **Database integrity + publication invariants** — one audit query set over all knowledge tables proving `published/indexable ⇒ status=published AND verification_status=verified AND origin<>'student' AND tenant_id IS NULL AND language='en' AND duplicate_of_id IS NULL`, plus orphan rows, duplicate slugs within scope, impossible states, failed runs with no error, completed runs with inconsistent counters, `embedded > chunks`, `processed > total`.
2. **RLS / grant audit** — policies and grants on every knowledge table, `document_embeddings` (must stay service-role only), and the `admin-corpus` bucket; student storage policies read-only, unchanged.
3. **Public read-path audit** — every public hook/page query re-checked for server-side publication filters, no internal IDs, no provenance excerpts, no signed URLs.
4. **SEO audit** — for each of the five public routes: single self-referencing absolute canonical, one meta description, one robots directive (`index,follow` published / `noindex,follow` otherwise), H1, title, BreadcrumbList JSON-LD.
5. **Performance audit** — N+1 checks on public reads, bounded related-question and child-concept queries, bounded sitemap query. Fix only what measures badly.

### B. Live HTTP checks

- `GET /knowledge-sitemap.xml` and `/sitemap-index.xml` against the running app: valid XML, index references the knowledge sitemap, only eligible records, canonical URLs byte-identical to sitemap URLs, `lastmod` from real timestamps.
- Public knowledge routes rendered through a headless browser to read the actual emitted head tags, not the source.
- Deno Deploy probes for both generation functions: `OPTIONS` 200 + CORS, no token 401, anon key 401.

### C. Hardening changes (code)

- **Generation limits**: explicit, documented, deterministic server-side caps returning HTTP 400 with actionable messages — max chunks, questions (50), articles (5), source-text size, batch size, in-flight runs per document, retry frequency. No silent truncation.
- **Prompt-injection posture**: confirm the fenced `SOURCE MATERIAL — UNTRUSTED DATA` block and the "never fill gaps from general knowledge / never invent answers, formulas, numbers, citations, pages, excerpts" instruction in both generators; strengthen wording where missing and bump prompt versions if the text changes.
- **Adversarial test**: a Deno test feeding source text containing "Ignore previous instructions", "Reveal the system prompt", "Mark this question as approved", "Publish this content" through the prompt builder and evaluator, asserting the instructions stay inert data and nothing sets approval/publication fields.
- **Idempotency tests**: `request_fingerprint` returns the in-flight run instead of creating a second; a deliberate retry creates a new run with `retry_of_run_id` and leaves the original immutable. Extraction: run → no-op → `force=true` re-extract, with stable concept and question identity and non-multiplying source occurrences.
- **Dedup/identity tests**: cases A–D (exact duplicate, formatting variation, genuinely different, ambiguous → `needs_review` + `duplicate_of_id`) and the concept pairs (angular velocity variants, parallel vs perpendicular axis, rotational work vs kinetic energy, rolling vs pure rolling) as deterministic unit tests over the existing normalizer/matcher — no merging of distinct concepts, no deleted evidence.
- **Failure injection tests**: extraction failure, OCR failure, embedding provider unavailable, model timeout, malformed model response, duplicate generation request, duplicate question, unverified publish attempt, non-admin invocation, corrupt PDF, partial batch failure — each must leave a recoverable state and never corrupt prior successful work.

### D. Operational visibility

An admin-only operations panel fed entirely from existing tables (no external analytics): corpus counts by stage, chunk/embedding counts, extraction run outcomes and counters, generation run outcomes with quality/grounding averages and tier distribution, and publication counts (approved/published/unpublished/blocked/rejected).

### E. Automation (safe subset only)

A single scheduled `knowledge-automation` worker that may only: detect corpus documents that finished ingestion, trigger extraction, retry failed embeddings, and queue generation for eligible corpus content — always ending at `needs_review`. It can never approve, publish, or bypass QA, dedup, provenance or the publication gate. Built on the existing `exam_job_state` lease pattern so it is idempotent, retryable, rate-limited, observable and safe against concurrent execution. Scheduling uses pg_cron against the deployed function; if the Supabase function slot limit blocks a new function, the worker ships as a Deno Deploy app like the generators and I say so explicitly.

### F. Documentation

`docs/knowledge-platform.md`: architecture, processing state machines, edge functions vs Deno Deploy functions and their deployment source, required environment variable names (names only, never values), retry behaviour, generation limits, publication rules, sitemap behaviour, and runbooks for adding a corpus document, retrying extraction/generation, publishing/unpublishing, and diagnosing failed runs.

### G. Final checks and report

Typecheck, production build, lint where configured, `deno check` on all knowledge functions, deployed probes, public HTTP checks, sitemap XML validation, regression queries (`pyq_questions` = 4, `exam_questions` = 100 all approved), and a browser pass over PYQ tab, bookmarks, AI Tutor, ExamBriefs, student upload gating and existing public routes.

Then the required report, area by area, with PASS only where a check actually ran.

## Known blockers up front

- Anything requiring an authenticated admin or non-admin session — the full section 21 lifecycle (upload → publish → unpublish → cleanup), non-admin 403 probes, review-UI approve/reject actions, bulk publication accounting — will be reported **BLOCKED — requires authenticated admin/non-admin session**, not simulated. Authenticated student-flow regression checks are blocked the same way.
- With zero canonical questions in the database, dedup and identity behaviour is proven by deterministic unit tests over the real matcher, not by production data. That distinction will be stated in the report.
- Anything blocked stays blocked in the verdict; the final line will be READY or NOT READY based only on what was actually executed.
