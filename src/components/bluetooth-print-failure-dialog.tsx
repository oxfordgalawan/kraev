"use client";

import { useState } from "react";
import type { PrinterDeviceConfig, StorePrinterSettings } from "@/lib/types";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { pairBluetoothPrinter } from "@/lib/printers/drivers/bluetooth";
import {
  printerTargetFromConfig,
  warmupBluetoothConnection,
} from "@/lib/printers/bluetooth-escpos";
import { saveStorePrinterSettings } from "@/services/printer-settings-service";
import type { PrinterSlot } from "@/lib/printers/types";
import { useToast } from "@/hooks/use-toast";

export type BluetoothPrintFailureState = {
  open: boolean;
  errorText: string;
  slot: PrinterSlot;
  storeId: string;
  settings: StorePrinterSettings;
  onRetryPrint?: () => void | Promise<void>;
};

export function BluetoothPrintFailureDialog({
  state,
  onClose,
  onSettingsPatched,
}: {
  state: BluetoothPrintFailureState | null;
  onClose: () => void;
  onSettingsPatched: (next: StorePrinterSettings) => void;
}) {
  const { toast } = useToast();
  const [repairing, setRepairing] = useState(false);

  if (!state?.open) return null;

  const device: PrinterDeviceConfig = state.slot === "cashier" ? state.settings.cashier : state.settings.kitchen;

  const handleRePair = async () => {
    setRepairing(true);
    try {
      const paired = await pairBluetoothPrinter();
      const next: StorePrinterSettings = {
        ...state.settings,
        [state.slot]: {
          ...device,
          enabled: true,
          connection: "bluetooth",
          bluetoothDeviceId: paired.deviceId,
          bluetoothDeviceName: paired.deviceName,
        },
      };
      await saveStorePrinterSettings(state.storeId, next);
      onSettingsPatched(next);
      const warmup = await warmupBluetoothConnection(printerTargetFromConfig(next[state.slot]));
      if (warmup.ok) {
        toast({ title: `Re-paired ${paired.deviceName}` });
        onClose();
        if (state.onRetryPrint) await state.onRetryPrint();
      } else {
        toast({
          variant: "destructive",
          title: "Re-paired but not connected yet",
          description: warmup.error,
        });
      }
    } catch (e) {
      toast({
        variant: "destructive",
        title: "Could not re-pair",
        description: e instanceof Error ? e.message : "Try again.",
      });
    } finally {
      setRepairing(false);
    }
  };

  const handleReconnect = async () => {
    setRepairing(true);
    try {
      const warmup = await warmupBluetoothConnection(printerTargetFromConfig(device));
      if (warmup.ok) {
        toast({ title: "Printer reconnected" });
        onClose();
        if (state.onRetryPrint) await state.onRetryPrint();
      } else {
        toast({
          variant: "destructive",
          title: "Reconnect failed",
          description: warmup.error,
        });
      }
    } finally {
      setRepairing(false);
    }
  };

  return (
    <AlertDialog open={state.open} onOpenChange={(open) => !open && !repairing && onClose()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Bluetooth printer not available</AlertDialogTitle>
          <AlertDialogDescription className="text-left">
            {state.errorText || "The saved Bluetooth printer could not be reached."}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter className="flex-col gap-2 sm:flex-row">
          <AlertDialogCancel disabled={repairing}>Close</AlertDialogCancel>
          <Button type="button" variant="secondary" disabled={repairing} onClick={() => void handleReconnect()}>
            Reconnect
          </Button>
          <Button type="button" disabled={repairing} onClick={() => void handleRePair()}>
            {repairing ? "Working…" : "Choose device again"}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}