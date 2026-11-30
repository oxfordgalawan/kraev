import { format } from "date-fns";
import type { PrinterPaperWidthMm, Sale } from "@/lib/types";
import { DEFAULT_PRINTER_PAPER_WIDTH_MM } from "@/lib/types";
import { formatPickupNumber } from "@/lib/pickup-number";
import { displayOrderNumber } from "@/lib/order-number";
import { saleServiceLabel } from "@/lib/order-service-label";
import { kioskMaxWidthPx } from "@/lib/printers/paper-layout";
import {
  CASHIER_RECEIPT_TITLE,
  RECEIPT_DISCLAIMER,
  RECEIPT_LOGO_SRC,
  RECEIPT_THANK_YOU,
} from "@/lib/printers/receipt-branding";
import { kitchenRemarksText } from "@/lib/printers/kitchen-remarks";

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function itemsHtml(sale: Sale): string {
  return sale.items
    .map((item) => {
      const line = `${item.quantity}× ${escapeHtml(item.name)}`;
      const config =
        item.configuration?.length ?
          `<div class="config">${item.configuration.map((c) => `· ${escapeHtml(c.name)} ×${c.quantity}`).join("<br/>")}</div>`
        : "";
      return `<div class="line"><span>${line}</span><span>₱${(item.price * item.quantity).toFixed(2)}</span></div>${config}`;
    })
    .join("");
}

function baseStyles(paperWidthMm: PrinterPaperWidthMm = DEFAULT_PRINTER_PAPER_WIDTH_MM): string {
  const maxPx = kioskMaxWidthPx(paperWidthMm);
  return `
    @page { size: ${paperWidthMm}mm auto; margin: 4mm; }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: ui-monospace, monospace; font-size: 12px; line-height: 1.35; color: #000; padding: 8px; max-width: ${maxPx}px; }
    h1 { font-size: 28px; font-weight: 800; text-align: center; margin: 8px 0; }
    h2 { font-size: 14px; font-weight: 700; text-align: center; margin-bottom: 6px; }
    .meta { text-align: center; font-size: 11px; margin-bottom: 8px; }
    .line { display: flex; justify-content: space-between; gap: 8px; margin: 4px 0; }
    .config { font-size: 10px; padding-left: 8px; color: #444; margin-bottom: 4px; }
    .total { border-top: 1px dashed #000; margin-top: 8px; padding-top: 6px; font-weight: 700; font-size: 14px; }
    .badge { text-align: center; font-size: 11px; font-weight: 600; margin: 4px 0; }
    .kitchen-remarks { margin-top: 10px; padding: 8px; border: 2px solid #000; text-align: left;
      font-size: 12px; line-height: 1.4; }
    .kitchen-remarks strong { display: block; font-size: 11px; letter-spacing: 0.08em;
      text-transform: uppercase; margin-bottom: 4px; }
    @media print { body { background: #fff !important; } }
  `;
}

export function buildKitchenTicketHtml(
  sale: Sale,
  paperWidthMm: PrinterPaperWidthMm = DEFAULT_PRINTER_PAPER_WIDTH_MM,
): string {
  const service = saleServiceLabel(sale) === "dine-in" ? "DINE IN" : "TAKEOUT";
  const pickup = formatPickupNumber(sale.pickupNumber);
  const ref = displayOrderNumber(sale.orderNumber, sale.id);
  const remarks = kitchenRemarksText(sale);
  const remarksBlock = remarks
    ? `<div class="kitchen-remarks"><strong>Remarks</strong>${escapeHtml(remarks).replace(/\n/g, "<br/>")}</div>`
    : "";
  return `<!DOCTYPE html><html><head><meta charset="utf-8"/><style>${baseStyles(paperWidthMm)}</style></head><body>
    <h2>KITCHEN</h2>
    <h1>#${pickup}</h1>
    <div class="badge">${service}</div>
    <div class="meta">${format(sale.createdAt, "MMM d, h:mm a")} · Ref ${ref}</div>
    ${itemsHtml(sale)}
    ${remarksBlock}
  </body></html>`;
}

