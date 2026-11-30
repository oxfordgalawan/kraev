"use client";

import { BluetoothPrinterStatus } from "@/components/bluetooth-printer-status";
import { useBluetoothPrinterSession } from "@/context/bluetooth-printer-session-context";
import { deviceForSlot } from "@/lib/printers/types";

function slotUsesBluetooth(
  settings: NonNullable<ReturnType<typeof useBluetoothPrinterSession>>["settings"],
  slot: "cashier" | "kitchen",
): boolean {
  if (!settings) return false;
  const d = deviceForSlot(settings, slot);
  return !!(d?.enabled && d.connection === "bluetooth" && (d.bluetoothDeviceId || d.bluetoothDeviceName));
}

export function PosBluetoothPrinterStatus({ className }: { className?: string }) {
  const session = useBluetoothPrinterSession();
  const settings = session?.settings;
  if (!settings) return null;

  const showCashier = slotUsesBluetooth(settings, "cashier");
  const showKitchen = slotUsesBluetooth(settings, "kitchen");
  if (!showCashier && !showKitchen) return null;

  return (
    <div className={className}>
      <div className="flex flex-wrap gap-1.5">
        {showCashier ? <BluetoothPrinterStatus config={settings.cashier} label="Cashier" /> : null}
        {showKitchen ? <BluetoothPrinterStatus config={settings.kitchen} label="Kitchen" /> : null}
      </div>
    </div>
  );
}