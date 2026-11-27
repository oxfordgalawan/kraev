
import { getSupabase } from '@/lib/supabase/client';
import { assertNoError } from '@/lib/supabase/errors';
import { rowToStore, storeToRow } from '@/lib/supabase/mappers';
import type { Store } from '@/lib/types';

function newId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `store-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

export async function getStores(): Promise<Store[]> {
  const supabase = getSupabase();
  const { data, error } = await supabase.from('stores').select('*').order('name');
  assertNoError(error, 'getStores');
  return (data ?? []).map((row) => rowToStore(row));
}

export async function getStore(storeId: string): Promise<Store | null> {
  const supabase = getSupabase();
  const { data, error } = await supabase.from('stores').select('*').eq('id', storeId).maybeSingle();
  assertNoError(error, 'getStore');
  if (!data) return null;
  return rowToStore(data);
}

export async function addStore(storeData: Omit<Store, 'id'>): Promise<Store> {
  const supabase = getSupabase();
  const id = newId();
  const { error: storeErr } = await supabase.from('stores').insert(storeToRow({ id, ...storeData }));
  assertNoError(storeErr, 'addStore');

  const { data: items, error: itemsErr } = await supabase.from('inventory_items').select('*');
  assertNoError(itemsErr, 'addStore inventory list');

  if (items?.length) {
    const rows = items.map((item) => ({
      id: `${id}_${item.id}`,
      store_id: id,
      inventory_item_id: item.id,
      item_name: item.name,
      stock: 0,
      unit: item.unit,
      tracks_stock: item.tracks_stock !== false,
    }));
    const { error: siErr } = await supabase.from('store_inventory').insert(rows);
    assertNoError(siErr, 'addStore store_inventory');
  }

  return { id, ...storeData };
}

export async function updateStore(storeId: string, storeData: Partial<Omit<Store, 'id'>>): Promise<void> {
  const supabase = getSupabase();
  const patch = storeToRow({ ...storeData, id: storeId });
  const { error } = await supabase.from('stores').update(patch).eq('id', storeId);
  assertNoError(error, 'updateStore');
}

export async function deleteStore(storeId: string): Promise<void> {
  const supabase = getSupabase();
  const { error } = await supabase.from('stores').delete().eq('id', storeId);
  assertNoError(error, 'deleteStore');
}