function cashierReceiptStyles(paperWidthMm: PrinterPaperWidthMm): string {
  const maxPx = kioskMaxWidthPx(paperWidthMm);
  return `
    ${baseStyles(paperWidthMm)}
    body { margin: 0 auto; }
  .receipt { max-width: ${maxPx}px; margin: 0 auto; }
    .logo-wrap { text-align: center; margin-bottom: 6px; }
    .logo { max-width: min(200px, 88%); width: auto; height: auto; max-height: 72px; object-fit: contain; }
    .brand-fallback { font-size: 22px; font-weight: 800; letter-spacing: 0.06em; }
    .receipt-kind { text-align: center; font-size: 10px; font-weight: 600; letter-spacing: 0.14em;
      text-transform: uppercase; color: #444; margin-bottom: 6px; }
    .pickup { font-size: 32px; font-weight: 800; text-align: center; line-height: 1.1; margin: 4px 0 8px; }
    .divider { border: none; border-top: 1px dashed #333; margin: 10px 0; }
    .item-line { display: grid; grid-template-columns: 2.2rem 1fr auto; gap: 6px; align-items: start;
      margin: 5px 0; font-size: 11px; }
    .item-qty { font-weight: 700; text-align: right; }
    .item-amt { font-weight: 600; white-space: nowrap; }
    .totals { margin-top: 4px; }
    .totals .line.total { font-size: 15px; margin-top: 6px; padding-top: 8px; }
    .footer { text-align: center; margin-top: 14px; padding-top: 10px; border-top: 1px dashed #888; }
    .thank-you { font-size: 12px; font-weight: 600; margin-bottom: 6px; }
    .disclaimer { font-size: 9px; line-height: 1.4; color: #444; font-style: italic; max-width: 95%; margin: 0 auto; }
  `;
}

function cashierItemsHtml(sale: Sale): string {
  return sale.items
    .map((item) => {
      const lineTotal = (item.price * item.quantity).toFixed(2);
      const config =
        item.configuration?.length ?
          `<div class="config" style="grid-column:2/4">${item.configuration
            .map((c) => `· ${escapeHtml(c.name)} ×${c.quantity}`)
            .join("<br/>")}</div>`
        : "";
      return `<div class="item-line">
        <span class="item-qty">${item.quantity}×</span>
        <span class="item-name">${escapeHtml(item.name)}</span>
        <span class="item-amt">₱${lineTotal}</span>
        ${config}
      </div>`;
    })
    .join("");
}

export function buildCashierReceiptHtml(
  sale: Sale,
  paperWidthMm: PrinterPaperWidthMm = DEFAULT_PRINTER_PAPER_WIDTH_MM,
): string {
  const service = saleServiceLabel(sale) === "dine-in" ? "Dine-in" : "Takeout";
  const pickup = formatPickupNumber(sale.pickupNumber);
  const ref = displayOrderNumber(sale.orderNumber, sale.id);
  const change =
    sale.paymentMethod === "Cash" && sale.amountPaid > sale.total ?
      `<div class="line"><span>Change</span><span>₱${(sale.amountPaid - sale.total).toFixed(2)}</span></div>`
    : "";

  return `<!DOCTYPE html><html><head><meta charset="utf-8"/><title>Receipt #${pickup}</title>
    <style>${cashierReceiptStyles(paperWidthMm)}</style></head><body>
    <div class="receipt">
      <div class="logo-wrap">
        <img class="logo" src="${RECEIPT_LOGO_SRC}" alt="KRAEV"
          onerror="this.style.display='none';this.nextElementSibling.style.display='block';" />
        <div class="brand-fallback" style="display:none">KRAEV</div>
      </div>
      <p class="receipt-kind">${CASHIER_RECEIPT_TITLE}</p>
      <p class="pickup">#${pickup}</p>
      <div class="badge">${escapeHtml(service)} · ${escapeHtml(sale.paymentMethod)}</div>
      <div class="meta">${format(sale.createdAt, "MMM d, yyyy h:mm a")}<br/>Ref ${escapeHtml(ref)}</div>
      <hr class="divider" />
      ${cashierItemsHtml(sale)}
      ${sale.specialInstructions?.trim() ?
    `<div class="meta" style="margin-top:8px;text-align:left"><strong>Note:</strong> ${escapeHtml(sale.specialInstructions.trim())}</div>`
  : ""}
      <hr class="divider" />
      <div class="totals">
        <div class="line"><span>Subtotal</span><span>₱${sale.subtotal.toFixed(2)}</span></div>
        ${sale.discount > 0 ? `<div class="line"><span>Discount</span><span>-₱${sale.discount.toFixed(2)}</span></div>` : ""}
        <div class="line total"><span>Total</span><span>₱${sale.total.toFixed(2)}</span></div>
        <div class="line"><span>Paid</span><span>₱${sale.amountPaid.toFixed(2)}</span></div>
        ${change}
      </div>
      <p class="footer">
        <span class="thank-you">${RECEIPT_THANK_YOU}</span><br/>
        <span class="disclaimer">${RECEIPT_DISCLAIMER}</span>
      </p>
    </div>
  </body></html>`;
}