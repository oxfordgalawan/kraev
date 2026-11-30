import { displayOrderNumber } from "@/lib/order-number";
import { formatPickupNumber } from "@/lib/pickup-number";

/** Customer-facing tag for Orders / queue (prefers daily pickup counter). */
export function customerOrderTag(
  pickupNumber: number | null | undefined,
  orderNumber?: number | null,
  entityId?: string,
): string {
  if (pickupNumber != null && pickupNumber >= 1) {
    return `#${formatPickupNumber(pickupNumber)}`;
  }
  const ref = displayOrderNumber(orderNumber ?? undefined, entityId ?? "unknown");
  return `#${ref.slice(-4)}`;
}

/** Digits for call/speech — padded when pickup exists. */
export function customerOrderTagPlain(
  pickupNumber: number | null | undefined,
  orderNumber?: number | null,
  entityId?: string,
): string {
  if (pickupNumber != null && pickupNumber >= 1) {
    return String(pickupNumber).padStart(4, "0");
  }
  if (orderNumber != null) {
    return String(Math.floor(Math.abs(orderNumber)) % 10_000).padStart(4, "0");
  }
  if (entityId) {
    return displayOrderNumber(undefined, entityId).slice(-4);
  }
  return "----";
}