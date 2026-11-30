

"use client";

import { getSupabase } from '@/lib/supabase/client';
import { assertNoError } from '@/lib/supabase/errors';
import { rowToSale, saleToRpcPayload } from '@/lib/supabase/mappers';
import { buildStockAdjustments } from '@/lib/supabase/stock-adjustments';
import {
  consumptionDeductsStock,
  type Sale,
  type SaleItem,
  type CartItem,
  type InventoryItem,
} from '@/lib/types';
import { startOfDay, endOfDay } from 'date-fns';
import { recordCustomerPayment } from './payment-service';
import { getInventoryItems } from './inventory-service';
import { getMenuItems } from './menu-service';
import { generateOrderNumber } from '@/lib/order-number';
import {
  applyCustomerCreditResets,
  getRegularCustomers,
  resetStoreCustomerCreditBalances,
} from './customer-service';
import { removeKitchenQueueForSale } from './kitchen-queue-service';

/** Payload for creating a sale; omits fields computed inside the transaction. */
export type RecordSalePayload = Omit<
  Sale,
  'id' | 'timestamp' | 'createdAt' | 'status' | 'items' | 'isPaidInFull'
> & {
  items: CartItem[];
};

export type RecordSaleResult = {
  saleId: string;
  pickupNumber: number;
  orderNumber: number;
};

export async function recordSale(saleData: RecordSalePayload): Promise<RecordSaleResult> {
  const supabase = getSupabase();
  const inventoryItemsList = await getInventoryItems();
  const inventoryItemById = new Map<string, InventoryItem>(inventoryItemsList.map((i) => [i.id, i]));

  if (saleData.onCredit && saleData.regularCustomerId) {
    const { data: customer, error } = await supabase
      .from('regular_customers')
      .select('id')
      .eq('id', saleData.regularCustomerId)
      .maybeSingle();
    assertNoError(error, 'recordSale customer');
    if (!customer) throw new Error('Customer not found during transaction.');
  }

  const now = new Date();
  const assignedOrderNumber = generateOrderNumber();
  const saleItems: SaleItem[] = saleData.items.map((item) => ({
    id: item.id,
    name: item.name,
    price: item.price,
    quantity: item.quantity,
    configuration: item.selectedConfiguration || null,
    isPreOrder: saleData.isPreOrder,
  }));

  const finalTimestamp = saleData.isPreOrder && saleData.pickupDate ? saleData.pickupDate : now;
  const finalSale: Omit<Sale, 'id'> = {
    storeId: saleData.storeId,
    items: saleItems,
    subtotal: saleData.subtotal,
    discount: saleData.discount,
    total: saleData.total,
    paymentMethod: saleData.paymentMethod,
    referenceNumber: saleData.referenceNumber || null,
    customerName: saleData.customerName || null,
    specialInstructions: saleData.specialInstructions || null,
    timestamp: finalTimestamp,
    createdAt: now,
    isPreOrder: saleData.isPreOrder,
    seniorDiscountDetails: saleData.seniorDiscountDetails || null,
    phoneNumber: saleData.phoneNumber || null,
    pickupDate: saleData.pickupDate || null,
    amountPaid: saleData.amountPaid,
    isPaidInFull: !saleData.onCredit && saleData.amountPaid >= saleData.total,
    onCredit: saleData.onCredit,
    regularCustomerId: saleData.regularCustomerId,
    status: 'COMPLETED',
    tableId: saleData.tableId ?? null,
    tableLabel: saleData.tableLabel ?? null,
    serviceType: saleData.serviceType ?? null,
    orderNumber: assignedOrderNumber,
    pickupNumber: 0,
  };

  const stockAdjustments = saleData.isPreOrder
    ? []
    : buildStockAdjustments(saleData.storeId, saleData.items, inventoryItemById);

  const { data, error } = await supabase.rpc('record_sale', {
    p_store_id: saleData.storeId,
    p_sale: saleToRpcPayload(finalSale, assignedOrderNumber),
    p_stock_adjustments: stockAdjustments,
  });

  if (error) {
    console.error('Error recording sale: ', error);
    throw new Error(error.message);
  }

  const result = data as { sale_id: string; pickup_number: number; order_number: number };
  return {
    saleId: result.sale_id,
    pickupNumber: result.pickup_number,
    orderNumber: result.order_number ?? assignedOrderNumber,
  };
}

