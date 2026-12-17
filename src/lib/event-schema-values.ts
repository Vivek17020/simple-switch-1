/** JSON-LD uses only real ISO dates and HTTP(S) links; never inferred registration dates. */
export function eventSchemaDate(value: string | null): string | undefined {
  if (!value || !/^\d{4}-\d{2}-\d{2}(?:T.*)?$/.test(value)) return undefined;
  const day = value.slice(0, 10);
  const calendarDate = new Date(`${day}T00:00:00Z`);
  if (!Number.isFinite(calendarDate.getTime()) || calendarDate.toISOString().slice(0, 10) !== day) return undefined;
  if (!Number.isFinite(Date.parse(value))) return undefined;
  return value;
}

export function eventSchemaUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:" ? url.toString() : null;
  } catch {
    return null;
  }
}
