"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ChefHat, Search, ShoppingBag, UtensilsCrossed } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { CakeLoader } from "@/components/cake-loader";
import { summarizeKitchenQueuePending } from "@/lib/kitchen-queue-summary";
import { displayOrderNumber } from "@/lib/order-number";
import { formatPickupNumber } from "@/lib/pickup-number";
import type { KitchenQueueEntry, KitchenQueueStatus } from "@/lib/types";
import {
  fetchKitchenQueueForStore,
  markKitchenQueueReady,
  setKitchenQueueItemPrepared,
  subscribeKitchenQueue,
  syncKitchenQueueWithTodaySales,
} from "@/services/kitchen-queue-service";
import { cn } from "@/lib/utils";
import { debounceCallback } from "@/lib/debounce";
import { usePickupCall } from "@/hooks/use-pickup-call";
import { VoiceEnableBar } from "@/components/voice-enable-bar";
import { CallPickupButton } from "@/components/call-pickup-button";

/** Same pickup # as Orders → Transactions; falls back until pickup is assigned. */
function queuePickupLabel(entry: KitchenQueueEntry): string {
  if (entry.pickupNumber != null && entry.pickupNumber >= 1) {
    return formatPickupNumber(entry.pickupNumber);
  }
  const ref = displayOrderNumber(
    entry.orderNumber ?? undefined,
    entry.saleId ?? entry.openOrderId ?? entry.id,
  );
  return ref.slice(-4);
}

/** Padded pickup for Call / speech when digits exist. */
function queueCardNumber(entry: KitchenQueueEntry): string {
  if (entry.pickupNumber != null && entry.pickupNumber >= 1) {
    return String(entry.pickupNumber).padStart(4, "0");
  }
  if (entry.orderNumber != null) {
    return String(Math.floor(Math.abs(entry.orderNumber)) % 10_000).padStart(4, "0");
  }
  return "----";
}

/** Internal 7-digit sale reference (not the pickup counter). */
function queueOrderRefSuffix(entry: KitchenQueueEntry): string | null {
  if (entry.pickupNumber == null || entry.pickupNumber < 1) return null;
  const ref = displayOrderNumber(entry.orderNumber ?? undefined, entry.saleId ?? entry.openOrderId ?? entry.id);
  return ref.slice(-4);
}

function formatWaitElapsed(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const minutes = Math.floor(totalSec / 60);
  const seconds = totalSec % 60;
  if (minutes >= 60) {
    const hours = Math.floor(minutes / 60);
    const remMin = minutes % 60;
    return `${hours}h ${remMin}m`;
  }
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

/** Live wait timer (pending) or frozen duration (completed). */
function QueueWaitTimer({
  since,
  frozenUntil,
  running,
}: {
  since: Date;
  frozenUntil?: Date | null;
  running: boolean;
}) {
  const [, bump] = useState(0);

  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => bump((t) => t + 1), 1000);
    return () => clearInterval(id);
  }, [running]);

  const endMs = frozenUntil?.getTime() ?? Date.now();
  const label = formatWaitElapsed(endMs - since.getTime());

  return (
    <span
      className={cn(
        "rounded-full px-2 py-0.5 text-[10px] font-semibold tabular-nums text-white",
        running ? waitTimerTone(endMs - since.getTime()) : "bg-zinc-500",
      )}
      title={running ? "Time waiting in kitchen" : "Total wait before ready"}
      aria-live={running ? "polite" : undefined}
    >
      {running ? label : `${label} wait`}
    </span>
  );
}

function waitTimerTone(ms: number): string {
  const min = ms / 60_000;
  if (min >= 20) return "bg-red-600";
  if (min >= 10) return "bg-amber-600";
  return "bg-emerald-600";
}

function QueueServiceBadge({ serviceType }: { serviceType: KitchenQueueEntry["serviceType"] }) {
  if (serviceType === "dine-in") {
    return (
      <Badge className="bg-zinc-700 text-white hover:bg-zinc-700 uppercase tracking-wide text-[10px] gap-1">
        <UtensilsCrossed className="h-3 w-3" />
        Dine in
      </Badge>
    );
  }
  return (
    <Badge className="bg-zinc-700 text-white hover:bg-zinc-700 uppercase tracking-wide text-[10px] gap-1">
      <ShoppingBag className="h-3 w-3" />
      Take away
    </Badge>
  );
}

