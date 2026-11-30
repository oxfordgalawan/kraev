"use client";

import type { PrinterPaperWidthMm } from "@/lib/types";
import { RECEIPT_LOGO_SRC } from "@/lib/printers/receipt-branding";

const cache = new Map<string, Promise<number[] | null>>();

function logoTargetWidthPx(paper: PrinterPaperWidthMm): number {
  return paper === 90 ? 384 : 288;
}

/** GS v 0 — 1-bit raster bitmap (normal density). */
function encodeGsV0Raster(rows: Uint8Array[], widthPx: number, heightPx: number): number[] {
  const bytesPerRow = (widthPx + 7) >> 3;
  const out: number[] = [0x1d, 0x76, 0x30, 0, bytesPerRow & 0xff, (bytesPerRow >> 8) & 0xff, heightPx & 0xff, (heightPx >> 8) & 0xff];
  for (const row of rows) {
    for (let i = 0; i < bytesPerRow; i++) out.push(row[i] ?? 0);
  }
  return out;
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Receipt logo failed to load"));
    img.src = url;
  });
}

function imageToRaster(
  img: HTMLImageElement,
  targetWidth: number,
  threshold = 160,
): { rows: Uint8Array[]; width: number; height: number } {
  const scale = Math.min(1, targetWidth / img.naturalWidth);
  const w = Math.max(1, Math.round(img.naturalWidth * scale));
  const h = Math.max(1, Math.round(img.naturalHeight * scale));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas not available");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(img, 0, 0, w, h);
  const data = ctx.getImageData(0, 0, w, h).data;
  const bytesPerRow = (w + 7) >> 3;
  const rows: Uint8Array[] = [];
  for (let y = 0; y < h; y++) {
    const row = new Uint8Array(bytesPerRow);
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const alpha = data[i + 3];
      if (alpha < 32) continue;
      const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
      if (lum < threshold) {
        const byteIdx = x >> 3;
        row[byteIdx] |= 1 << (7 - (x & 7));
      }
    }
    rows.push(row);
  }
  return { rows, width: w, height: h };
}

/** Cached ESC/POS raster bytes for the receipt logo, or `null` if load/decode fails. */
export function getReceiptLogoRasterEscPos(paperWidthMm: PrinterPaperWidthMm): Promise<number[] | null> {
  if (typeof window === "undefined") return Promise.resolve(null);
  const url = new URL(RECEIPT_LOGO_SRC, window.location.origin).href;
  const key = `${paperWidthMm}:${url}`;
  let pending = cache.get(key);
  if (!pending) {
    pending = (async () => {
      try {
        const img = await loadImage(url);
        const { rows, width, height } = imageToRaster(img, logoTargetWidthPx(paperWidthMm));
        return encodeGsV0Raster(rows, width, height);
      } catch {
        return null;
      }
    })();
    cache.set(key, pending);
  }
  return pending;
}