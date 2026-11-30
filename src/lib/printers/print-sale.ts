import type { Sale, StorePrinterSettings } from "@/lib/types";
import { resolvePaperWidthMm } from "@/lib/types";
import { buildCashierReceiptHtml, buildKitchenTicketHtml } from "./templates";
import { deviceForSlot, type PrinterSlot } from "./types";
import { printHtmlKiosk } from "./drivers/kiosk";
import { printUsb, printUsbRaw } from "./drivers/usb";
import { printIp, printIpRaw } from "./drivers/ip";
import {
  printEscPos,
  printerTargetFromConfig,
  waitIfBluetoothConnecting,
} from "./bluetooth-escpos";
import {
  buildCashDrawerKickEscPos,
  buildKitchenEscPos,
  buildReceiptEscPos,
  buildTestEscPos,
} from "./escpos-sale";
import { getReceiptLogoRasterEscPos } from "./escpos-raster-logo";
import { formatPickupNumber } from "@/lib/pickup-number";
import { saleServiceLabel } from "@/lib/order-service-label";
import { charsPerLine, ruleLine } from "@/lib/printers/paper-layout";
import { RECEIPT_DISCLAIMER, RECEIPT_THANK_YOU } from "@/lib/printers/receipt-branding";
import { receiptTotalsLines } from "@/lib/printers/receipt-layout";
import { kitchenRemarksText } from "@/lib/printers/kitchen-remarks";
import { upsertKitchenQueueFromSale } from "@/services/kitchen-queue-service";

export type PrintKitchenOptions = {
  skipQueue?: boolean;
  cashierName?: string | null;
};

export class BluetoothPrintFailure extends Error {
  readonly slot: PrinterSlot;
  readonly bluetooth: boolean;

  constructor(message: string, slot: PrinterSlot) {
    super(message);
    this.name = "BluetoothPrintFailure";
    this.slot = slot;
    this.bluetooth = true;
  }
}

function saleToPlainText(sale: Sale, kind: "kitchen" | "receipt", settings?: StorePrinterSettings): string {
  const paper = resolvePaperWidthMm(settings);
  const HR = ruleLine(paper).trim();
  const pickup = formatPickupNumber(sale.pickupNumber);
  const service = saleServiceLabel(sale) === "dine-in" ? "DINE IN" : "TAKEOUT";
  if (kind === "kitchen") {
    const lines = sale.items.map(
      (i) => `${i.quantity}x ${i.name}  ${(i.price * i.quantity).toFixed(2)}`,
    );
    const remarks = kitchenRemarksText(sale);
    const out = ["KITCHEN", `#${pickup}`, service, HR, ...lines];
    if (remarks) out.push(HR, "REMARKS:", remarks);
    out.push(HR, `TOTAL: ${sale.total.toFixed(2)}`);
    return out.join("\n");
  }
  const lines = sale.items.map(
    (i) => `${i.quantity}x ${i.name}  ${(i.price * i.quantity).toFixed(2)}`,
  );
  const totals = receiptTotalsLines(sale, paper);
  return [
    "KRAEV",
    "CASHIER COPY",
    `#${pickup}`,
    service,
    sale.paymentMethod,
    HR,
    ...lines,
    HR,
    ...totals,
    "",
    RECEIPT_THANK_YOU,
    RECEIPT_DISCLAIMER,
  ].join("\n");
}

function toTarget(device: Parameters<typeof printerTargetFromConfig>[0]) {
  return printerTargetFromConfig(device);
}

async function printBluetoothSlot(
  device: NonNullable<ReturnType<typeof deviceForSlot>>,
  sale: Sale,
  kind: "kitchen" | "receipt",
  slot: PrinterSlot,
  settings?: StorePrinterSettings,
): Promise<void> {
  const paper = resolvePaperWidthMm(settings);
  await waitIfBluetoothConnecting(toTarget(device));
  const logoRaster =
    kind === "receipt" ? await getReceiptLogoRasterEscPos(paper).catch(() => null) : null;
  const bytes =
    kind === "kitchen"
      ? buildKitchenEscPos(sale, paper)
      : buildReceiptEscPos(sale, paper, logoRaster ?? undefined);
  const result = await printEscPos(toTarget(device), bytes);
  if (!result.ok) throw new BluetoothPrintFailure(result.error, slot);
}

