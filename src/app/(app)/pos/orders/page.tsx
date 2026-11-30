"use client";

import { useCallback, useEffect, useState } from "react";
import { endOfDay, startOfDay } from "date-fns";
import type { DateRange } from "react-day-picker";
import { OrderHistoryClient } from "@/components/order-history-client";
import { getSalesInRange } from "@/services/sales-service";
import { getPaymentsInRange } from "@/services/payment-service";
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

  const storeId = currentStore?.id;

  const loadRange = useCallback(
    async (range: DateRange | undefined) => {
      const bounds = rangeBounds(range);
      if (!storeId || !bounds) return;
      const key = `${storeId}:${bounds.from.toISOString()}:${bounds.to.toISOString()}`;
      setFetchingRange(true);
      try {
        const [fetchedSales, fetchedPayments] = await Promise.all([
          getSalesInRange(storeId, bounds.from, bounds.to),
          getPaymentsInRange(storeId, bounds.from, bounds.to),
        ]);
        setSales(fetchedSales);
        setPayments(fetchedPayments);
        setLoadedRangeKey(key);
      } catch (err) {
        console.error("Failed to load orders:", err);
        setSales([]);
        setPayments([]);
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
          variant="embedded"
          dateRange={ordersDate}
          onDateRangeChange={handleDateRangeChange}
        />
      </div>
    </div>
  );
}