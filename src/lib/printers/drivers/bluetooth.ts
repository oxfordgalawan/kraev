import type { PrinterDeviceConfig } from "@/lib/types";
import {
  isBluetoothSupported,
  pairPrinter,
  printEscPos,
  printerTargetFromConfig,
} from "@/lib/printers/bluetooth-escpos";

export { isBluetoothSupported };

export async function pairBluetoothPrinter(): Promise<{
  deviceId: string;
  deviceName: string;
}> {
  const paired = await pairPrinter();
  return { deviceId: paired.id, deviceName: paired.name };
}

export function isUserCancelledPairError(e: unknown): boolean {
  const msg = (e instanceof Error ? e.message : String(e)).toLowerCase();
  return (
    msg.includes("user cancelled") ||
    msg.includes("user canceled") ||
    msg.includes("notfounderror") ||
    (msg.includes("cancel") && msg.includes("chooser"))
  );
}

/** Legacy plain-text ESC/POS over Bluetooth — prefer printEscPos + escpos-sale builders. */
export async function printBluetooth(
  config: PrinterDeviceConfig,
  plainText: string,
): Promise<void> {
  const init = new Uint8Array([0x1b, 0x40]);
  const body = new TextEncoder().encode(plainText + "\n\n");
  const cut = new Uint8Array([0x1d, 0x56, 0x42, 0x00]);
  const bytes = new Uint8Array(init.length + body.length + cut.length);
  bytes.set(init, 0);
  bytes.set(body, init.length);
  bytes.set(cut, init.length + body.length);

  const result = await printEscPos(printerTargetFromConfig(config), bytes);
  if (!result.ok) throw new Error(result.error);
}