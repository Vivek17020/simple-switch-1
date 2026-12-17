---
name: ExamBriefs curator approval rules
description: Non-negotiable guardrails for the ExamBriefs automation agent - auto-approval allowlist, source freshness, exam cycle protection
type: constraint
---
User-mandated rules for the ExamBriefs curator agent and any future exam automation:

1. Auto-approval allowlist: autonomous mode may only apply formatting/casing/whitespace fixes, resource link titles/labels, display ordering/section metadata, and new official resource links on *.gov.in / *.nic.in domains. Never auto-approve dates, fees, vacancy counts, eligibility, age limits, qualifications, exam pattern, marks, cut-offs, or any deletion.
2. Source freshness: escalate or reject when the source page is an archive, older than the target cycle, has no visible publication date, or the URL 404s/redirects. Newer data must never be replaced by older data.
3. Exam cycle protection: every change must be bound to a determined target cycle year. Never overwrite current-cycle values with previous-cycle values; historical cycles are immutable (superseded data is retained, not edited).
4. Every write records provenance (source_url, snippet, retrieved_at) and the prompt version used.
