"use client";

import { useEffect, useMemo, useState } from "react";
import type { OpenOrder } from "@/lib/types";
import {
  fetchOpenOrdersForStores,
  OPEN_ORDERS_REFRESH_EVENT,
  subscribeOpenOrders,
} from "@/services/open-order-service";
import { debounceCallback } from "@/lib/debounce";
import { useAuth } from "@/context/auth-context";
import { PosOpenOrdersPanel } from "@/components/pos-open-orders-panel";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet";
import { BookOpen } from "lucide-react";
import { cn } from "@/lib/utils";

export function PosOpenOrdersAccess({
  className,
}: {
  className?: string;
}) {
  const { currentStore, user, stores } = useAuth();
  const storeIds = useMemo(() => {
    const ids = new Set<string>();
    if (currentStore?.id) ids.add(currentStore.id);

    if (user?.role === "Owner" || user?.role === "Admin") {
      for (const s of stores) ids.add(s.id);
    } else {
      for (const id of user?.accessibleStoreIds ?? []) {
        if (id) ids.add(id);
      }
    }

    return [...ids];
  }, [currentStore?.id, user?.role, user?.accessibleStoreIds, stores]);

  const [sheetOpen, setSheetOpen] = useState(false);
  const [openOrders, setOpenOrders] = useState<OpenOrder[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    if (!storeIds.length) return;
    const refresh = () => {
      void fetchOpenOrdersForStores(storeIds)
        .then(setOpenOrders)
        .catch((err) => console.error("fetchOpenOrdersForStores", err));
    };
    refresh();
    const debounced = debounceCallback(refresh, 350);
    window.addEventListener(OPEN_ORDERS_REFRESH_EVENT, debounced);
    return () => window.removeEventListener(OPEN_ORDERS_REFRESH_EVENT, debounced);
  }, [storeIds]);

  useEffect(() => {
    if (!storeIds.length || !sheetOpen) return;
    return subscribeOpenOrders(storeIds, setOpenOrders);
  }, [storeIds, sheetOpen]);

  const handleSheetOpenChange = (open: boolean) => {
    setSheetOpen(open);
    if (open && storeIds.length) {
      setLoadError(null);
      void fetchOpenOrdersForStores(storeIds)
        .then((orders) => {
          setOpenOrders(orders);
          setLoadError(null);
        })
        .catch((err) => {
          console.error("fetchOpenOrdersForStores", err);
          setLoadError(err instanceof Error ? err.message : "Could not load unpaid orders.");
        });
    }
  };

  const storeNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const s of stores) map.set(s.id, s.name);
    return map;
  }, [stores]);

  const count = openOrders.length;

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className={cn("gap-2", className)}
        onClick={() => handleSheetOpenChange(true)}
      >
        <BookOpen className="h-4 w-4" />
        Unpaid
        {count > 0 ? (
          <Badge variant="secondary" className="h-5 min-w-5 justify-center px-1.5 tabular-nums">
            {count}
          </Badge>
        ) : null}
      </Button>

      <Sheet open={sheetOpen} onOpenChange={handleSheetOpenChange}>
        <SheetContent side="right" className="flex w-full flex-col overflow-hidden sm:max-w-xl">
          <SheetHeader className="shrink-0 text-left">
            <SheetTitle>Unpaid orders</SheetTitle>
            <SheetDescription>Hold tabs — load to POS when ready to collect payment.</SheetDescription>
          </SheetHeader>
          <div className="min-h-0 flex-1 overflow-y-auto pr-1">
            {loadError ? (
              <p className="mb-3 rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                {loadError}
              </p>
            ) : null}
            <PosOpenOrdersPanel
              openOrders={openOrders}
              showStoreNames={storeIds.length > 1}
              storeNameById={storeNameById}
            />
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}