export async function getSales(storeId: string): Promise<Sale[]> {
  if (!storeId) return [];
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from('sales')
    .select('*')
    .eq('store_id', storeId)
    .order('created_at', { ascending: false });
  assertNoError(error, 'getSales');
  return (data ?? []).map((row) => rowToSale(row));
}

export async function getSalesForToday(storeId: string): Promise<Sale[]> {
  return getSalesInRange(storeId, new Date(), new Date());
}

export async function getSalesInRange(storeId: string, from: Date, to: Date): Promise<Sale[]> {
  if (!storeId) return [];
  const start = startOfDay(from).toISOString();
  const end = endOfDay(to).toISOString();
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from('sales')
    .select('*')
    .eq('store_id', storeId)
    .gte('created_at', start)
    .lte('created_at', end);
  assertNoError(error, 'getSalesInRange');
  return (data ?? [])
    .map((row) => rowToSale(row))
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
}

export async function resetAllTransactionalData(storeId: string): Promise<void> {
  const supabase = getSupabase();
  const deletes = [
    supabase.from('sales').delete().eq('store_id', storeId),
    supabase.from('eod_reports').delete().eq('store_id', storeId),
    supabase.from('inventory_logs').delete().eq('store_id', storeId),
    supabase.from('expenses').delete().eq('store_id', storeId),
    supabase.from('payments').delete().eq('store_id', storeId),
  ];
  await Promise.all(deletes);

  const customers = await getRegularCustomers();
  const creditUpdates = resetStoreCustomerCreditBalances(customers, storeId);
  await applyCustomerCreditResets(creditUpdates);
}

export async function settlePreOrderPayment(sale: Sale, amount: number): Promise<void> {
  await recordCustomerPayment(
    sale.storeId,
    sale.regularCustomerId || null,
    amount,
    `Settlement for Pre-order ID: ${sale.id.substring(0, 5)}...`,
    sale.id,
  );
}

export async function updateSaleTableAssignment(
  saleId: string,
  patch: {
    tableId: string | null;
    tableLabel: string | null;
    serviceType?: 'dine-in' | 'takeout' | null;
  },
): Promise<void> {
  const supabase = getSupabase();
  const body: Record<string, unknown> = {
    table_id: patch.tableId,
    table_label: patch.tableLabel,
  };
  if (patch.serviceType !== undefined) body.service_type = patch.serviceType;
  const { error } = await supabase.from('sales').update(body).eq('id', saleId);
  assertNoError(error, 'updateSaleTableAssignment');
}

export async function allocatePickupNumber(storeId: string): Promise<number> {
  const supabase = getSupabase();
  const { data, error } = await supabase.rpc("allocate_pickup_number", { p_store_id: storeId });
  assertNoError(error, "allocatePickupNumber");
  const n = Number(data);
  if (!Number.isFinite(n) || n < 1) throw new Error("Could not allocate order number.");
  return n;
}

export async function updateSalePickupNumber(saleId: string, pickupNumber: number): Promise<void> {
  const supabase = getSupabase();
  const { error } = await supabase.from('sales').update({ pickup_number: pickupNumber }).eq('id', saleId);
  assertNoError(error, 'updateSalePickupNumber');
}

export async function reschedulePreOrder(saleId: string, newPickupDate: Date): Promise<void> {
  const supabase = getSupabase();
  const iso = newPickupDate.toISOString();
  const { error } = await supabase
    .from('sales')
    .update({ pickup_date: iso, timestamp: iso })
    .eq('id', saleId);
  assertNoError(error, 'reschedulePreOrder');
}

export async function updatePreOrderNote(saleId: string, newNote: string): Promise<void> {
  const supabase = getSupabase();
  const { error } = await supabase.from('sales').update({ special_instructions: newNote }).eq('id', saleId);
  assertNoError(error, 'updatePreOrderNote');
}