async function printToSlot(
  settings: StorePrinterSettings | undefined,
  slot: PrinterSlot,
  sale: Sale,
  kind: "kitchen" | "receipt",
): Promise<void> {
  const device = deviceForSlot(settings, slot);
  const paper = resolvePaperWidthMm(settings);
  const html =
    kind === "kitchen" ? buildKitchenTicketHtml(sale, paper) : buildCashierReceiptHtml(sale, paper);
  const plain = saleToPlainText(sale, kind, settings);
  const title = kind === "kitchen" ? "Kitchen" : "Receipt";

  if (!device?.enabled) {
    if (settings?.kioskPrinting) {
      await printHtmlKiosk(html, title);
    }
    return;
  }

  switch (device.connection) {
    case "bluetooth":
      await printBluetoothSlot(device, sale, kind, slot, settings);
      break;
    case "usb":
      await printUsb(device, plain);
      break;
    case "ip":
      await printIp(device, plain);
      break;
    default:
      if (settings?.kioskPrinting) {
        await printHtmlKiosk(html, title);
      }
  }
}

export async function printKitchenCopy(
  sale: Sale,
  settings?: StorePrinterSettings,
  options?: PrintKitchenOptions,
): Promise<void> {
  if (!options?.skipQueue) {
    await upsertKitchenQueueFromSale(sale, options?.cashierName);
  }
  await printToSlot(settings, "kitchen", sale, "kitchen");
}

async function sendCashDrawerKick(settings?: StorePrinterSettings): Promise<void> {
  const device = deviceForSlot(settings, "cashier");
  if (!device?.enabled) {
    throw new Error("Cashier printer is not configured or enabled.");
  }

  const bytes = buildCashDrawerKickEscPos();

  switch (device.connection) {
    case "bluetooth": {
      await waitIfBluetoothConnecting(toTarget(device));
      const result = await printEscPos(toTarget(device), bytes);
      if (!result.ok) throw new BluetoothPrintFailure(result.error, "cashier");
      break;
    }
    case "usb":
      await printUsbRaw(device, bytes);
      break;
    case "ip":
      await printIpRaw(device, bytes);
      break;
    default:
      throw new Error("Cash drawer requires a Bluetooth, USB, or network cashier printer.");
  }
}

/** Manual drawer open from POS / Orders (does not depend on auto-kick setting). */
export async function openCashDrawer(settings?: StorePrinterSettings): Promise<void> {
  await sendCashDrawerKick(settings);
}

async function kickCashDrawerIfEnabled(settings?: StorePrinterSettings): Promise<void> {
  if (!settings?.kickDrawerAfterCashierPrint) return;
  try {
    await sendCashDrawerKick(settings);
  } catch {
    /* optional after receipt */
  }
}

export type PrintCashierReceiptOptions = {
  /** Default true for checkout; use false when reprinting from Orders. */
  kickDrawer?: boolean;
};

export async function printCashierReceipt(
  sale: Sale,
  settings?: StorePrinterSettings,
  options?: PrintCashierReceiptOptions,
): Promise<void> {
  await printToSlot(settings, "cashier", sale, "receipt");
  if (options?.kickDrawer !== false) {
    await kickCashDrawerIfEnabled(settings);
  }
}

export async function printTestPage(
  slot: PrinterSlot,
  settings: StorePrinterSettings,
): Promise<void> {
  const device = deviceForSlot(settings, slot);
  const paper = resolvePaperWidthMm(settings);
  const label = slot === "cashier" ? "Cashier" : "Kitchen";
  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"/><style>
    @page { size: ${paper}mm auto; margin: 4mm; }
    body { font-family:monospace;padding:12px;max-width:${charsPerLine(paper) * 7}px}
  </style></head><body><h2>${label} test</h2><p>${paper}mm · Printer OK</p></body></html>`;
  const plain = `${label.toUpperCase()} TEST\n${paper}mm · Printer OK`;

  if (!device?.enabled) {
    if (settings.kioskPrinting) {
      await printHtmlKiosk(html, `${label} test`);
    }
    return;
  }

  switch (device.connection) {
    case "bluetooth": {
      await waitIfBluetoothConnecting(toTarget(device));
      const logoRaster =
        slot === "cashier" ? await getReceiptLogoRasterEscPos(paper).catch(() => null) : null;
      const result = await printEscPos(
        toTarget(device),
        buildTestEscPos(label, paper, logoRaster ?? undefined),
      );
      if (!result.ok) throw new BluetoothPrintFailure(result.error, slot);
      break;
    }
    case "usb":
      await printUsb(device, plain);
      break;
    case "ip":
      await printIp(device, plain);
      break;
    default:
      if (settings.kioskPrinting) {
        await printHtmlKiosk(html, `${label} test`);
      }
  }
}

export function isBluetoothPrintFailure(e: unknown): e is BluetoothPrintFailure {
  return e instanceof BluetoothPrintFailure;
}