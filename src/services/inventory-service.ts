

import { getSupabase } from '@/lib/supabase/client';
import { assertNoError } from '@/lib/supabase/errors';
import { rowToInventoryItem, rowToStoreInventory } from '@/lib/supabase/mappers';
import {
  InventoryItem,
  InventoryAdjustmentType,
  StoreInventory,
  UnitOfMeasurement,
  CartItem,
} from '@/lib/types';

function newItemId(): string {
  return typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID()
    : `inv-${Date.now()}`;
}

export async function getInventoryItems(): Promise<InventoryItem[]> {
  const supabase = getSupabase();
  const { data, error } = await supabase.from('inventory_items').select('*').order('name');
  assertNoError(error, 'getInventoryItems');
  return (data ?? []).map((row) => rowToInventoryItem(row));
}

export async function getStoreInventory(storeId: string): Promise<StoreInventory[]> {
  const supabase = getSupabase();
  const { data, error } = await supabase.from('store_inventory').select('*').eq('store_id', storeId);
  assertNoError(error, 'getStoreInventory');
  return (data ?? []).map((row) => rowToStoreInventory(row));
}

export async function addInventoryItem(item: Omit<InventoryItem, 'id'>): Promise<InventoryItem> {
  const supabase = getSupabase();
  const id = newItemId();
  const tracksStock = item.tracksStock !== false;
  const { error: itemErr } = await supabase.from('inventory_items').insert({
    id,
    name: item.name,
    unit: item.unit,
    tracks_stock: tracksStock,
  });
  assertNoError(itemErr, 'addInventoryItem');

  const { data: stores, error: storesErr } = await supabase.from('stores').select('id');
  assertNoError(storesErr, 'addInventoryItem stores');
  if (stores?.length) {
    const rows = stores.map((s) => ({
      id: `${s.id}_${id}`,
      store_id: s.id,
      inventory_item_id: id,
      item_name: item.name,
      stock: 0,
      unit: item.unit,
      tracks_stock: tracksStock,
    }));
    const { error: siErr } = await supabase.from('store_inventory').insert(rows);
    assertNoError(siErr, 'addInventoryItem store_inventory');
  }

  return { id, name: item.name, unit: item.unit, tracksStock };
}

export async function updateInventoryItemMaster(
  itemId: string,
  name: string,
  unit: UnitOfMeasurement,
  tracksStock: boolean,
): Promise<void> {
  const supabase = getSupabase();
  const { error: itemErr } = await supabase
    .from('inventory_items')
    .update({ name, unit, tracks_stock: tracksStock })
    .eq('id', itemId);
  assertNoError(itemErr, 'updateInventoryItemMaster');

  const { error: siErr } = await supabase
    .from('store_inventory')
    .update({ item_name: name, unit, tracks_stock: tracksStock })
    .eq('inventory_item_id', itemId);
  assertNoError(siErr, 'updateInventoryItemMaster store_inventory');
}

export async function deleteInventoryItem(itemId: string): Promise<void> {
  const supabase = getSupabase();
  const { data: menuRows, error: menuErr } = await supabase.from('menu_items').select('id,name,inventory_consumption');
  assertNoError(menuErr, 'deleteInventoryItem menu');
  const consuming = (menuRows ?? []).filter((d) => {
    const rows = d.inventory_consumption as { inventoryItemId?: string }[] | undefined;
    return rows?.some((r) => r.inventoryItemId === itemId);
  });
  if (consuming.length > 0) {
    const productNames = consuming.map((d) => d.name).join(', ');
    throw new Error(
      `Cannot delete item. It is used by the following product(s): ${productNames}. Please update these products first.`,
    );
  }

  const { error: delErr } = await supabase.from('inventory_items').delete().eq('id', itemId);
  assertNoError(delErr, 'deleteInventoryItem');
  const { error: siErr } = await supabase.from('store_inventory').delete().eq('inventory_item_id', itemId);
  assertNoError(siErr, 'deleteInventoryItem store_inventory');
}

export async function updateInventoryStock(storeId: string, itemId: string, deduction: number): Promise<void> {
  const supabase = getSupabase();
  const { data, error: getErr } = await supabase
    .from('store_inventory')
    .select('stock')
    .eq('id', `${storeId}_${itemId}`)
    .maybeSingle();
  assertNoError(getErr, 'updateInventoryStock');
  const stock = Number(data?.stock ?? 0) - deduction;
  const { error } = await supabase
    .from('store_inventory')
    .update({ stock })
    .eq('id', `${storeId}_${itemId}`);
  assertNoError(error, 'updateInventoryStock');
}

/** Legacy Firestore transaction signature kept for importers that still reference it. */
export async function deductStockForSale(
  _storeId: string,
  _cartItems: CartItem[],
  _transaction: unknown,
  _inventoryItemById: Map<string, InventoryItem>,
): Promise<void> {
  return;
}

interface LogAndAdjustInventoryParams {
  storeId: string;
  itemId: string;
  itemName: string;
  itemUnit: UnitOfMeasurement;
  adjustment: number;
  type: InventoryAdjustmentType;
  notes: string;
}

export async function logAndAdjustInventory({
  storeId,
  itemId,
  itemName,
  itemUnit,
  adjustment,
  type,
  notes,
}: LogAndAdjustInventoryParams): Promise<void> {
  const supabase = getSupabase();
  const invId = `${storeId}_${itemId}`;
  const { data, error: getErr } = await supabase.from('store_inventory').select('stock').eq('id', invId).maybeSingle();
  assertNoError(getErr, 'logAndAdjustInventory');
  const stock = Number(data?.stock ?? 0) + adjustment;
  const { error: updErr } = await supabase.from('store_inventory').update({ stock }).eq('id', invId);
  assertNoError(updErr, 'logAndAdjustInventory stock');

  const { error: logErr } = await supabase.from('inventory_logs').insert({
    store_id: storeId,
    inventory_item_id: itemId,
    inventory_item_name: itemName,
    adjustment,
    type,
    notes,
    timestamp: new Date().toISOString(),
    unit: itemUnit,
  });
  assertNoError(logErr, 'logAndAdjustInventory log');
}

export async function resetAllInventoryStock(storeId: string): Promise<void> {
  const supabase = getSupabase();
  const { error } = await supabase.from('store_inventory').update({ stock: 0 }).eq('store_id', storeId);
  assertNoError(error, 'resetAllInventoryStock');
}