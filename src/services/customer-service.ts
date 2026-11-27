

import { getSupabase } from '@/lib/supabase/client';
import { assertNoError } from '@/lib/supabase/errors';
import { rowToCustomer, rowToPayment, rowToSale } from '@/lib/supabase/mappers';
import type { RegularCustomer, Sale, Payment } from '@/lib/types';
import { getPaymentsForCustomer } from './payment-service';

function newId(): string {
  return typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID()
    : `cust-${Date.now()}`;
}

export async function getRegularCustomers(): Promise<RegularCustomer[]> {
  const supabase = getSupabase();
  const { data, error } = await supabase.from('regular_customers').select('*').order('last_name');
  assertNoError(error, 'getRegularCustomers');
  const customers = (data ?? []).map((row) => rowToCustomer(row));
  customers.sort((a, b) => {
    if (a.lastName < b.lastName) return -1;
    if (a.lastName > b.lastName) return 1;
    return a.firstName.localeCompare(b.firstName);
  });
  return customers;
}

export async function searchRegularCustomers(searchQuery: string): Promise<RegularCustomer[]> {
  if (!searchQuery) return [];
  const supabase = getSupabase();
  const q = searchQuery.replace(/%/g, '');
  const { data, error } = await supabase
    .from('regular_customers')
    .select('*')
    .or(`first_name.ilike.%${q}%,last_name.ilike.%${q}%`);
  assertNoError(error, 'searchRegularCustomers');
  const map = new Map<string, RegularCustomer>();
  (data ?? []).forEach((row) => {
    const c = rowToCustomer(row);
    map.set(c.id, c);
  });
  return Array.from(map.values());
}

export async function addRegularCustomer(firstName: string, lastName: string): Promise<RegularCustomer> {
  const supabase = getSupabase();
  const id = newId();
  const { error } = await supabase.from('regular_customers').insert({
    id,
    first_name: firstName,
    last_name: lastName,
    store_credit: {},
  });
  assertNoError(error, 'addRegularCustomer');
  return { id, firstName, lastName, storeCredit: {} };
}

export async function updateRegularCustomer(
  customerId: string,
  data: Partial<Omit<RegularCustomer, 'id' | 'storeCredit'>>,
): Promise<void> {
  const supabase = getSupabase();
  const patch: Record<string, unknown> = {};
  if (data.firstName !== undefined) patch.first_name = data.firstName;
  if (data.lastName !== undefined) patch.last_name = data.lastName;
  const { error } = await supabase.from('regular_customers').update(patch).eq('id', customerId);
  assertNoError(error, 'updateRegularCustomer');
}

export async function deleteRegularCustomer(customerId: string): Promise<void> {
  const supabase = getSupabase();
  const { error } = await supabase.from('regular_customers').delete().eq('id', customerId);
  assertNoError(error, 'deleteRegularCustomer');
}

export async function getTransactionsForCustomer(storeId: string, customerId: string): Promise<(Sale | Payment)[]> {
  const supabase = getSupabase();
  const { data: salesData, error: salesErr } = await supabase
    .from('sales')
    .select('*')
    .eq('store_id', storeId)
    .eq('regular_customer_id', customerId);
  assertNoError(salesErr, 'getTransactionsForCustomer sales');

  const sales = (salesData ?? []).map((row) => rowToSale(row));
  const payments = await getPaymentsForCustomer(storeId, customerId);
  const allTransactions: (Sale | Payment)[] = [...sales, ...payments];
  allTransactions.sort((a, b) => {
    const dateA = 'createdAt' in a ? a.createdAt : a.paymentDate;
    const dateB = 'createdAt' in b ? b.createdAt : b.paymentDate;
    return dateA.getTime() - dateB.getTime();
  });
  return allTransactions;
}

export async function updateCustomerCreditForStore(
  storeId: string,
  customerId: string,
  amount: number,
): Promise<void> {
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from('regular_customers')
    .select('store_credit')
    .eq('id', customerId)
    .maybeSingle();
  assertNoError(error, 'updateCustomerCreditForStore');
  if (!data) throw new Error('Customer not found.');

  const credit = { ...(data.store_credit as Record<string, number>) };
  credit[storeId] = (credit[storeId] ?? 0) + amount;
  const { error: updErr } = await supabase
    .from('regular_customers')
    .update({ store_credit: credit })
    .eq('id', customerId);
  assertNoError(updErr, 'updateCustomerCreditForStore');
}

export function resetStoreCustomerCreditBalances(
  customerDocs: RegularCustomer[],
  storeId: string,
): { id: string; store_credit: Record<string, number> }[] {
  return customerDocs
    .filter((customer) => customer.storeCredit?.[storeId] != null)
    .map((customer) => {
      const newStoreCredit = { ...customer.storeCredit };
      delete newStoreCredit[storeId];
      return { id: customer.id, store_credit: newStoreCredit };
    });
}

export async function applyCustomerCreditResets(
  updates: { id: string; store_credit: Record<string, number> }[],
): Promise<void> {
  const supabase = getSupabase();
  for (const row of updates) {
    const { error } = await supabase
      .from('regular_customers')
      .update({ store_credit: row.store_credit })
      .eq('id', row.id);
    assertNoError(error, 'applyCustomerCreditResets');
  }
}