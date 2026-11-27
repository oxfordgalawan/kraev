

import { getSupabase } from '@/lib/supabase/client';
import { assertNoError } from '@/lib/supabase/errors';
import { rowToInventoryLog } from '@/lib/supabase/mappers';
import type { InventoryLog } from '@/lib/types';

export async function getInventoryLogs(storeId: string): Promise<InventoryLog[]> {
  if (!storeId) return [];
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from('inventory_logs')
    .select('*')
    .eq('store_id', storeId)
    .order('timestamp', { ascending: false });
  assertNoError(error, 'getInventoryLogs');
  return (data ?? []).map((row) => rowToInventoryLog(row));
}