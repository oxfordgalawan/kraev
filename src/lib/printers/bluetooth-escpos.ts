"use client";

/**
 * Web Bluetooth ESC/POS printing — adapted from Lifehub queuing
 * (https://github.com/arkwaretechnologies/lifehub-queuing/src/print/bluetoothPrinter.ts)
 */

export type PrinterTarget = {
  printer_id?: string | null;
  printer_name?: string | null;
};

export type PairedPrinter = { id: string; name: string };
export type PrintResult = { ok: true } | { ok: false; error: string };

export type BluetoothConnectionState =
  | "idle"
  | "unpaired"
  | "connecting"
  | "connected"
  | "error";

const SERVICE_UUIDS: BluetoothServiceUUID[] = [
  0x18f0,
  0xff00,
  0xffe0,
  0xfee7,
  0xfff0,
  0xff12,
  0xae30,
  0x1101,
  "e7810a71-73ae-499d-8c15-faa9aef0c3f2",
  "49535343-fe7d-4ae5-8fa9-9fafd205e455",
  "0000ff00-0000-1000-8000-00805f9b34fb",
  "0000ffe0-0000-1000-8000-00805f9b34fb",
  "0000fee7-0000-1000-8000-00805f9b34fb",
  "0000fff0-0000-1000-8000-00805f9b34fb",
  "00001101-0000-1000-8000-00805f9b34fb",
];

type ConnectionCache = {
  device: BluetoothDevice;
  server: BluetoothRemoteGATTServer;
  characteristic: BluetoothRemoteGATTCharacteristic;
};

const connectionByDeviceId = new Map<string, ConnectionCache>();
const disconnectHandlers = new WeakMap<BluetoothDevice, EventListener>();
const reconnectAbortByKey = new Map<string, AbortController>();
const stateByKey = new Map<string, { state: BluetoothConnectionState; error: string | null }>();
const stateListeners = new Map<string, Set<(state: BluetoothConnectionState, error: string | null) => void>>();

function targetKey(target: PrinterTarget): string {
  return target.printer_id || target.printer_name || "__none__";
}

function getStateEntry(key: string) {
  if (!stateByKey.has(key)) {
    stateByKey.set(key, { state: "idle", error: null });
  }
  return stateByKey.get(key)!;
}

function setState(target: PrinterTarget, state: BluetoothConnectionState, error: string | null = null) {
  const key = targetKey(target);
  const entry = { state, error };
  stateByKey.set(key, entry);
  stateListeners.get(key)?.forEach((l) => l(state, error));
}

export function getConnectionState(target: PrinterTarget): {
  state: BluetoothConnectionState;
  error: string | null;
} {
  const key = targetKey(target);
  return getStateEntry(key);
}

export function subscribeConnectionState(
  target: PrinterTarget,
  cb: (state: BluetoothConnectionState, error: string | null) => void,
): () => void {
  const key = targetKey(target);
  if (!stateListeners.has(key)) stateListeners.set(key, new Set());
  stateListeners.get(key)!.add(cb);
  const { state, error } = getStateEntry(key);
  cb(state, error);
  return () => stateListeners.get(key)?.delete(cb);
}

