"use client";

import { getSupabase } from "@/lib/supabase/client";
import { assertNoError } from "@/lib/supabase/errors";
import { rowToOpenOrder } from "@/lib/supabase/mappers";
import type { CartItem, OpenOrder, SeniorDiscountDetails } from "@/lib/types";
import { generateOrderNumber } from "@/lib/order-number";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { debounceCallback } from "@/lib/debounce";

export type CreateOpenOrderInput = {
  storeId: string;
  items: CartItem[];
  manualDiscount: number;
  seniorDiscountDetails: SeniorDiscountDetails | null;
  subtotal: number;
  discount: number;
  total: number;
  tableId?: string | null;
  tableLabel?: string | null;
  serviceType?: "dine-in" | "takeout" | null;
  note?: string | null;
  createdByUserId?: string | null;
  createdByName?: string | null;
};

function serializeItems(items: CartItem[]): CartItem[] {
  return JSON.parse(JSON.stringify(items)) as CartItem[];
}

function newId(): string {
  return typeof crypto !== "undefined" && crypto.randomUUID
    ? crypto.randomUUID()
    : `open-${Date.now()}`;
}

export async function createOpenOrder(
  data: CreateOpenOrderInput,
): Promise<{ id: string; orderNumber: number }> {
  const supabase = getSupabase();
  const id = newId();
  const orderNumber = generateOrderNumber();
  const { error } = await supabase.from("open_orders").insert({
    id,
    store_id: data.storeId,
    order_number: orderNumber,
    items: serializeItems(data.items),
    manual_discount: data.manualDiscount,
    senior_discount_details: data.seniorDiscountDetails,
    subtotal: data.subtotal,
    discount: data.discount,
    total: data.total,
    table_id: data.tableId ?? null,
    table_label: data.tableLabel ?? null,
    service_type: data.serviceType ?? null,
    note: data.note?.trim() || null,
    created_by_user_id: data.createdByUserId ?? null,
    created_by_name: data.createdByName ?? null,
    created_at: new Date().toISOString(),
  });
  assertNoError(error, "createOpenOrder");
  return { id, orderNumber };
}

export async function deleteOpenOrder(id: string): Promise<void> {
  const supabase = getSupabase();
  const { error } = await supabase.from("open_orders").delete().eq("id", id);
  assertNoError(error, "deleteOpenOrder");
}

export async function updateOpenOrderPickupNumber(id: string, pickupNumber: number): Promise<void> {
  const supabase = getSupabase();
  const { error } = await supabase.from("open_orders").update({ pickup_number: pickupNumber }).eq("id", id);
  assertNoError(error, "updateOpenOrderPickupNumber");
}

export async function updateOpenOrderAssignment(
  id: string,
  patch: {
    tableId: string | null;
    tableLabel: string | null;
    serviceType: "dine-in" | "takeout";
  },
): Promise<void> {
  const supabase = getSupabase();
  const { error } = await supabase
    .from("open_orders")
    .update({
      table_id: patch.tableId,
      table_label: patch.tableLabel,
      service_type: patch.serviceType,
    })
    .eq("id", id);
  assertNoError(error, "updateOpenOrderAssignment");
}

export async function fetchOpenOrdersForStores(storeIds: string[]): Promise<OpenOrder[]> {
  const unique = [...new Set(storeIds.filter(Boolean))];
  if (!unique.length) return [];
  const supabase = getSupabase();
  const { data, error } = await supabase.from("open_orders").select("*").in("store_id", unique);
  assertNoError(error, "fetchOpenOrdersForStores");
  const list = (data ?? []).map((row) => rowToOpenOrder(row));
  list.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  return list;
}

export const OPEN_ORDERS_REFRESH_EVENT = "kraev-open-orders-refresh";

function refetch(storeIds: string[], onUpdate: (orders: OpenOrder[]) => void): void {
  void fetchOpenOrdersForStores(storeIds)
    .then(onUpdate)
    .catch((err) => console.error("fetchOpenOrdersForStores", err));
}

export function subscribeOpenOrders(
  storeIds: string[],
  onUpdate: (orders: OpenOrder[]) => void,
): () => void {
  const supabase = getSupabase();
  const unique = [...new Set(storeIds.filter(Boolean))].sort();
  const key = unique.join(",");

  refetch(storeIds, onUpdate);

  const debouncedRefetch = debounceCallback(() => refetch(storeIds, onUpdate), 350);

  const channel: RealtimeChannel = supabase.channel(`open_orders:${key}`);
  for (const storeId of unique) {
    channel.on(
      "postgres_changes",
      {
        event: "*",
        schema: "public",
        table: "open_orders",
        filter: `store_id=eq.${storeId}`,
      },
      debouncedRefetch,
    );
  }
  channel.subscribe();

  const onRefresh = debouncedRefetch;
  if (typeof window !== "undefined") {
    window.addEventListener(OPEN_ORDERS_REFRESH_EVENT, onRefresh);
  }

  return () => {
    void supabase.removeChannel(channel);
    if (typeof window !== "undefined") {
      window.removeEventListener(OPEN_ORDERS_REFRESH_EVENT, onRefresh);
    }
  };
}