function QueueOrderCard({
  entry,
  readOnly,
  onTogglePrepared,
  onMarkReady,
  onCall,
  busy,
  callingId,
  showReadyTime,
}: {
  entry: KitchenQueueEntry;
  readOnly: boolean;
  onTogglePrepared: (entryId: string, lineId: string, prepared: boolean) => void;
  onMarkReady: (entryId: string) => void;
  onCall?: (entry: KitchenQueueEntry) => void;
  busy: string | null;
  callingId: string | null;
  showReadyTime?: boolean;
}) {
  const allPrepared = entry.items.length > 0 && entry.items.every((l) => l.prepared);

  return (
    <article className="flex flex-col overflow-hidden rounded-lg border border-zinc-300 bg-white shadow-md">
      <header className="space-y-1 bg-zinc-200/90 px-3 py-2">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-2xl font-bold leading-none tabular-nums text-zinc-900">#{queuePickupLabel(entry)}</p>
            {queueOrderRefSuffix(entry) ? (
              <p className="text-[11px] font-medium text-zinc-600" title="Internal order reference">
                Order ref ···{queueOrderRefSuffix(entry)}
              </p>
            ) : null}
            <p className="mt-1 text-xs text-zinc-700">
              {entry.cashierName?.trim() ? entry.cashierName : "Cashier"}
            </p>
          </div>
          <div className="flex flex-col items-end gap-1">
            <QueueServiceBadge serviceType={entry.serviceType} />
            <QueueWaitTimer
              since={entry.queuedAt}
              frozenUntil={showReadyTime ? entry.readyAt : null}
              running={!showReadyTime}
            />
          </div>
        </div>
      </header>

      <div className="flex-1 space-y-2 px-3 py-3">
        <ul className="space-y-2">
          {entry.items.map((line) => (
            <li key={line.lineId} className="space-y-1">
              <div className="flex items-start gap-2">
                {!readOnly ? (
                  <Checkbox
                    checked={line.prepared}
                    onCheckedChange={(v) => onTogglePrepared(entry.id, line.lineId, v === true)}
                    className="mt-1 border-teal-700 data-[state=checked]:bg-teal-700"
                  />
                ) : null}
                <span className="inline-flex min-w-[2rem] items-center justify-center rounded bg-emerald-100 px-1.5 py-0.5 text-sm font-semibold text-emerald-900">
                  {line.quantity}
                </span>
                <span
                  className={cn(
                    "flex-1 text-sm font-semibold text-zinc-900",
                    line.prepared && "text-zinc-500 line-through",
                  )}
                >
                  {line.name}
                </span>
              </div>
              {line.configuration?.length ? (
                <div className="ml-10 flex flex-wrap gap-1">
                  {line.configuration.map((c) => (
                    <Badge
                      key={`${line.lineId}-${c.menuItemId}`}
                      variant="outline"
                      className="border-amber-500 bg-amber-50 text-[10px] font-semibold uppercase text-amber-900"
                    >
                      {c.quantity} x {c.name}
                    </Badge>
                  ))}
                </div>
              ) : null}
            </li>
          ))}
        </ul>

        {entry.note?.trim() ? (
          <div className="rounded border border-amber-400 bg-amber-50 px-2 py-1.5 text-xs text-amber-950">
            <span className="font-bold uppercase tracking-wide">Remarks: </span>
            {entry.note.trim()}
          </div>
        ) : null}
      </div>

      {!readOnly ? (
        <footer className="border-t border-zinc-200 p-2 space-y-2">
          <CallPickupButton
            className="h-10 w-full"
            label="Call number"
            busy={callingId === entry.id}
            onClick={() => onCall?.(entry)}
          />
          <Button
            type="button"
            className="h-11 w-full bg-emerald-500 text-base font-semibold hover:bg-emerald-600"
            disabled={busy === entry.id}
            onClick={() => onMarkReady(entry.id)}
          >
            <ChefHat className="mr-2 h-4 w-4" />
            Food Ready
          </Button>
          {allPrepared ? (
            <p className="mt-1 text-center text-[10px] text-emerald-700">All items checked</p>
          ) : null}
        </footer>
      ) : null}
    </article>
  );
}

