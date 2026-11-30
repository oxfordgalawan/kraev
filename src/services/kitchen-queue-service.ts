"use client";

import { endOfDay, startOfDay } from "date-fns";
import { getSupabase } from "@/lib/supabase/client";
import { assertNoError } from "@/lib/supabase/errors";
import { rowToKitchenQueueEntry } from "@/lib/supabase/mappers";
import {
  kitchenQueueLinesFromOpenOrder,
  kitchenQueueLinesFromSale,
} from "@/lib/kitchen-queue-items";
import type { KitchenQueueEntry, KitchenQueueStatus, OpenOrder, Sale } from "@/lib/types";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { getSalesForToday } from "@/services/sales-service";
import { fetchOpenOrdersForStores } from "@/services/open-order-service";

function newId(): string {
  return typeof crypto !== "undefined" && crypto.randomUUID
    ? crypto.randomUUID()
    : `kq-${Date.now()}`;
}

/** Kitchen tickets for the day that never became a paid sale (Pay later / skipped checkout). */
export async function fetchUnpaidKitchenQueueForStore(
  storeId: string,
  day: Date = new Date(),
): Promise<KitchenQueueEntry[]> {
  const supabase = getSupabase();
  const from = startOfDay(day).toISOString();
  const to = endOfDay(day).toISOString();
  const { data, error } = await supabase
    .from("kitchen_queue")
    .select("*")
    .eq("store_id", storeId)
    .is("sale_id", null)
    .gte("queued_at", from)
    .lte("queued_at", to)
    .order("queued_at", { ascending: false });
  assertNoError(error, "fetchUnpaidKitchenQueueForStore");
  return (data ?? []).map((row) => rowToKitchenQueueEntry(row));
}

export async function fetchKitchenQueueForStore(
  storeId: string,
  status: KitchenQueueStatus,
  day: Date = new Date(),
): Promise<KitchenQueueEntry[]> {
  const supabase = getSupabase();
  const from = startOfDay(day).toISOString();
  const to = endOfDay(day).toISOString();
  const timeCol = status === "ready" ? "ready_at" : "queued_at";
  const { data, error } = await supabase
    .from("kitchen_queue")
    .select("*")
    .eq("store_id", storeId)
    .eq("status", status)
    .gte(timeCol, from)
    .lte(timeCol, to)
    .order(status === "ready" ? "ready_at" : "queued_at", { ascending: status !== "ready" });
  assertNoError(error, "fetchKitchenQueueForStore");
  return (data ?? []).map((row) => rowToKitchenQueueEntry(row));
}

async function findPendingByOpenOrder(
  storeId: string,
  openOrderId: string,
): Promise<KitchenQueueEntry | null> {
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from("kitchen_queue")
    .select("*")
    .eq("store_id", storeId)
    .eq("open_order_id", openOrderId)
    .eq("status", "pending")
    .maybeSingle();
  assertNoError(error, "findPendingByOpenOrder");
  return data ? rowToKitchenQueueEntry(data) : null;
}

async function findPendingBySale(
  storeId: string,
  saleId: string,
): Promise<KitchenQueueEntry | null> {
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from("kitchen_queue")
    .select("*")
    .eq("store_id", storeId)
    .eq("sale_id", saleId)
    .eq("status", "pending")
    .maybeSingle();
  assertNoError(error, "findPendingBySale");
  return data ? rowToKitchenQueueEntry(data) : null;
}

/** After resume/pay, open_order row is gone — match orphaned pending by order number. */
async function findOrphanPendingByOrderNumber(
  storeId: string,
  orderNumber: number | undefined,
): Promise<KitchenQueueEntry | null> {
  if (orderNumber == null) return null;
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from("kitchen_queue")
    .select("*")
    .eq("store_id", storeId)
    .eq("status", "pending")
    .eq("order_number", orderNumber)
    .is("open_order_id", null)
    .is("sale_id", null)
    .maybeSingle();
  assertNoError(error, "findOrphanPendingByOrderNumber");
  return data ? rowToKitchenQueueEntry(data) : null;
}

export async function upsertKitchenQueueFromOpenOrder(order: OpenOrder): Promise<void> {
  const supabase = getSupabase();
  let existing = await findPendingByOpenOrder(order.storeId, order.id);
  if (!existing) {
    existing = await findOrphanPendingByOrderNumber(order.storeId, order.orderNumber ?? undefined);
  }
  const items = kitchenQueueLinesFromOpenOrder(order, existing?.items);
  const row = {
    store_id: order.storeId,
    open_order_id: order.id,
    sale_id: null,
    order_number: order.orderNumber ?? null,
    pickup_number: order.pickupNumber ?? null,
    service_type: order.serviceType ?? null,
    cashier_name: order.createdByName?.trim() || null,
    items,
    note: order.note?.trim() || null,
    status: "pending" as const,
    queued_at: existing?.queuedAt.toISOString() ?? new Date().toISOString(),
  };

  if (existing) {
    const { error } = await supabase.from("kitchen_queue").update(row).eq("id", existing.id);
    assertNoError(error, "upsertKitchenQueueFromOpenOrder update");
    return;
  }

  const { error } = await supabase.from("kitchen_queue").insert({ id: newId(), ...row });
  assertNoError(error, "upsertKitchenQueueFromOpenOrder insert");
}

export async function updateKitchenQueuePickupByOpenOrderId(
  openOrderId: string,
  pickupNumber: number,
): Promise<void> {
  const supabase = getSupabase();
  const { error } = await supabase
    .from("kitchen_queue")
    .update({ pickup_number: pickupNumber })
    .eq("open_order_id", openOrderId);
  assertNoError(error, "updateKitchenQueuePickupByOpenOrderId");
}

