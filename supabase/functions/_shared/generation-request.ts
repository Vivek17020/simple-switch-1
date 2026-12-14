/**
 * Strict request validation for the generation endpoints.
 *
 * Bad input fails loudly with a 400 instead of being silently clamped, so an
 * admin never wonders why they asked for 500 questions and got 50.
 */

import { HttpError } from "./corpus-auth.ts";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function optionalString(value: unknown, field: string, maxLength = 200): string | null {
  if (value === undefined || value === null || value === "") return null;
  if (typeof value !== "string") throw new HttpError(400, `${field} must be a string`);
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (trimmed.length > maxLength) throw new HttpError(400, `${field} exceeds ${maxLength} characters`);
  return trimmed;
}

export function optionalUuid(value: unknown, field: string): string | null {
  const s = optionalString(value, field, 64);
  if (s && !UUID.test(s)) throw new HttpError(400, `${field} must be a valid uuid`);
  return s;
}

export function requireEnum<T extends string>(
  value: unknown,
  field: string,
  allowed: readonly T[],
  fallback: T,
): T {
  const s = optionalString(value, field, 40);
  if (!s) return fallback;
  if (!allowed.includes(s as T)) {
    throw new HttpError(400, `${field} must be one of: ${allowed.join(", ")} (received "${s}")`);
  }
  return s as T;
}

export function requireCount(value: unknown, field: string, max: number, fallback: number): number {
  if (value === undefined || value === null || value === "") return fallback;
  const n = Number(value);
  if (!Number.isFinite(n) || !Number.isInteger(n)) throw new HttpError(400, `${field} must be an integer`);
  if (n < 1) throw new HttpError(400, `${field} must be at least 1`);
  if (n > max) throw new HttpError(400, `${field} must not exceed ${max} per request`);
  return n;
}

export interface ValidatedScope {
  exam_category_id: string | null;
  chapter_id: string | null;
  concept_id: string | null;
  subject: string | null;
}

/** A generation request must be scoped — an unscoped run would sweep the whole corpus. */
export function requireScope(body: Record<string, unknown>): ValidatedScope {
  const scope: ValidatedScope = {
    exam_category_id: optionalUuid(body?.exam_category_id, "exam_category_id"),
    chapter_id: optionalUuid(body?.chapter_id, "chapter_id"),
    concept_id: optionalUuid(body?.concept_id, "concept_id"),
    subject: optionalString(body?.subject, "subject", 120),
  };
  if (!scope.exam_category_id && !scope.chapter_id && !scope.concept_id) {
    throw new HttpError(400, "A scope is required: provide exam_category_id, chapter_id or concept_id");
  }
  return scope;
}
