import { format } from "date-fns";
import type { PrinterPaperWidthMm, Sale } from "@/lib/types";
import { DEFAULT_PRINTER_PAPER_WIDTH_MM } from "@/lib/types";
import { formatPickupNumber } from "@/lib/pickup-number";
import { displayOrderNumber } from "@/lib/order-number";
import { saleServiceLabel } from "@/lib/order-service-label";
import { charsPerLine, ruleLine } from "@/lib/printers/paper-layout";
import {
  CASHIER_RECEIPT_TITLE,
  RECEIPT_DISCLAIMER,
  RECEIPT_THANK_YOU,
} from "@/lib/printers/receipt-branding";
import { receiptTotalsLines } from "@/lib/printers/receipt-layout";
import { kitchenRemarksText } from "@/lib/printers/kitchen-remarks";

function textEncoder() {
  return new TextEncoder();
}

function escPosInit(): number[] {
  return [0x1b, 0x40];
}
function escPosAlign(align: "left" | "center" | "right"): number[] {
  const n = align === "left" ? 0 : align === "center" ? 1 : 2;
  return [0x1b, 0x61, n];
}
function escPosBold(on: boolean): number[] {
  return [0x1b, 0x45, on ? 1 : 0];
}
function escPosDoubleSize(on: boolean): number[] {
  return [0x1d, 0x21, on ? 0x11 : 0x00];
}
function escPosFeed(lines: number): number[] {
  return [0x1b, 0x64, Math.max(0, Math.min(255, lines))];
}
function escPosCut(): number[] {
  return [0x1d, 0x56, 0x42, 0x00];
}
function escPosText(s: string): number[] {
  return Array.from(textEncoder().encode(s));
}

function appendItemLines(
  b: number[],
  sale: Sale,
  paperWidthMm: PrinterPaperWidthMm = DEFAULT_PRINTER_PAPER_WIDTH_MM,
) {
  const width = charsPerLine(paperWidthMm);
  for (const item of sale.items) {
    const lineTotal = (item.price * item.quantity).toFixed(2);
    const qty = `${item.quantity}x`;
    const amt = `P${lineTotal}`;
    const nameMax = Math.max(8, width - qty.length - amt.length - 2);
    let name = item.name;
    if (name.length > nameMax) name = `${name.slice(0, nameMax - 1)}…`;
    const gap = width - qty.length - 1 - name.length - amt.length;
    b.push(...escPosText(`${qty} ${name}${" ".repeat(Math.max(1, gap))}${amt}\n`));
    if (item.configuration?.length) {
      for (const c of item.configuration) {
        b.push(...escPosText(`  · ${c.name} x${c.quantity}\n`));
      }
    }
  }
}

export function buildKitchenEscPos(
  sale: Sale,
  paperWidthMm: PrinterPaperWidthMm = DEFAULT_PRINTER_PAPER_WIDTH_MM,
): Uint8Array {
  const service = saleServiceLabel(sale) === "dine-in" ? "DINE IN" : "TAKEOUT";
  const pickup = formatPickupNumber(sale.pickupNumber);
  const ref = displayOrderNumber(sale.orderNumber, sale.id);
  const HR = ruleLine(paperWidthMm);
  const b: number[] = [];

  b.push(...escPosInit());
  b.push(...escPosAlign("center"));
  b.push(...escPosBold(true));
  b.push(...escPosText("KITCHEN\n"));
  b.push(...escPosBold(false));
  b.push(...escPosDoubleSize(true));
  b.push(...escPosBold(true));
  b.push(...escPosText(`#${pickup}\n`));
  b.push(...escPosBold(false));
  b.push(...escPosDoubleSize(false));
  b.push(...escPosText(`${service}\n`));
  b.push(...escPosText(`${format(sale.createdAt, "MMM d, h:mm a")}\n`));
  b.push(...escPosText(`Ref ${ref}\n`));
  b.push(...escPosAlign("left"));
  b.push(...escPosText(HR));
  appendItemLines(b, sale, paperWidthMm);
  const remarks = kitchenRemarksText(sale);
  if (remarks) {
    b.push(...escPosText(HR));
    b.push(...escPosBold(true));
    b.push(...escPosText("REMARKS\n"));
    b.push(...escPosBold(false));
    for (const line of remarks.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (trimmed) b.push(...escPosText(`${trimmed}\n`));
    }
  }
  b.push(...escPosFeed(3));
  b.push(...escPosCut());
  return new Uint8Array(b);
}