export async function voidSale(saleId: string, voidedByUserId: string): Promise<void> {
  const supabase = getSupabase();
  const { data: saleRow, error: saleErr } = await supabase.from('sales').select('*').eq('id', saleId).maybeSingle();
  assertNoError(saleErr, 'voidSale');
  if (!saleRow || saleRow.status === 'VOIDED') {
    throw new Error('Sale not found or has already been voided.');
  }

  const saleData = rowToSale(saleRow);
  const menuItems = await getMenuItems(saleData.storeId);
  const inventoryItems = await getInventoryItems();
  const inventoryItemMap = new Map(inventoryItems.map((i) => [i.id, i]));

  if (!saleData.isPreOrder) {
    for (const saleItem of saleData.items) {
      const itemsToProcess = saleItem.configuration
        ? saleItem.configuration.map((c) => ({
            menuItemId: c.menuItemId,
            quantity: c.quantity * saleItem.quantity,
            name: c.name,
          }))
        : [
            {
              menuItemId: saleItem.id,
              quantity: saleItem.quantity,
              name: saleItem.name,
            },
          ];

      for (const item of itemsToProcess) {
        const menuItem = menuItems.find(
          (mi) => mi.id === item.menuItemId || `${mi.baseProductId}_${mi.id}` === item.menuItemId,
        );
        if (menuItem?.inventoryConsumption) {
          for (const consumption of menuItem.inventoryConsumption) {
            const totalQuantityToRestore = consumption.quantity * item.quantity;
            if (totalQuantityToRestore === 0) continue;
            const masterInvItem = inventoryItemMap.get(consumption.inventoryItemId);
            if (consumptionDeductsStock(consumption, masterInvItem)) {
              const invId = `${saleData.storeId}_${consumption.inventoryItemId}`;
              const { data: invRow } = await supabase
                .from('store_inventory')
                .select('stock')
                .eq('id', invId)
                .maybeSingle();
              const current = Number(invRow?.stock ?? 0);
              await supabase.from('store_inventory').update({ stock: current + totalQuantityToRestore }).eq('id', invId);
            }
            await supabase.from('inventory_logs').insert({
              store_id: saleData.storeId,
              inventory_item_id: consumption.inventoryItemId,
              inventory_item_name: masterInvItem?.name || 'Unknown Item',
              adjustment: totalQuantityToRestore,
              type: 'Void',
              notes: `Voided Sale ID: ${saleId.substring(0, 5)}... for item: ${saleItem.name}`,
              timestamp: new Date().toISOString(),
              unit: masterInvItem?.unit || 'pcs',
            });
          }
        }
      }
    }
  }

  if (saleData.onCredit && saleData.regularCustomerId) {
    const amountToReverse = saleData.total - saleData.amountPaid;
    if (amountToReverse > 0) {
      const { data: customer } = await supabase
        .from('regular_customers')
        .select('store_credit')
        .eq('id', saleData.regularCustomerId)
        .maybeSingle();
      if (customer) {
        const credit = { ...(customer.store_credit as Record<string, number>) };
        credit[saleData.storeId] = (credit[saleData.storeId] ?? 0) - amountToReverse;
        await supabase
          .from('regular_customers')
          .update({ store_credit: credit })
          .eq('id', saleData.regularCustomerId);
      }
    }
  }

  const { error: voidErr } = await supabase
    .from('sales')
    .update({
      status: 'VOIDED',
      voided_at: new Date().toISOString(),
      voided_by: voidedByUserId,
    })
    .eq('id', saleId);
  assertNoError(voidErr, 'voidSale');
}

export async function markSaleServed(saleId: string, servedByUserId: string): Promise<void> {
  const supabase = getSupabase();
  const { data: saleRow, error: fetchErr } = await supabase
    .from('sales')
    .select('id, status, served_at')
    .eq('id', saleId)
    .maybeSingle();
  assertNoError(fetchErr, 'markSaleServed');
  if (!saleRow) throw new Error('Sale not found.');
  if (saleRow.status === 'VOIDED') throw new Error('Cannot mark a voided sale as served.');
  if (saleRow.served_at) throw new Error('Sale has already been marked as served.');

  const servedAt = new Date().toISOString();
  const { error: updateErr } = await supabase
    .from('sales')
    .update({ served_at: servedAt, served_by: servedByUserId })
    .eq('id', saleId);
  assertNoError(updateErr, 'markSaleServed');

  await removeKitchenQueueForSale(saleId);
}