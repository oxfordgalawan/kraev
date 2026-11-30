"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { StorePrinterSettings } from "@/lib/types";
import { getStorePrinterSettings } from "@/services/printer-settings-service";
import {
  isBluetoothSupported,
  printerTargetFromConfig,
  startAutoReconnect,
} from "@/lib/printers/bluetooth-escpos";
import {
  BluetoothPrintFailureDialog,
  type BluetoothPrintFailureState,
} from "@/components/bluetooth-print-failure-dialog";
import type { PrinterSlot } from "@/lib/printers/types";
import {
  isBluetoothPrintFailure,
  openCashDrawer,
  printCashierReceipt,
  printKitchenCopy,
  type PrintCashierReceiptOptions,
  type PrintKitchenOptions,
} from "@/lib/printers/print-sale";
import type { Sale } from "@/lib/types";
import { deviceForSlot } from "@/lib/printers/types";

type BluetoothPrinterSessionContextValue = {
  settings: StorePrinterSettings | null;
  storeId: string | null;
  showBluetoothFailure: (params: {
    slot: PrinterSlot;
    errorText: string;
    onRetryPrint?: () => void | Promise<void>;
  }) => void;
  printKitchen: (
    sale: Sale,
    settings?: StorePrinterSettings,
    options?: PrintKitchenOptions,
  ) => Promise<void>;
  printReceipt: (
    sale: Sale,
    settings?: StorePrinterSettings,
    options?: PrintCashierReceiptOptions,
  ) => Promise<void>;
  kickCashDrawer: (settings?: StorePrinterSettings) => Promise<void>;
  reloadSettings: () => Promise<void>;
};

const BluetoothPrinterSessionContext = createContext<BluetoothPrinterSessionContextValue | null>(
  null,
);

function slotUsesBluetooth(settings: StorePrinterSettings, slot: PrinterSlot): boolean {
  const d = deviceForSlot(settings, slot);
  return !!(d?.enabled && d.connection === "bluetooth" && (d.bluetoothDeviceId || d.bluetoothDeviceName));
}

export function BluetoothPrinterSessionProvider({
  storeId,
  children,
}: {
  storeId: string | undefined;
  children: React.ReactNode;
}) {
  const [settings, setSettings] = useState<StorePrinterSettings | null>(null);
  const [failure, setFailure] = useState<BluetoothPrintFailureState | null>(null);

  const reloadSettings = useCallback(async () => {
    if (!storeId) {
      setSettings(null);
      return;
    }
    const loaded = await getStorePrinterSettings(storeId);
    setSettings(loaded);
  }, [storeId]);

  useEffect(() => {
    void reloadSettings();
  }, [reloadSettings]);

  useEffect(() => {
    if (!settings || !isBluetoothSupported()) return;
    const cleanups: (() => void)[] = [];
    for (const slot of ["cashier", "kitchen"] as const) {
      const d = deviceForSlot(settings, slot);
      if (!d || d.connection !== "bluetooth" || !d.enabled) continue;
      if (!d.bluetoothDeviceId && !d.bluetoothDeviceName) continue;
      cleanups.push(startAutoReconnect(printerTargetFromConfig(d)));
    }
    return () => cleanups.forEach((c) => c());
  }, [settings]);

  const showBluetoothFailure = useCallback(
    (params: { slot: PrinterSlot; errorText: string; onRetryPrint?: () => void | Promise<void> }) => {
      if (!storeId || !settings) return;
      setFailure({
        open: true,
        errorText: params.errorText,
        slot: params.slot,
        storeId,
        settings,
        onRetryPrint: params.onRetryPrint,
      });
    },
    [settings, storeId],
  );

  const printKitchen = useCallback(
    async (sale: Sale, overrideSettings?: StorePrinterSettings, options?: PrintKitchenOptions) => {
      const ps = overrideSettings ?? settings ?? undefined;
      if (!storeId || !ps) return;
      try {
        await printKitchenCopy(sale, ps, options);
      } catch (e) {
        if (isBluetoothPrintFailure(e) && slotUsesBluetooth(ps, "kitchen")) {
          showBluetoothFailure({
            slot: "kitchen",
            errorText: e.message,
            onRetryPrint: () => printKitchen(sale, ps, options),
          });
          return;
        }
        throw e;
      }
    },
    [settings, showBluetoothFailure, storeId],
  );

  const printReceipt = useCallback(
    async (
      sale: Sale,
      overrideSettings?: StorePrinterSettings,
      options?: PrintCashierReceiptOptions,
    ) => {
      const ps = overrideSettings ?? settings ?? undefined;
      if (!storeId || !ps) return;
      try {
        await printCashierReceipt(sale, ps, options);
      } catch (e) {
        if (isBluetoothPrintFailure(e) && slotUsesBluetooth(ps, "cashier")) {
          showBluetoothFailure({
            slot: "cashier",
            errorText: e.message,
            onRetryPrint: () => printReceipt(sale, ps, options),
          });
          return;
        }
        throw e;
      }
    },
    [settings, showBluetoothFailure, storeId],
  );

  const kickCashDrawer = useCallback(
    async (overrideSettings?: StorePrinterSettings) => {
      const ps = overrideSettings ?? settings ?? undefined;
      if (!storeId || !ps) {
        throw new Error("Select a store and configure the cashier printer.");
      }
      try {
        await openCashDrawer(ps);
      } catch (e) {
        if (isBluetoothPrintFailure(e) && slotUsesBluetooth(ps, "cashier")) {
          showBluetoothFailure({
            slot: "cashier",
            errorText: e.message,
            onRetryPrint: () => kickCashDrawer(ps),
          });
          return;
        }
        throw e;
      }
    },
    [settings, showBluetoothFailure, storeId],
  );

  const value = useMemo(
    () => ({
      settings,
      storeId: storeId ?? null,
      showBluetoothFailure,
      printKitchen,
      printReceipt,
      kickCashDrawer,
      reloadSettings,
    }),
    [settings, storeId, showBluetoothFailure, printKitchen, printReceipt, kickCashDrawer, reloadSettings],
  );

  return (
    <BluetoothPrinterSessionContext.Provider value={value}>
      {children}
      <BluetoothPrintFailureDialog
        state={failure}
        onClose={() => setFailure(null)}
        onSettingsPatched={(next) => setSettings(next)}
      />
    </BluetoothPrinterSessionContext.Provider>
  );
}

export function useBluetoothPrinterSession(): BluetoothPrinterSessionContextValue | null {
  return useContext(BluetoothPrinterSessionContext);
}
