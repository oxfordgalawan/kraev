import type { PrinterPaperWidthMm, Sale } from "@/lib/types";
import { charsPerLine } from "@/lib/printers/paper-layout";

export function formatMoneyLine(
  label: string,
  amount: number,
  width: number,
  opts?: { negative?: boolean; bold?: boolean },
): string {
  const prefix = opts?.negative ? "-" : "";
  const amt = `${prefix}P${Math.abs(amount).toFixed(2)}`;
  const maxLabel = Math.max(0, width - amt.length - 1);
  const trimmedLabel = label.length > maxLabel ? label.slice(0, maxLabel) : label;
  const pad = width - trimmedLabel.length - amt.length;
  return `${trimmedLabel}${" ".repeat(Math.max(1, pad))}${amt}`;
}

export function receiptTotalsLines(
  sale: Sale,
  paperWidthMm: PrinterPaperWidthMm,
): string[] {
  const w = charsPerLine(paperWidthMm);
  const lines: string[] = [
    formatMoneyLine("Subtotal", sale.subtotal, w),
  ];
  if (sale.discount > 0) {
    lines.push(formatMoneyLine("Discount", sale.discount, w, { negative: true }));
  }
  lines.push(formatMoneyLine("TOTAL", sale.total, w));
  lines.push(formatMoneyLine("Paid", sale.amountPaid, w));
  if (sale.paymentMethod === "Cash" && sale.amountPaid > sale.total) {
    lines.push(formatMoneyLine("Change", sale.amountPaid - sale.total, w));
  }
  return lines;
}