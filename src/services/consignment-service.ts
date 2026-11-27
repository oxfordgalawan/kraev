
import { getSupabase } from '@/lib/supabase/client';
import { assertNoError } from '@/lib/supabase/errors';
import { rowToConsignment } from '@/lib/supabase/mappers';
import type { ConsignmentIncome } from '@/lib/types';

function newId(): string {
  return typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID()
    : `cons-${Date.now()}`;
}

export async function getConsignmentIncomes(storeId: string): Promise<ConsignmentIncome[]> {
  if (!storeId) return [];
  const supabase = getSupabase();
  const { data, error } = await supabase.from('consignment_incomes').select('*').eq('store_id', storeId);
  assertNoError(error, 'getConsignmentIncomes');
  return (data ?? []).map((row) => rowToConsignment(row)).sort((a, b) => b.date.getTime() - a.date.getTime());
}

export async function addConsignmentIncome(incomeData: Omit<ConsignmentIncome, 'id'>): Promise<string> {
  const supabase = getSupabase();
  const id = newId();
  const { error } = await supabase.from('consignment_incomes').insert({
    id,
    store_id: incomeData.storeId,
    date: new Date(incomeData.date).toISOString(),
    description: incomeData.description,
    amount: incomeData.amount,
    notes: incomeData.notes ?? null,
  });
  assertNoError(error, 'addConsignmentIncome');
  return id;
}

export async function updateConsignmentIncome(
  incomeId: string,
  incomeData: Partial<Omit<ConsignmentIncome, 'id'>>,
): Promise<void> {
  const supabase = getSupabase();
  const patch: Record<string, unknown> = {};
  if (incomeData.storeId !== undefined) patch.store_id = incomeData.storeId;
  if (incomeData.description !== undefined) patch.description = incomeData.description;
  if (incomeData.amount !== undefined) patch.amount = incomeData.amount;
  if (incomeData.notes !== undefined) patch.notes = incomeData.notes;
  if (incomeData.date) patch.date = new Date(incomeData.date).toISOString();
  const { error } = await supabase.from('consignment_incomes').update(patch).eq('id', incomeId);
  assertNoError(error, 'updateConsignmentIncome');
}

export async function deleteConsignmentIncome(incomeId: string): Promise<void> {
  const supabase = getSupabase();
  const { error } = await supabase.from('consignment_incomes').delete().eq('id', incomeId);
  assertNoError(error, 'deleteConsignmentIncome');
}