export function buildReceiptEscPos(
  sale: Sale,
  paperWidthMm: PrinterPaperWidthMm = DEFAULT_PRINTER_PAPER_WIDTH_MM,
  logoRaster?: number[],
): Uint8Array {
  const service = saleServiceLabel(sale) === "dine-in" ? "Dine-in" : "Takeout";
  const pickup = formatPickupNumber(sale.pickupNumber);
  const ref = displayOrderNumber(sale.orderNumber, sale.id);
  const HR = ruleLine(paperWidthMm);
  const b: number[] = [];

  b.push(...escPosInit());
  b.push(...escPosAlign("center"));
  if (logoRaster?.length) {
    b.push(...logoRaster);
    b.push(...escPosFeed(1));
  } else {
    b.push(...escPosBold(true));
    b.push(...escPosDoubleSize(true));
    b.push(...escPosText("KRAEV\n"));
    b.push(...escPosDoubleSize(false));
    b.push(...escPosBold(false));
  }
  b.push(...escPosText(`${CASHIER_RECEIPT_TITLE}\n`));
  b.push(...escPosFeed(1));
  b.push(...escPosDoubleSize(true));
  b.push(...escPosBold(true));
  b.push(...escPosText(`#${pickup}\n`));
  b.push(...escPosBold(false));
  b.push(...escPosDoubleSize(false));
  b.push(...escPosText(`${service} · ${sale.paymentMethod}\n`));
  b.push(...escPosText(`${format(sale.createdAt, "MMM d, yyyy h:mm a")}\n`));
  b.push(...escPosText(`Ref ${ref}\n`));
  b.push(...escPosAlign("left"));
  b.push(...escPosText(HR));
  appendItemLines(b, sale, paperWidthMm);
  if (sale.specialInstructions?.trim()) {
    b.push(...escPosText(HR));
    b.push(...escPosBold(true));
    b.push(...escPosText(`Note: ${sale.specialInstructions.trim()}\n`));
    b.push(...escPosBold(false));
  }
  b.push(...escPosText(HR));
  for (const [i, line] of receiptTotalsLines(sale, paperWidthMm).entries()) {
    const isTotal = line.startsWith("TOTAL");
    if (isTotal) b.push(...escPosBold(true));
    b.push(...escPosText(`${line}\n`));
    if (isTotal) b.push(...escPosBold(false));
  }
  b.push(...escPosAlign("center"));
  b.push(...escPosFeed(1));
  b.push(...escPosText(`${RECEIPT_THANK_YOU}\n`));
  b.push(...escPosFeed(1));
  b.push(...escPosText(`${RECEIPT_DISCLAIMER}\n`));
  b.push(...escPosFeed(3));
  b.push(...escPosCut());
  return new Uint8Array(b);
}

/** ESC p — drawer kick on pin 2 (connector pin 2), ~50ms on / ~500ms off. */
export function buildCashDrawerKickEscPos(): Uint8Array {
  return new Uint8Array([0x1b, 0x70, 0x00, 0x19, 0xfa]);
}

export function buildTestEscPos(
  label: string,
  paperWidthMm: PrinterPaperWidthMm = DEFAULT_PRINTER_PAPER_WIDTH_MM,
  logoRaster?: number[],
): Uint8Array {
  const b: number[] = [];
  b.push(...escPosInit());
  b.push(...escPosAlign("center"));
  if (logoRaster?.length) {
    b.push(...logoRaster);
    b.push(...escPosFeed(1));
  }
  b.push(...escPosBold(true));
  b.push(...escPosText(`${label.toUpperCase()} TEST\n`));
  b.push(...escPosBold(false));
  b.push(...escPosText(`${paperWidthMm}mm · Printer OK\n`));
  b.push(...escPosFeed(3));
  b.push(...escPosCut());
  return new Uint8Array(b);
}