import { getSupabase } from '@/lib/supabase/client';
import { assertNoError } from '@/lib/supabase/errors';
import { rowToCategory } from '@/lib/supabase/mappers';
import type { Category } from '@/lib/types';

function newId(): string {
  return typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID()
    : `cat-${Date.now()}`;
}

export async function getCategories(): Promise<Category[]> {
  const supabase = getSupabase();
  const { data, error } = await supabase.from('categories').select('*').order('name');
  assertNoError(error, 'getCategories');
  return (data ?? []).map((row) => rowToCategory(row));
}

export async function addCategory(category: Omit<Category, 'id'>): Promise<Category> {
  const supabase = getSupabase();
  const id = newId();
  const { error } = await supabase.from('categories').insert({ id, ...category });
  assertNoError(error, 'addCategory');
  return { id, ...category };
}

export async function updateCategory(categoryId: string, data: Partial<Omit<Category, 'id'>>): Promise<void> {
  const supabase = getSupabase();
  const { error } = await supabase.from('categories').update(data).eq('id', categoryId);
  assertNoError(error, 'updateCategory');
}

export async function deleteCategory(categoryId: string): Promise<void> {
  const supabase = getSupabase();
  const { data: category, error: catErr } = await supabase
    .from('categories')
    .select('name')
    .eq('id', categoryId)
    .maybeSingle();
  assertNoError(catErr, 'deleteCategory');
  if (!category) throw new Error('Category not found.');

  const categoryName = category.name as string;

  const { count: baseCount, error: bpErr } = await supabase
    .from('base_products')
    .select('*', { count: 'exact', head: true })
    .eq('category', categoryName);
  assertNoError(bpErr, 'deleteCategory base_products');

  const { count: simpleCount, error: miErr } = await supabase
    .from('menu_items')
    .select('*', { count: 'exact', head: true })
    .eq('category', categoryName)
    .is('base_product_id', null);
  assertNoError(miErr, 'deleteCategory menu_items');

  const totalUsage = (baseCount ?? 0) + (simpleCount ?? 0);
  if (totalUsage > 0) {
    throw new Error(
      `Cannot delete category. It is used by ${totalUsage} product(s). Please update or delete those products first.`,
    );
  }

  const { error } = await supabase.from('categories').delete().eq('id', categoryId);
  assertNoError(error, 'deleteCategory');
}