import type { PrinterPaperWidthMm } from "@/lib/types";
import { DEFAULT_PRINTER_PAPER_WIDTH_MM } from "@/lib/types";

/** Approximate monospace chars per line for 12px thermal font. */
export function charsPerLine(paperWidthMm: PrinterPaperWidthMm = DEFAULT_PRINTER_PAPER_WIDTH_MM): number {
  return paperWidthMm === 90 ? 48 : 32;
}

export function ruleLine(paperWidthMm: PrinterPaperWidthMm = DEFAULT_PRINTER_PAPER_WIDTH_MM): string {
  return `${"-".repeat(charsPerLine(paperWidthMm))}\n`;
}

export function kioskMaxWidthPx(paperWidthMm: PrinterPaperWidthMm = DEFAULT_PRINTER_PAPER_WIDTH_MM): number {
  return paperWidthMm === 90 ? 340 : 226;
}