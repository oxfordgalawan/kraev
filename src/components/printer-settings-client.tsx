"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from "@/context/auth-context";
import {
  DEFAULT_STORE_PRINTER_SETTINGS,
  type PrinterConnectionType,
  type PrinterDeviceConfig,
  type PrinterPaperWidthMm,
  type StorePrinterSettings,
} from "@/lib/types";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import {
  getStorePrinterSettings,
  saveStorePrinterSettings,
} from "@/services/printer-settings-service";
import { getStore } from "@/services/store-service";
import { printTestPage, isBluetoothPrintFailure } from "@/lib/printers/print-sale";
import {
  pairBluetoothPrinter,
  isBluetoothSupported,
  isUserCancelledPairError,
} from "@/lib/printers/drivers/bluetooth";
import {
  startAutoReconnect,
  printerTargetFromConfig,
  warmupBluetoothConnection,
} from "@/lib/printers/bluetooth-escpos";
import { BluetoothSettingsSlot } from "@/components/bluetooth-settings-slot";
import { CakeLoader } from "@/components/cake-loader";
import { UsbPrinterSelect } from "@/components/usb-printer-select";
import { ChromeBluetoothFlagLink } from "@/components/chrome-bluetooth-flag-link";

function PrinterSlotForm({
  title,
  config,
  onChange,
  onTest,
  onChooseDevice,
  choosingDevice,
}: {
  title: string;
  config: PrinterDeviceConfig;
  onChange: (next: PrinterDeviceConfig) => void;
  onTest: () => void;
  onChooseDevice: () => void;
  choosingDevice?: boolean;
}) {
  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base">{title}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex items-center justify-between gap-4">
          <Label htmlFor={`${title}-enabled`}>Enabled</Label>
          <Switch
            id={`${title}-enabled`}
            checked={config.enabled}
            onCheckedChange={(enabled) => onChange({ ...config, enabled })}
          />
        </div>
        <div className="space-y-2">
          <Label>Connection</Label>
          <Select
            value={config.connection}
            onValueChange={(v) =>
              onChange({ ...config, connection: v as PrinterConnectionType })
            }
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="usb">USB</SelectItem>
              <SelectItem value="bluetooth">Bluetooth</SelectItem>
              <SelectItem value="ip">IP (network)</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {config.connection === "usb" ? (
          <UsbPrinterSelect config={config} onChange={onChange} />
        ) : null}

        {config.connection === "bluetooth" ? (
          <BluetoothSettingsSlot
            config={config}
            pairing={choosingDevice}
            onChooseDevice={onChooseDevice}
          />
        ) : null}

        {config.connection === "ip" ? (
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-2">
              <Label>Host</Label>
              <Input
                placeholder="192.168.1.50"
                value={config.ipHost ?? ""}
                onChange={(e) => onChange({ ...config, ipHost: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label>Port</Label>
              <Input
                type="number"
                placeholder="9100"
                value={config.ipPort ?? 9100}
                onChange={(e) =>
                  onChange({ ...config, ipPort: parseInt(e.target.value, 10) || 9100 })
                }
              />
            </div>
          </div>
        ) : null}

        <Button type="button" variant="secondary" size="sm" onClick={onTest}>
          Test print
        </Button>
      </CardContent>
    </Card>
  );
}

export function PrinterSettingsClient() {
  const { currentStore, setCurrentStore } = useAuth();
  const { toast } = useToast();
  const [settings, setSettings] = useState<StorePrinterSettings>({
    ...DEFAULT_STORE_PRINTER_SETTINGS,
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [choosingSlot, setChoosingSlot] = useState<"cashier" | "kitchen" | null>(null);
  const settingsDirtyRef = useRef(false);

  useEffect(() => {
    if (!currentStore?.id) return;
    let cancelled = false;
    settingsDirtyRef.current = false;
    setLoading(true);
    void getStorePrinterSettings(currentStore.id)
      .then((loaded) => {
        if (cancelled || settingsDirtyRef.current) return;
        setSettings(loaded);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [currentStore?.id]);

  const markDirty = useCallback(() => {
    settingsDirtyRef.current = true;
  }, []);

  const persistSettings = useCallback(
    async (next: StorePrinterSettings, message = "Printer settings saved") => {
      if (!currentStore) return;
      setSaving(true);
      try {
        await saveStorePrinterSettings(currentStore.id, next);
        setSettings(next);
        settingsDirtyRef.current = true;
        const updated = await getStore(currentStore.id);
        if (updated) setCurrentStore(updated);
        toast({ title: message });
      } catch (e) {
        toast({
          variant: "destructive",
          title: "Could not save",
          description: e instanceof Error ? e.message : "Try again.",
        });
        throw e;
      } finally {
        setSaving(false);
      }
    },
    [currentStore, setCurrentStore, toast],
  );

  const applySlotPair = useCallback(
    async (slot: "cashier" | "kitchen", p: { deviceId: string; deviceName: string }) => {
      markDirty();
      const next: StorePrinterSettings = {
        ...settings,
        [slot]: {
          ...settings[slot],
          enabled: true,
          connection: "bluetooth",
          bluetoothDeviceId: p.deviceId,
          bluetoothDeviceName: p.deviceName,
        },
      };
      setSettings(next);
      await persistSettings(next, "Bluetooth printer saved");
      const warmup = await warmupBluetoothConnection(printerTargetFromConfig(next[slot]));
      if (warmup.ok) {
        toast({ title: "Printer ready", description: "Bluetooth connection established." });
      } else {
        toast({
          variant: "destructive",
          title: "Saved but not connected yet",
          description: warmup.error,
        });
      }
    },
    [markDirty, persistSettings, settings, toast],
  );

  const chooseDeviceForSlot = useCallback(
    (slot: "cashier" | "kitchen") => {
      const hadSaved = !!(
        settings[slot].bluetoothDeviceId || settings[slot].bluetoothDeviceName
      );
      setChoosingSlot(slot);
      void pairBluetoothPrinter()
        .then((p) => applySlotPair(slot, p))
        .catch((e) => {
          if (hadSaved && isUserCancelledPairError(e)) {
            toast({
              title: "Selection cancelled",
              description: "Use Reconnect if the printer is already saved.",
            });
            return;
          }
          toast({
            variant: "destructive",
            title: "Bluetooth setup failed",
            description: e instanceof Error ? e.message : "Try again.",
          });
        })
        .finally(() => setChoosingSlot(null));
    },
    [applySlotPair, settings, toast],
  );

  useEffect(() => {
    if (!isBluetoothSupported()) return;
    const cleanups: (() => void)[] = [];
    for (const slot of [settings.cashier, settings.kitchen] as const) {
      if (slot.connection !== "bluetooth" || !slot.enabled) continue;
      if (!slot.bluetoothDeviceId && !slot.bluetoothDeviceName) continue;
      cleanups.push(startAutoReconnect(printerTargetFromConfig(slot)));
    }
    return () => cleanups.forEach((c) => c());
  }, [
    settings.cashier.connection,
    settings.cashier.enabled,
    settings.cashier.bluetoothDeviceId,
    settings.cashier.bluetoothDeviceName,
    settings.kitchen.connection,
    settings.kitchen.enabled,
    settings.kitchen.bluetoothDeviceId,
    settings.kitchen.bluetoothDeviceName,
  ]);

  const save = async () => {
    markDirty();
    await persistSettings(settings);
  };

  const runTest = (slot: "cashier" | "kitchen") => {
    void printTestPage(slot, settings).catch((e) => {
      if (isBluetoothPrintFailure(e)) {
        toast({
          variant: "destructive",
          title: "Test print failed",
          description: e.message,
        });
        return;
      }
      toast({ variant: "destructive", title: "Test failed", description: e instanceof Error ? e.message : "Try again." });
    });
  };

  if (!currentStore) {
    return <p className="text-muted-foreground">Select a store first.</p>;
  }

  if (loading) {
    return (
      <div className="flex justify-center py-16">
        <CakeLoader />
      </div>
    );
  }

  const paperWidth = settings.paperWidthMm ?? 60;

  return (
    <div className="mx-auto max-w-3xl space-y-6 p-4 sm:p-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Printers</h1>
        <p className="text-sm text-muted-foreground">
          Save the Bluetooth device once per slot, then use <strong className="font-medium text-foreground">Reconnect</strong> or the status pill until it shows{" "}
          <strong className="font-medium text-foreground">Printer ready</strong>.
        </p>
        <ChromeBluetoothFlagLink className="mt-3" />
      </div>

      <Card>
        <CardContent className="space-y-4 pt-6">
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="font-medium">Kiosk printing</p>
              <p className="text-xs text-muted-foreground">
                Browser print dialog when a slot is disabled or not using Bluetooth/USB/IP.
              </p>
            </div>
            <Switch
              checked={!!settings.kioskPrinting}
              onCheckedChange={(kioskPrinting) => {
                markDirty();
                setSettings((s) => ({ ...s, kioskPrinting }));
              }}
            />
          </div>
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="font-medium">Kick cash drawer</p>
              <p className="text-xs text-muted-foreground">
                Open the drawer on the cashier printer after each receipt (Bluetooth, USB, or IP).
              </p>
            </div>
            <Switch
              checked={!!settings.kickDrawerAfterCashierPrint}
              onCheckedChange={(kickDrawerAfterCashierPrint) => {
                markDirty();
                setSettings((s) => ({ ...s, kickDrawerAfterCashierPrint }));
              }}
            />
          </div>
          <div className="space-y-2">
            <Label>Paper width</Label>
            <Select
              value={String(paperWidth)}
              onValueChange={(v) => {
                markDirty();
                setSettings((s) => ({
                  ...s,
                  paperWidthMm: Number(v) as PrinterPaperWidthMm,
                }));
              }}
            >
              <SelectTrigger className="max-w-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="60">60 mm</SelectItem>
                <SelectItem value="90">90 mm</SelectItem>
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">
              Applies to Bluetooth, USB, IP, and kiosk layout for this store.
            </p>
          </div>
        </CardContent>
      </Card>

      <PrinterSlotForm
        title="Cashier printer"
        config={settings.cashier}
        choosingDevice={choosingSlot === "cashier"}
        onChange={(cashier) => {
          markDirty();
          setSettings((s) => ({ ...s, cashier }));
        }}
        onTest={() => runTest("cashier")}
        onChooseDevice={() => chooseDeviceForSlot("cashier")}
      />

      <PrinterSlotForm
        title="Kitchen printer"
        config={settings.kitchen}
        choosingDevice={choosingSlot === "kitchen"}
        onChange={(kitchen) => {
          markDirty();
          setSettings((s) => ({ ...s, kitchen }));
        }}
        onTest={() => runTest("kitchen")}
        onChooseDevice={() => chooseDeviceForSlot("kitchen")}
      />

      <Button type="button" onClick={() => void save()} disabled={saving}>
        {saving ? "Saving…" : "Save settings"}
      </Button>
    </div>
  );
}