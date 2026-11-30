"use client";

import { useEffect, useState } from "react";
import type { PrinterDeviceConfig } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { BluetoothPrinterStatus } from "@/components/bluetooth-printer-status";
import {
  printerTargetFromConfig,
  runtimeDiagnostics,
  warmupBluetoothConnection,
  type BluetoothConnectionState,
  getConnectionState,
  subscribeConnectionState,
} from "@/lib/printers/bluetooth-escpos";

export function BluetoothSettingsSlot({
  config,
  onReconnect,
  onChooseDevice,
  pairing,
}: {
  config: PrinterDeviceConfig;
  onReconnect?: () => void;
  onChooseDevice: () => void;
  pairing?: boolean;
}) {
  const target = printerTargetFromConfig(config);
  const hasSaved = !!(config.bluetoothDeviceId || config.bluetoothDeviceName);
  const [state, setState] = useState<BluetoothConnectionState>("idle");
  const [diagnosticsHint, setDiagnosticsHint] = useState<string | null>(null);
  const [reconnecting, setReconnecting] = useState(false);

  const isBt = config.connection === "bluetooth" && config.enabled && hasSaved;

  useEffect(() => {
    if (!isBt) return;
    return subscribeConnectionState(target, (s) => setState(s));
  }, [isBt, target.printer_id, target.printer_name]);

  useEffect(() => {
    if (!isBt) {
      setDiagnosticsHint(null);
      return;
    }
    let cancelled = false;
    const tick = () => {
      const { state: s } = getConnectionState(target);
      if (s !== "connecting" && s !== "error") {
        setDiagnosticsHint(null);
        return;
      }
      void runtimeDiagnostics(target).then((d) => {
        if (!cancelled && (d.hint || !d.found)) {
          setDiagnosticsHint(d.hint ?? `Allowed devices visible: ${d.visibleCount}`);
        }
      });
    };
    const delay = setTimeout(tick, state === "connecting" ? 8000 : 0);
    if (state === "error") tick();
    return () => {
      cancelled = true;
      clearTimeout(delay);
    };
  }, [isBt, state, target]);

  const handleReconnect = async () => {
    setReconnecting(true);
    try {
      onReconnect?.();
      const result = await warmupBluetoothConnection(target);
      if (!result.ok) setDiagnosticsHint(result.error);
    } finally {
      setReconnecting(false);
    }
  };

  return (
    <div className="space-y-2 rounded-md border p-3 text-sm">
      <div>
        <p className="text-muted-foreground">
          {hasSaved
            ? `Saved printer: ${config.bluetoothDeviceName ?? config.bluetoothDeviceId}`
            : "No printer saved for this slot yet."}
        </p>
        <p className="mt-1 text-xs text-muted-foreground">
          Saved in settings is not the same as live connection — use Reconnect or tap the status pill.
        </p>
      </div>
      <BluetoothPrinterStatus config={config} />
      {diagnosticsHint ? (
        <p className="text-xs text-amber-800 dark:text-amber-200">{diagnosticsHint}</p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="default"
          size="sm"
          disabled={!hasSaved || reconnecting}
          onClick={() => void handleReconnect()}
        >
          {reconnecting ? "Reconnecting…" : "Reconnect"}
        </Button>
        <Button type="button" variant="outline" size="sm" disabled={pairing} onClick={onChooseDevice}>
          Choose device again
        </Button>
      </div>
    </div>
  );
}