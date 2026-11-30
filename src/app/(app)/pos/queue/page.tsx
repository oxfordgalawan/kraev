"use client";

import { OrderQueueClient } from "@/components/order-queue-client";
import { useAuth } from "@/context/auth-context";
import { PageLoader } from "@/components/cake-loader";

export default function OrderQueuePage() {
  const { loading, currentStore } = useAuth();

  if (loading) {
    return <PageLoader message="Loading…" />;
  }

  if (!currentStore?.id) {
    return <PageLoader message="Select a store to view the order queue." />;
  }

  return (
    <div className="px-2 py-4 sm:px-4">
      <h1 className="mb-4 text-xl font-semibold tracking-tight">Order Queue</h1>
      <OrderQueueClient storeId={currentStore.id} />
    </div>
  );
}