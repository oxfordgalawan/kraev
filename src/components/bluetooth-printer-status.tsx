"use client";

import React, { useEffect, useState } from "react";
import type { PrinterDeviceConfig } from "@/lib/types";
import {
  getConnectionState,
  printerTargetFromConfig,
  subscribeConnectionState,
  warmupBluetoothConnection,
  type BluetoothConnectionState,
} from "@/lib/printers/bluetooth-escpos";
import { cn } from "@/lib/utils";

function statusLabel(state: BluetoothConnectionState): string {
  switch (state) {
    case "connected":
      return "Printer ready";
    case "connecting":
      return "Connecting printer…";
    case "error":
      return "Printer offline — tap to retry";
    case "unpaired":
      return "Printer not paired";
    default:
      return "Printer idle";
  }
}

export function BluetoothPrinterStatus({
  config,
  label,
  className,
}: {
  config: PrinterDeviceConfig;
  label?: string;
  className?: string;
}) {
  const target = printerTargetFromConfig(config);
  const [state, setState] = useState<BluetoothConnectionState>("idle");
  const [error, setError] = useState<string | null>(null);

  const hasPairing = !!(config.bluetoothDeviceId || config.bluetoothDeviceName);
  const isBt = config.connection === "bluetooth" && config.enabled && hasPairing;

  useEffect(() => {
    if (!isBt) return;
    return subscribeConnectionState(target, (s, e) => {
      setState(s);
      setError(e);
    });
  }, [isBt, target.printer_id, target.printer_name]);

  useEffect(() => {
    if (!isBt) return;
    const { state: s } = getConnectionState(target);
    setState(s);
  }, [isBt, target.printer_id, target.printer_name]);

  if (!isBt) return null;

  return (
    <button
      type="button"
      onClick={() => void warmupBluetoothConnection(target)}
      className={cn(
        "inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-medium transition-colors",
        state === "connected"
          ? "border-primary/30 bg-primary/10 text-primary"
          : state === "error"
            ? "border-destructive/40 bg-destructive/10 text-destructive"
            : "border-border bg-muted text-muted-foreground",
        className,
      )}
      title={error ?? undefined}
    >
      {label ? <span className="font-semibold text-foreground/80">{label}:</span> : null}
      <span
        className={cn(
          "h-2 w-2 rounded-full",
          state === "connected"
            ? "bg-primary"
            : state === "connecting"
              ? "animate-pulse bg-amber-500"
              : state === "error"
                ? "bg-destructive"
                : "bg-muted-foreground",
        )}
        aria-hidden
      />
      {statusLabel(state)}
    </button>
  );
}