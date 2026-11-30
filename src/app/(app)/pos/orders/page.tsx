"use client";

import { useCallback, useEffect, useState } from "react";
import { endOfDay, startOfDay } from "date-fns";
import type { DateRange } from "react-day-picker";
import { OrderHistoryClient } from "@/components/order-history-client";
import { getSalesInRange } from "@/services/sales-service";
import { getPaymentsInRange } from "@/services/payment-service";
import { fetchOpenOrdersForStores } from "@/services/open-order-service";
import { fetchUnpaidKitchenQueueForStore } from "@/services/kitchen-queue-service";
import type { KitchenQueueEntry, OpenOrder } from "@/lib/types";
import { isWithinInterval } from "date-fns";
import { useAuth } from "@/context/auth-context";
import { PageLoader } from "@/components/cake-loader";
import type { Sale, Payment } from "@/lib/types";

function rangeBounds(range: DateRange | undefined): { from: Date; to: Date } | null {
  if (!range?.from) return null;
  const from = startOfDay(range.from);
  const to = endOfDay(range.to ?? range.from);
  return { from, to };
}

export default function PosOrdersPage() {
  const { loading: authLoading, currentStore } = useAuth();
  const [sales, setSales] = useState<Sale[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [ordersDate, setOrdersDate] = useState<DateRange | undefined>({
    from: startOfDay(new Date()),
    to: endOfDay(new Date()),
  });
  const [fetchingRange, setFetchingRange] = useState(false);
  const [loadedRangeKey, setLoadedRangeKey] = useState<string | null>(null);
  const [unpaidOpenOrders, setUnpaidOpenOrders] = useState<OpenOrder[]>([]);
  const [unpaidKitchenQueue, setUnpaidKitchenQueue] = useState<KitchenQueueEntry[]>([]);

  const storeId = currentStore?.id;

  const loadRange = useCallback(
    async (range: DateRange | undefined) => {
      const bounds = rangeBounds(range);
      if (!storeId || !bounds) return;
      const key = `${storeId}:${bounds.from.toISOString()}:${bounds.to.toISOString()}`;
      setFetchingRange(true);
      try {
        const day = bounds.from;
        const [fetchedSales, fetchedPayments, openOrders, kitchenUnpaid] = await Promise.all([
          getSalesInRange(storeId, bounds.from, bounds.to),
          getPaymentsInRange(storeId, bounds.from, bounds.to),
          fetchOpenOrdersForStores([storeId]),
          fetchUnpaidKitchenQueueForStore(storeId, day),
        ]);
        const openInRange = openOrders.filter((o) =>
          isWithinInterval(o.createdAt, { start: bounds.from, end: bounds.to }),
        );
        const kitchenInRange = kitchenUnpaid.filter((k) =>
          isWithinInterval(k.queuedAt, { start: bounds.from, end: bounds.to }),
        );
        const linkedOpenIds = new Set(openInRange.map((o) => o.id));
        const openOrderNumbersWithPickup = new Set(
          openInRange
            .filter((o) => o.pickupNumber != null && o.pickupNumber >= 1 && o.orderNumber != null)
            .map((o) => o.orderNumber as number),
        );
        const kitchenOnly = kitchenInRange.filter((k) => {
          if (k.saleId) return false;
          if (k.openOrderId && linkedOpenIds.has(k.openOrderId)) return false;
          if (
            k.orderNumber != null &&
            openOrderNumbersWithPickup.has(k.orderNumber) &&
            !k.openOrderId
          ) {
            return false;
          }
          return true;
        });
        setSales(fetchedSales);
        setPayments(fetchedPayments);
        setUnpaidOpenOrders(openInRange);
        setUnpaidKitchenQueue(kitchenOnly);
        setLoadedRangeKey(key);
      } catch (err) {
        console.error("Failed to load orders:", err);
        setSales([]);
        setPayments([]);
        setUnpaidOpenOrders([]);
        setUnpaidKitchenQueue([]);
        setLoadedRangeKey(key);
      } finally {
        setFetchingRange(false);
      }
    },
    [storeId],
  );

  useEffect(() => {
    if (!storeId) return;
    void loadRange(ordersDate);
  }, [storeId, ordersDate, loadRange]);

  const handleDateRangeChange = useCallback((range: DateRange | undefined) => {
    setOrdersDate(range);
  }, []);

  if (authLoading) {
    return <PageLoader message="Loading…" />;
  }

  if (!currentStore) {
    return <PageLoader message="Please select a store to view orders." />;
  }

  const bounds = rangeBounds(ordersDate);
  const expectedKey =
    storeId && bounds
      ? `${storeId}:${bounds.from.toISOString()}:${bounds.to.toISOString()}`
      : null;
  const loadingOrders = fetchingRange || (expectedKey != null && loadedRangeKey !== expectedKey);

  if (loadingOrders) {
    return <PageLoader message="Loading orders…" />;
  }

  return (
    <div className="flex h-full min-h-0 flex-col gap-4 overflow-y-auto p-4 sm:p-6">
      <div className="min-w-0 flex-1 space-y-6">
        <OrderHistoryClient
          key={`${currentStore.id}-${loadedRangeKey ?? "none"}`}
          initialSales={sales}
          initialPayments={payments}
          unpaidOpenOrders={unpaidOpenOrders}
          unpaidKitchenQueue={unpaidKitchenQueue}
          variant="embedded"
          dateRange={ordersDate}
          onDateRangeChange={handleDateRangeChange}
        />
      </div>
    </div>
  );
}