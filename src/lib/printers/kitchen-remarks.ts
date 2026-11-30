import type { Sale } from "@/lib/types";

export function kitchenRemarksText(sale: Sale): string | null {
  const raw = sale.specialInstructions?.trim();
  return raw ? raw : null;
}