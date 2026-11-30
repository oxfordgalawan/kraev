import type { CartItem, KitchenQueueItemLine, OpenOrder, Sale, SaleItem } from "@/lib/types";

function lineFromSaleItem(item: SaleItem, index: number, prior?: KitchenQueueItemLine): KitchenQueueItemLine {
  return {
    lineId: prior?.lineId ?? `${item.id}-${index}`,
    name: item.name,
    quantity: item.quantity,
    configuration: item.configuration ?? null,
    prepared: prior?.prepared ?? false,
  };
}

function lineFromCartItem(item: CartItem, index: number, prior?: KitchenQueueItemLine): KitchenQueueItemLine {
  return {
    lineId: prior?.lineId ?? `${item.id}-${index}`,
    name: item.name,
    quantity: item.quantity,
    configuration: item.selectedConfiguration ?? null,
    prepared: prior?.prepared ?? false,
  };
}

function mergePrepared(
  next: KitchenQueueItemLine[],
  prior: KitchenQueueItemLine[] | undefined,
): KitchenQueueItemLine[] {
  if (!prior?.length) return next;
  const byLine = new Map(prior.map((p) => [p.lineId, p]));
  return next.map((line) => {
    const old = byLine.get(line.lineId);
    return old ? { ...line, prepared: old.prepared } : line;
  });
}

export function kitchenQueueLinesFromSale(
  sale: Sale,
  prior?: KitchenQueueItemLine[],
): KitchenQueueItemLine[] {
  const priorByIndex = prior ?? [];
  const next = sale.items.map((item, i) => lineFromSaleItem(item, i, priorByIndex[i]));
  return mergePrepared(next, prior);
}

export function kitchenQueueLinesFromOpenOrder(
  order: OpenOrder,
  prior?: KitchenQueueItemLine[],
): KitchenQueueItemLine[] {
  const priorByIndex = prior ?? [];
  const next = order.items.map((item, i) => lineFromCartItem(item, i, priorByIndex[i]));
  return mergePrepared(next, prior);
}