export async function upsertKitchenQueueFromSale(sale: Sale, cashierName?: string | null): Promise<void> {
  const supabase = getSupabase();
  let existing = await findPendingBySale(sale.storeId, sale.id);
  if (!existing) {
    existing = await findOrphanPendingByOrderNumber(sale.storeId, sale.orderNumber);
  }
  const items = kitchenQueueLinesFromSale(sale, existing?.items);
  const row = {
    store_id: sale.storeId,
    open_order_id: null,
    sale_id: sale.id,
    order_number: sale.orderNumber ?? null,
    pickup_number: sale.pickupNumber ?? null,
    service_type: sale.serviceType ?? null,
    cashier_name: cashierName?.trim() || null,
    items,
    note: sale.specialInstructions?.trim() || null,
    status: "pending" as const,
    queued_at: existing?.queuedAt.toISOString() ?? new Date().toISOString(),
  };

  if (existing) {
    const { error } = await supabase.from("kitchen_queue").update(row).eq("id", existing.id);
    assertNoError(error, "upsertKitchenQueueFromSale update");
    return;
  }

  const { error } = await supabase.from("kitchen_queue").insert({ id: newId(), ...row });
  assertNoError(error, "upsertKitchenQueueFromSale insert");
}

export async function setKitchenQueueItemPrepared(
  entryId: string,
  lineId: string,
  prepared: boolean,
): Promise<void> {
  const supabase = getSupabase();
  const { data, error: fetchErr } = await supabase
    .from("kitchen_queue")
    .select("items")
    .eq("id", entryId)
    .single();
  assertNoError(fetchErr, "setKitchenQueueItemPrepared fetch");
  const items = (data?.items as KitchenQueueEntry["items"]) ?? [];
  const next = items.map((line) => (line.lineId === lineId ? { ...line, prepared } : line));
  const { error } = await supabase.from("kitchen_queue").update({ items: next }).eq("id", entryId);
  assertNoError(error, "setKitchenQueueItemPrepared update");
}

export async function markKitchenQueueReady(entryId: string): Promise<void> {
  const supabase = getSupabase();
  const { error } = await supabase
    .from("kitchen_queue")
    .update({ status: "ready", ready_at: new Date().toISOString() })
    .eq("id", entryId);
  assertNoError(error, "markKitchenQueueReady");
}

export async function deleteKitchenQueueByOpenOrderId(openOrderId: string): Promise<void> {
  const supabase = getSupabase();
  const { error } = await supabase
    .from("kitchen_queue")
    .delete()
    .eq("open_order_id", openOrderId)
    .eq("status", "pending");
  assertNoError(error, "deleteKitchenQueueByOpenOrderId");
}

/** Remove kitchen ticket(s) for a paid sale when marked served from Orders (any queue status). */
export async function removeKitchenQueueForSale(saleId: string): Promise<void> {
  const supabase = getSupabase();
  const { error } = await supabase.from("kitchen_queue").delete().eq("sale_id", saleId);
  assertNoError(error, "removeKitchenQueueForSale");
}

/** Ensures today’s paid sales and held open orders appear in the queue (e.g. before this feature existed). */
export async function syncKitchenQueueWithTodaySales(storeId: string): Promise<void> {
  const supabase = getSupabase();
  const day = new Date();
  const from = startOfDay(day).toISOString();
  const to = endOfDay(day).toISOString();

  const [{ data: queueRows, error: queueErr }, sales, openOrders] = await Promise.all([
    supabase
      .from("kitchen_queue")
      .select("id, sale_id, open_order_id, pickup_number")
      .eq("store_id", storeId)
      .gte("queued_at", from)
      .lte("queued_at", to),
    getSalesForToday(storeId),
    fetchOpenOrdersForStores([storeId]),
  ]);
  assertNoError(queueErr, "syncKitchenQueueWithTodaySales queueRows");

  const rows = queueRows ?? [];
  const saleIdsInQueue = new Set(
    rows.map((r) => r.sale_id).filter((id): id is string => typeof id === "string" && id.length > 0),
  );
  const openOrderIdsInQueue = new Set(
    rows
      .map((r) => r.open_order_id)
      .filter((id): id is string => typeof id === "string" && id.length > 0),
  );

  for (const sale of sales) {
    if (sale.status === "VOIDED") continue;
    if (!saleIdsInQueue.has(sale.id)) {
      await upsertKitchenQueueFromSale(sale);
    }
  }

  const saleById = new Map(sales.map((s) => [s.id, s]));
  const pickupUpdates = rows.filter((row) => {
    if (!row.sale_id || row.pickup_number != null) return false;
    const sale = saleById.get(row.sale_id);
    return sale?.pickupNumber != null && sale.pickupNumber >= 1;
  });
  await Promise.all(
    pickupUpdates.map((row) => {
      const sale = saleById.get(row.sale_id!);
      return supabase
        .from("kitchen_queue")
        .update({ pickup_number: sale!.pickupNumber })
        .eq("id", row.id);
    }),
  );

  for (const order of openOrders) {
    if (!openOrderIdsInQueue.has(order.id)) {
      await upsertKitchenQueueFromOpenOrder(order);
    }
  }
}

export function subscribeKitchenQueue(
  storeId: string,
  onUpdate: () => void,
): () => void {
  const supabase = getSupabase();
  const channel: RealtimeChannel = supabase
    .channel(`kitchen_queue:${storeId}`)
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "kitchen_queue", filter: `store_id=eq.${storeId}` },
      () => onUpdate(),
    )
    .subscribe();
  return () => {
    void supabase.removeChannel(channel);
  };
}