export function OrderQueueClient({ storeId }: { storeId: string }) {
  const pickupCall = usePickupCall();
  const [tab, setTab] = useState<"pending" | "completed">("pending");
  const [pending, setPending] = useState<KitchenQueueEntry[]>([]);
  const [completed, setCompleted] = useState<KitchenQueueEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);

  const fetchQueueOnly = useCallback(async () => {
    const [p, c] = await Promise.all([
      fetchKitchenQueueForStore(storeId, "pending"),
      fetchKitchenQueueForStore(storeId, "ready"),
    ]);
    setPending(p);
    setCompleted(c);
    setLoading(false);
  }, [storeId]);

  const reloadWithSync = useCallback(async () => {
    await syncKitchenQueueWithTodaySales(storeId).catch((e) =>
      console.warn("Kitchen queue sync failed:", e),
    );
    await fetchQueueOnly();
  }, [storeId, fetchQueueOnly]);

  useEffect(() => {
    setLoading(true);
    void reloadWithSync();
    const debouncedFetch = debounceCallback(() => {
      void fetchQueueOnly();
    }, 400);
    return subscribeKitchenQueue(storeId, debouncedFetch);
  }, [storeId, reloadWithSync, fetchQueueOnly]);

  const summary = useMemo(() => summarizeKitchenQueuePending(pending), [pending]);

  const handleTogglePrepared = useCallback(
    async (entryId: string, lineId: string, prepared: boolean) => {
      setPending((rows) =>
        rows.map((row) =>
          row.id === entryId
            ? {
                ...row,
                items: row.items.map((l) => (l.lineId === lineId ? { ...l, prepared } : l)),
              }
            : row,
        ),
      );
      try {
        await setKitchenQueueItemPrepared(entryId, lineId, prepared);
      } catch (e) {
        console.error(e);
        void fetchQueueOnly();
      }
    },
    [fetchQueueOnly],
  );

  const handleMarkReady = useCallback(
    async (entryId: string) => {
      setBusyId(entryId);
      try {
        await markKitchenQueueReady(entryId);
        await fetchQueueOnly();
      } catch (e) {
        console.error(e);
      } finally {
        setBusyId(null);
      }
    },
    [fetchQueueOnly],
  );

  const handleQueueCall = useCallback(
    (entry: KitchenQueueEntry) => {
      void pickupCall.callPickup(
        entry.id,
        entry.pickupNumber,
        queueCardNumber(entry),
        entry.serviceType,
      );
    },
    [pickupCall],
  );

  if (loading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <CakeLoader />
      </div>
    );
  }

  return (
    <div className="min-h-full bg-cyan-50/80 -mx-4 -mt-2 px-4 pb-8 pt-2 sm:-mx-6 lg:-mx-8">
      <VoiceEnableBar onEnable={pickupCall.enableSound} unlocking={pickupCall.unlocking} />
      <Tabs value={tab} onValueChange={(v) => setTab(v as typeof tab)} className="w-full">
        <div className="mb-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <TabsList className="grid w-full max-w-md grid-cols-2 bg-white/80">
            <TabsTrigger value="pending">Pending ({pending.length})</TabsTrigger>
            <TabsTrigger value="completed">Completed ({completed.length})</TabsTrigger>
          </TabsList>
        </div>

        <TabsContent value="pending" className="mt-0 space-y-4">
          {pending.length > 0 ? (
            <div className="flex items-start gap-2 rounded-md bg-teal-700 px-3 py-2 text-sm text-white shadow">
              <Search className="mt-0.5 h-4 w-4 shrink-0 opacity-90" />
              <p>
                <span className="font-semibold">In queue: </span>
                {summary || "—"}
              </p>
            </div>
          ) : null}
          <QueueGrid
            entries={pending}
            readOnly={false}
            onTogglePrepared={handleTogglePrepared}
            onMarkReady={handleMarkReady}
            onCall={handleQueueCall}
            busy={busyId}
            callingId={pickupCall.callingId}
            empty="No orders in the kitchen queue."
          />
        </TabsContent>

        <TabsContent value="completed" className="mt-0">
          <p className="mb-3 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-950">
            Food Ready marks kitchen done only. A row appears in Orders after checkout at POS (Pay or Unpaid → pay).
          </p>
          <QueueGrid
            entries={completed}
            readOnly
            showReadyTime
            onTogglePrepared={handleTogglePrepared}
            onMarkReady={handleMarkReady}
            busy={busyId}
            callingId={pickupCall.callingId}
            empty="No completed tickets today."
          />
        </TabsContent>
      </Tabs>
    </div>
  );
}

function QueueGrid({
  entries,
  readOnly,
  showReadyTime,
  onTogglePrepared,
  onMarkReady,
  onCall,
  busy,
  callingId,
  empty,
}: {
  entries: KitchenQueueEntry[];
  readOnly: boolean;
  showReadyTime?: boolean;
  onTogglePrepared: (entryId: string, lineId: string, prepared: boolean) => void;
  onMarkReady: (entryId: string) => void;
  onCall?: (entry: KitchenQueueEntry) => void;
  busy: string | null;
  callingId: string | null;
  empty: string;
}) {
  if (entries.length === 0) {
    return (
      <p className="rounded-lg border border-dashed border-teal-300 bg-white/60 px-4 py-12 text-center text-muted-foreground">
        {empty}
      </p>
    );
  }

  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
      {entries.map((entry) => (
        <QueueOrderCard
          key={entry.id}
          entry={entry}
          readOnly={readOnly}
          onTogglePrepared={onTogglePrepared}
          onMarkReady={onMarkReady}
          onCall={onCall}
          busy={busy}
          callingId={callingId}
          showReadyTime={showReadyTime}
        />
      ))}
    </div>
  );
}