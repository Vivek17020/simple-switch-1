# Finish Prompt 04: wire Knowledge Review UI and verify corpus-extract

Verified current state: all Prompt 04 code already exists (`corpus-extract` function, three `_shared` modules, `AdminKnowledgeReview.tsx`, `use-knowledge-review.ts`). What remains is the small UI wiring, deployment, and end-to-end verification.

## Step 1 — Route wiring (2 edits)

- `src/App.tsx`: add `const AdminKnowledgeReview = lazy(() => import("@/pages/AdminKnowledgeReview"));` with the other admin lazy imports (~line 169), and `<Route path="knowledge-review" element={<AdminKnowledgeReview />} />` right after the existing `corpus` route at line 337 (inside `AdminLayout`).
- `src/components/admin/admin-sidebar.tsx`: add `{ title: "Knowledge Review", url: "/admin/knowledge-review", icon: BookOpen }` after the "Source Corpus" item (line 54). `BookOpen` is already imported.

## Step 2 — Deploy

- Deploy `corpus-extract` via the deploy tool.
- Confirm it answers an unauthenticated `OPTIONS` request with 200 + CORS headers. If it hits the known registry issue (404 with no boot logs), report that plainly instead of claiming done.

## Step 3 — End-to-end verification

1. Non-admin rejection: no token → 401, non-admin token → 403, before any DB/storage access.
2. Student-document rejection: a student-owned `user_pdf_documents` row → 403.
3. Real extraction run against an embedded admin-corpus document (the 6-page Rotational Motion PDF): run row created in `knowledge_extraction_runs`, batches persisted, final status `completed` (or `partial` with actionable `error_message`), questions/concepts land at `status='needs_review'`, `verification_status='unverified'`, `is_indexable=false`, `published_at=null`, `canonical_url=null`, each with a `knowledge_question_sources` provenance row.
4. Re-run the same document: no uncontrolled duplicates; exact `normalized_text` matches add source rows to the existing canonical question.
5. Review UI at `/admin/knowledge-review`: queue renders with excerpt, confidence, quality score, duplicate flags; approve sets only `status='approved'` + `verification_status='verified'`; edits preserve provenance.
6. Regression check: `pyq_questions` = 4 and `exam_questions` = 100 unchanged; AI Tutor, PYQ tab, bookmarks, student upload, and ExamBriefs untouched.

## Guardrails

- No schema changes (migration already applied), no RLS loosening, no public routes or sitemap changes.
- Extraction stays source-grounded: no invented answers, malformed model output drops items and is counted, never inserted.

## Reporting

Pass/fail per check with observed responses and row counts; if the deploy registry blocks `corpus-extract`, that is reported as blocked rather than done.