function clearConnectionCache(deviceId?: string) {
  if (deviceId) {
    const cached = connectionByDeviceId.get(deviceId);
    if (cached) {
      try {
        cached.server.disconnect();
      } catch {
        // ignore
      }
      connectionByDeviceId.delete(deviceId);
    }
    return;
  }
  for (const [, cached] of connectionByDeviceId) {
    try {
      cached.server.disconnect();
    } catch {
      // ignore
    }
  }
  connectionByDeviceId.clear();
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function isBluetoothSupported(): boolean {
  return typeof navigator !== "undefined" && !!navigator.bluetooth;
}

export async function pairPrinter(): Promise<PairedPrinter> {
  if (!isBluetoothSupported() || !navigator.bluetooth) {
    throw new Error("Bluetooth not supported");
  }
  const device = await navigator.bluetooth.requestDevice({
    acceptAllDevices: true,
    optionalServices: SERVICE_UUIDS,
  });
  return { id: device.id, name: device.name || "Bluetooth Printer" };
}

async function findKnownDevice(target: PrinterTarget): Promise<BluetoothDevice | null> {
  const cachedIds = [...connectionByDeviceId.keys()];
  for (const id of cachedIds) {
    const cached = connectionByDeviceId.get(id);
    if (!cached) continue;
    if (target.printer_id && cached.device.id === target.printer_id) return cached.device;
    if (
      !target.printer_id &&
      target.printer_name &&
      cached.device.name === target.printer_name
    ) {
      return cached.device;
    }
  }

  const getDevices = navigator.bluetooth?.getDevices?.bind(navigator.bluetooth);
  if (!getDevices) return null;

  let devices: BluetoothDevice[] = [];
  try {
    devices = await getDevices();
  } catch {
    return null;
  }
  if (!devices.length) return null;

  if (target.printer_id) {
    const byId = devices.find((d) => d.id === target.printer_id);
    if (byId) return byId;
  }
  if (target.printer_name) {
    const byName = devices.find((d) => d.name === target.printer_name);
    if (byName) return byName;
  }
  if (devices.length === 1) return devices[0];
  return null;
}

async function findWritableCharacteristic(
  server: BluetoothRemoteGATTServer,
): Promise<BluetoothRemoteGATTCharacteristic> {
  for (const uuid of SERVICE_UUIDS) {
    try {
      const service = await server.getPrimaryService(uuid);
      const chars = await service.getCharacteristics();
      const writable = chars.find((c) => c.properties.writeWithoutResponse || c.properties.write);
      if (writable) return writable;
    } catch {
      // keep scanning
    }
  }
  const services = await server.getPrimaryServices();
  for (const svc of services) {
    const chars = await svc.getCharacteristics();
    const writable = chars.find((c) => c.properties.writeWithoutResponse || c.properties.write);
    if (writable) return writable;
  }
  throw new Error(
    "No writable characteristic found. Re-pair the printer from Settings → Printers.",
  );
}

function chunkBytes(bytes: Uint8Array, chunkSize = 20): Uint8Array[] {
  const out: Uint8Array[] = [];
  for (let i = 0; i < bytes.length; i += chunkSize) {
    out.push(bytes.slice(i, i + chunkSize));
  }
  return out;
}

type DeviceWithAdvertisements = BluetoothDevice & {
  watchAdvertisements?: (options?: { signal?: AbortSignal }) => Promise<void>;
  unwatchAdvertisements?: () => void;
};

async function waitForAdvertisement(device: BluetoothDevice, timeoutMs: number): Promise<boolean> {
  const dev = device as DeviceWithAdvertisements;
  if (typeof dev.watchAdvertisements !== "function") return false;

  return new Promise((resolve) => {
    const ctrl = new AbortController();
    let settled = false;
    const finish = (value: boolean) => {
      if (settled) return;
      settled = true;
      try {
        ctrl.abort();
      } catch {
        // ignore
      }
      try {
        dev.unwatchAdvertisements?.();
      } catch {
        // ignore
      }
      device.removeEventListener("advertisementreceived", onAdv as EventListener);
      resolve(value);
    };
    const onAdv = () => finish(true);
    device.addEventListener("advertisementreceived", onAdv as EventListener);
    try {
      void dev.watchAdvertisements!({ signal: ctrl.signal }).catch(() => finish(false));
    } catch {
      finish(false);
      return;
    }
    setTimeout(() => finish(false), timeoutMs);
  });
}

async function ensureConnection(
  device: BluetoothDevice,
): Promise<{ server: BluetoothRemoteGATTServer; characteristic: BluetoothRemoteGATTCharacteristic }> {
  const cached = connectionByDeviceId.get(device.id);
  if (cached?.server.connected && cached.characteristic) {
    return { server: cached.server, characteristic: cached.characteristic };
  }

  if (!device.gatt) throw new Error("Device has no GATT server");

  if (device.gatt.connected) {
    try {
      device.gatt.disconnect();
    } catch {
      // ignore
    }
  }

  const server = await device.gatt.connect();
  const characteristic = await findWritableCharacteristic(server);
  connectionByDeviceId.set(device.id, { device, server, characteristic });
  return { server, characteristic };
}

function attachDisconnectListener(device: BluetoothDevice, target: PrinterTarget) {
  const previous = disconnectHandlers.get(device);
  if (previous) device.removeEventListener("gattserverdisconnected", previous);
  const handler: EventListener = () => {
    clearConnectionCache(device.id);
    setState(target, "connecting", "Printer disconnected, reconnecting…");
    void backgroundReconnect(target);
  };
  disconnectHandlers.set(device, handler);
  device.addEventListener("gattserverdisconnected", handler);
}

async function backgroundReconnect(target: PrinterTarget): Promise<PrintResult> {
  if (!isBluetoothSupported()) {
    setState(target, "error", "Web Bluetooth is not available in this browser.");
    return { ok: false, error: "Web Bluetooth is not available in this browser." };
  }
  if (!target.printer_id && !target.printer_name) {
    setState(target, "unpaired");
    return { ok: false, error: "No printer paired." };
  }

  const key = targetKey(target);
  reconnectAbortByKey.get(key)?.abort();
  const ctrl = new AbortController();
  reconnectAbortByKey.set(key, ctrl);

  setState(target, "connecting", null);
  const maxDurationMs = 45_000;
  const start = Date.now();
  let attempt = 0;
  let lastError = "Could not reconnect to the saved Bluetooth printer.";

  while (!ctrl.signal.aborted && Date.now() - start < maxDurationMs) {
    attempt += 1;
    try {
      const device = await findKnownDevice(target);
      if (!device) {
        lastError =
          "Saved printer not visible. Enable chrome://flags/#enable-web-bluetooth-new-permissions-backend, restart Chrome, then re-pair.";
      } else {
        await waitForAdvertisement(device, 4000);
        await ensureConnection(device);
        attachDisconnectListener(device, target);
        if (!ctrl.signal.aborted) setState(target, "connected", null);
        return { ok: true };
      }
    } catch (e) {
      lastError = e instanceof Error ? e.message : "Reconnect failed";
      clearConnectionCache();
    }
    await delay(Math.min(700 + attempt * 400, 3000));
  }

  if (ctrl.signal.aborted) return { ok: false, error: "Reconnect aborted" };
  setState(target, "error", lastError);
  return { ok: false, error: lastError };
}

export function startAutoReconnect(target: PrinterTarget): () => void {
  if (!isBluetoothSupported()) {
    setState(target, "error", "Web Bluetooth is not available in this browser.");
    return () => {};
  }
  if (!target.printer_id && !target.printer_name) {
    setState(target, "unpaired");
    return () => {};
  }

  void backgroundReconnect(target);

  const onVisibility = () => {
    if (document.visibilityState !== "visible") return;
    const { state } = getConnectionState(target);
    if (state === "connected" || state === "connecting") return;
    void backgroundReconnect(target);
  };
  const onFocus = () => {
    const { state } = getConnectionState(target);
    if (state === "connected" || state === "connecting") return;
    void backgroundReconnect(target);
  };

  document.addEventListener("visibilitychange", onVisibility);
  window.addEventListener("focus", onFocus);

  const key = targetKey(target);
  return () => {
    reconnectAbortByKey.get(key)?.abort();
    reconnectAbortByKey.delete(key);
    document.removeEventListener("visibilitychange", onVisibility);
    window.removeEventListener("focus", onFocus);
  };
}

export async function warmupBluetoothConnection(target: PrinterTarget): Promise<PrintResult> {
  return backgroundReconnect(target);
}

async function discoverAndConnectWithRetry(
  target: PrinterTarget,
  retries = 6,
): Promise<{ ok: true; characteristic: BluetoothRemoteGATTCharacteristic; device: BluetoothDevice } | { ok: false; error: string }> {
  let lastError = "Saved printer not visible to the browser.";

  for (let i = 0; i < retries; i += 1) {
    if (i > 0) {
      clearConnectionCache();
      await delay(400 + i * 250);
    }
    const device = await findKnownDevice(target);
    if (!device) {
      lastError =
        "Saved printer not visible. Enable chrome://flags/#enable-web-bluetooth-new-permissions-backend, restart Chrome, then re-pair.";
      continue;
    }
    if (i === 0 || lastError.toLowerCase().includes("connect")) {
      await waitForAdvertisement(device, 3500);
    }
    try {
      const { characteristic } = await ensureConnection(device);
      return { ok: true, characteristic, device };
    } catch (e) {
      lastError = e instanceof Error ? e.message : "Unknown Bluetooth reconnect error";
      clearConnectionCache(device.id);
    }
  }
  return { ok: false, error: lastError };
}

export async function printEscPos(target: PrinterTarget, bytes: Uint8Array): Promise<PrintResult> {
  if (!isBluetoothSupported()) {
    return { ok: false, error: "Web Bluetooth is not available in this browser." };
  }
  if (!target.printer_id && !target.printer_name) {
    return { ok: false, error: "No printer paired. Pair in Settings → Printers." };
  }

  try {
    let characteristic: BluetoothRemoteGATTCharacteristic;
    let device: BluetoothDevice;

    const id = target.printer_id;
    const cached = id ? connectionByDeviceId.get(id) : undefined;
    if (cached?.server.connected && cached.characteristic) {
      characteristic = cached.characteristic;
      device = cached.device;
    } else {
      const connected = await discoverAndConnectWithRetry(target, 6);
      if (!connected.ok) {
        setState(target, "error", connected.error);
        return connected;
      }
      characteristic = connected.characteristic;
      device = connected.device;
      attachDisconnectListener(device, target);
      setState(target, "connected", null);
    }

    const chunks = chunkBytes(bytes);
    for (const part of chunks) {
      const buf = part as BufferSource;
      try {
        if (characteristic.properties.writeWithoutResponse) {
          await characteristic.writeValueWithoutResponse(buf);
        } else {
          await characteristic.writeValue(buf);
        }
      } catch (writeErr) {
        await characteristic.writeValue(buf).catch(() => {
          throw writeErr;
        });
      }
      await delay(8);
    }
    return { ok: true };
  } catch (e) {
    clearConnectionCache();
    const error = e instanceof Error ? e.message : "Unknown Bluetooth print error";
    setState(target, "error", error);
    return { ok: false, error };
  }
}

export function printerTargetFromConfig(config: {
  bluetoothDeviceId?: string;
  bluetoothDeviceName?: string;
}): PrinterTarget {
  return {
    printer_id: config.bluetoothDeviceId ?? null,
    printer_name: config.bluetoothDeviceName ?? null,
  };
}

export type PrinterDiagnostics = {
  bluetoothSupported: boolean;
  getDevicesAvailable: boolean;
  visibleCount: number;
  found: boolean;
  hint?: string;
};

export async function runtimeDiagnostics(target: PrinterTarget): Promise<PrinterDiagnostics> {
  const bluetoothSupported = isBluetoothSupported();
  if (!bluetoothSupported) {
    return {
      bluetoothSupported: false,
      getDevicesAvailable: false,
      visibleCount: 0,
      found: false,
      hint: "Use Chrome or Edge on desktop. iOS browsers do not support Web Bluetooth.",
    };
  }

  const getDevices = navigator.bluetooth?.getDevices?.bind(navigator.bluetooth);
  if (!getDevices) {
    return {
      bluetoothSupported: true,
      getDevicesAvailable: false,
      visibleCount: 0,
      found: false,
      hint: "Enable chrome://flags/#enable-web-bluetooth-new-permissions-backend, restart Chrome, then choose the printer again.",
    };
  }

  let devices: BluetoothDevice[] = [];
  try {
    devices = await getDevices();
  } catch {
    devices = [];
  }

  const found =
    !!(target.printer_id && devices.some((d) => d.id === target.printer_id)) ||
    !!(target.printer_name && devices.some((d) => d.name === target.printer_name));

  let hint: string | undefined;
  if (devices.length === 0) {
    hint =
      "Browser cannot see any previously allowed devices. Enable the Chrome Web Bluetooth flag, restart, then choose the printer again.";
  } else if (!found && (target.printer_id || target.printer_name)) {
    hint = "The saved printer is not in the browser permission list. Tap Choose device again.";
  }

  return {
    bluetoothSupported: true,
    getDevicesAvailable: true,
    visibleCount: devices.length,
    found,
    hint,
  };
}

const CONNECTING_WAIT_MS = 1500;

export async function waitIfBluetoothConnecting(target: PrinterTarget): Promise<void> {
  const { state } = getConnectionState(target);
  if (state === "connecting") {
    await delay(CONNECTING_WAIT_MS);
  }
}