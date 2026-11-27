
import { getSupabase } from '@/lib/supabase/client';
import { assertNoError } from '@/lib/supabase/errors';
import { rowToExpense, rowToExpenseCategory } from '@/lib/supabase/mappers';
import type { Expense, ExpenseCategory } from '@/lib/types';

function newId(): string {
  return typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID()
    : `exp-${Date.now()}`;
}

export async function getExpenseCategories(): Promise<ExpenseCategory[]> {
  const supabase = getSupabase();
  const { data, error } = await supabase.from('expense_categories').select('*').order('name');
  assertNoError(error, 'getExpenseCategories');
  return (data ?? []).map((row) => rowToExpenseCategory(row));
}

export async function addExpenseCategory(categoryName: string): Promise<ExpenseCategory> {
  const supabase = getSupabase();
  const id = newId();
  const { error } = await supabase.from('expense_categories').insert({ id, name: categoryName });
  assertNoError(error, 'addExpenseCategory');
  return { id, name: categoryName };
}

export async function getExpenses(storeId: string): Promise<Expense[]> {
  if (!storeId) return [];
  const supabase = getSupabase();
  const { data, error } = await supabase.from('expenses').select('*').eq('store_id', storeId);
  assertNoError(error, 'getExpenses');
  return (data ?? []).map((row) => rowToExpense(row)).sort((a, b) => b.date.getTime() - a.date.getTime());
}

export async function addExpense(expenseData: Omit<Expense, 'id'>): Promise<string> {
  const supabase = getSupabase();
  const id = newId();
  const { error } = await supabase.from('expenses').insert({
    id,
    store_id: expenseData.storeId,
    date: new Date(expenseData.date).toISOString(),
    description: expenseData.description,
    amount: expenseData.amount,
    category_id: expenseData.categoryId,
    category_name: expenseData.categoryName,
    notes: expenseData.notes ?? null,
  });
  assertNoError(error, 'addExpense');
  return id;
}

export async function updateExpense(expenseId: string, expenseData: Partial<Omit<Expense, 'id'>>): Promise<void> {
  const supabase = getSupabase();
  const patch: Record<string, unknown> = {};
  if (expenseData.storeId !== undefined) patch.store_id = expenseData.storeId;
  if (expenseData.description !== undefined) patch.description = expenseData.description;
  if (expenseData.amount !== undefined) patch.amount = expenseData.amount;
  if (expenseData.categoryId !== undefined) patch.category_id = expenseData.categoryId;
  if (expenseData.categoryName !== undefined) patch.category_name = expenseData.categoryName;
  if (expenseData.notes !== undefined) patch.notes = expenseData.notes;
  if (expenseData.date) patch.date = new Date(expenseData.date).toISOString();
  const { error } = await supabase.from('expenses').update(patch).eq('id', expenseId);
  assertNoError(error, 'updateExpense');
}

export async function deleteExpense(expenseId: string): Promise<void> {
  const supabase = getSupabase();
  const { error } = await supabase.from('expenses').delete().eq('id', expenseId);
  assertNoError(error, 'deleteExpense');
}

export async function resetAllExpenses(storeId: string): Promise<void> {
  const supabase = getSupabase();
  const { error } = await supabase.from('expenses').delete().eq('store_id', storeId);
  assertNoError(error, 'resetAllExpenses');
}