import type { CartItem, InventoryItem } from '@/lib/types';
import { consumptionDeductsStock } from '@/lib/types';

export type StockAdjustmentRow = {
  store_inventory_id: string;
  inventory_item_id: string;
  inventory_item_name?: string;
  unit?: string;
  delta: number;
  type: string;
  notes: string;
};

/** Build RPC stock adjustment payload from cart lines (mirrors legacy deductStockForSale). */
export function buildStockAdjustments(
  storeId: string,
  cartItems: CartItem[],
  inventoryItemById: Map<string, InventoryItem>,
): StockAdjustmentRow[] {
  const rows: StockAdjustmentRow[] = [];
  if (cartItems.length === 0) return rows;

  for (const cartItem of cartItems) {
    if (cartItem.selectedConfiguration) {
      for (const configItem of cartItem.selectedConfiguration) {
        if (!configItem.inventoryConsumption) continue;
        for (const consumption of configItem.inventoryConsumption) {
          const totalDeduction = consumption.quantity * configItem.quantity * cartItem.quantity;
          if (totalDeduction === 0) continue;
          const master = inventoryItemById.get(consumption.inventoryItemId);
          if (!consumptionDeductsStock(consumption, master)) continue;
          rows.push({
            store_inventory_id: `${storeId}_${consumption.inventoryItemId}`,
            inventory_item_id: consumption.inventoryItemId,
            delta: -totalDeduction,
            type: 'Sale',
            notes: `Sold via assorted box: ${cartItem.name}`,
          });
        }
      }
    } else if (cartItem.inventoryConsumption) {
      for (const consumption of cartItem.inventoryConsumption) {
        const totalDeduction = consumption.quantity * cartItem.quantity;
        if (totalDeduction === 0) continue;
        const master = inventoryItemById.get(consumption.inventoryItemId);
        if (!consumptionDeductsStock(consumption, master)) continue;
        rows.push({
          store_inventory_id: `${storeId}_${consumption.inventoryItemId}`,
          inventory_item_id: consumption.inventoryItemId,
          delta: -totalDeduction,
          type: 'Sale',
          notes: `Sold: ${cartItem.name}`,
        });
      }
    }
  }
  return rows;
}