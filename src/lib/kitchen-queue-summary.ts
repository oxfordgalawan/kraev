import type { KitchenQueueEntry } from "@/lib/types";

export function summarizeKitchenQueuePending(entries: KitchenQueueEntry[]): string {
  const totals = new Map<string, number>();
  for (const entry of entries) {
    for (const line of entry.items) {
      const key = line.name.trim();
      if (!key) continue;
      totals.set(key, (totals.get(key) ?? 0) + line.quantity);
    }
  }
  const parts = [...totals.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([name, qty]) => `${qty}x ${name}`);
  return parts.join(", ");
}