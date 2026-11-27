/** Parse Supabase timestamptz / ISO strings into Date for UI types. */
export function toDate(value: unknown): Date {
  if (value instanceof Date) return value;
  if (value == null) return new Date();
  if (typeof value === 'string' || typeof value === 'number') {
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? new Date() : d;
  }
  return new Date();
}

export function toIso(d: Date): string {
  return d.toISOString();
}