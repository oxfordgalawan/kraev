import type { OpenOrder, Sale } from "@/lib/types";
import { openOrderServiceLabel } from "@/lib/order-service-label";
import { getStorePrinterSettings } from "@/services/printer-settings-service";
import { printKitchenCopy } from "@/lib/printers/print-sale";
import { upsertKitchenQueueFromOpenOrder } from "@/services/kitchen-queue-service";

export function openOrderToKitchenSale(o: OpenOrder): Sale {
  return {
    id: o.id,
    storeId: o.storeId,
    items: o.items.map((i) => ({
      id: i.id,
      name: i.name,
      price: i.price,
      quantity: i.quantity,
      configuration: i.selectedConfiguration,
      isPreOrder: i.isPreOrder,
    })),
    subtotal: o.subtotal,
    discount: o.discount,
    total: o.total,
    paymentMethod: "Cash",
    specialInstructions: o.note ?? null,
    timestamp: o.createdAt,
    createdAt: o.createdAt,
    isPreOrder: false,
    seniorDiscountDetails: o.seniorDiscountDetails,
    amountPaid: 0,
    isPaidInFull: false,
    onCredit: false,
    status: "COMPLETED",
    tableId: o.tableId,
    tableLabel: o.tableLabel,
    serviceType: o.serviceType ?? openOrderServiceLabel(o),
    orderNumber: o.orderNumber,
    pickupNumber: o.pickupNumber ?? undefined,
  };
}

/** Best-effort kitchen ticket for a held order (errors logged, not thrown). */
export async function printKitchenForOpenOrder(order: OpenOrder): Promise<void> {
  try {
    await upsertKitchenQueueFromOpenOrder(order);
    const printerSettings = await getStorePrinterSettings(order.storeId);
    await printKitchenCopy(openOrderToKitchenSale(order), printerSettings, { skipQueue: true });
  } catch (e) {
    console.warn("Kitchen print for held order failed:", e);
  }
}