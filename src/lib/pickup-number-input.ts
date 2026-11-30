/** Parse cashier keypad input for customer order number (1–999). */
export function parsePickupInput(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const n = parseInt(trimmed, 10);
  if (!Number.isFinite(n) || n < 1 || n > 999) return null;
  return n;
}