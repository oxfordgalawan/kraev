

"use client";

import { getSupabase } from '@/lib/supabase/client';
import { assertNoError } from '@/lib/supabase/errors';
import { rowToPayment } from '@/lib/supabase/mappers';
import type { Payment } from '@/lib/types';
import { startOfDay, endOfDay } from 'date-fns';

function newId(): string {
  return typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID()
    : `pay-${Date.now()}`;
}

export async function recordCustomerPayment(
  storeId: string,
  customerId: string | null,
  amount: number,
  notes?: string,
  saleId?: string,
): Promise<string> {
  const supabase = getSupabase();
  const id = newId();
  const paymentDate = new Date();

  try {
    if (customerId) {
      const { data: customer, error: custErr } = await supabase
        .from('regular_customers')
        .select('store_credit')
        .eq('id', customerId)
        .maybeSingle();
      assertNoError(custErr, 'recordCustomerPayment customer');
      if (!customer) throw new Error('Customer not found.');

      const credit = { ...(customer.store_credit as Record<string, number>) };
      credit[storeId] = (credit[storeId] ?? 0) - amount;
      const { error: creditErr } = await supabase
        .from('regular_customers')
        .update({ store_credit: credit })
        .eq('id', customerId);
      assertNoError(creditErr, 'recordCustomerPayment credit');
    }

    const { error: payErr } = await supabase.from('payments').insert({
      id,
      customer_id: customerId || '',
      store_id: storeId,
      amount,
      payment_date: paymentDate.toISOString(),
      notes: notes || '',
      sale_id: saleId || null,
    });
    assertNoError(payErr, 'recordCustomerPayment');

    if (saleId) {
      const { data: sale, error: saleGetErr } = await supabase
        .from('sales')
        .select('amount_paid')
        .eq('id', saleId)
        .maybeSingle();
      assertNoError(saleGetErr, 'recordCustomerPayment sale read');
      const currentPaid = Number(sale?.amount_paid ?? 0);
      const { error: saleUpdErr } = await supabase
        .from('sales')
        .update({ amount_paid: currentPaid + amount, is_paid_in_full: true })
        .eq('id', saleId);
      assertNoError(saleUpdErr, 'recordCustomerPayment sale update');
    }

    return id;
  } catch (e) {
    console.error('Payment transaction failed: ', e);
    if (e instanceof Error) throw e;
    throw new Error('Failed to record payment.');
  }
}

export async function getPaymentsForCustomer(storeId: string, customerId: string): Promise<Payment[]> {
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from('payments')
    .select('*')
    .eq('store_id', storeId)
    .eq('customer_id', customerId);
  assertNoError(error, 'getPaymentsForCustomer');
  return (data ?? []).map((row) => rowToPayment(row));
}

export async function getPaymentsForDate(storeId: string, date: Date): Promise<Payment[]> {
  return getPaymentsInRange(storeId, date, date);
}

export async function getPaymentsInRange(storeId: string, from: Date, to: Date): Promise<Payment[]> {
  if (!storeId) return [];
  const start = startOfDay(from).toISOString();
  const end = endOfDay(to).toISOString();
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from('payments')
    .select('*')
    .eq('store_id', storeId)
    .gte('payment_date', start)
    .lte('payment_date', end);
  assertNoError(error, 'getPaymentsInRange');
  return (data ?? [])
    .map((row) => rowToPayment(row))
    .sort((a, b) => b.paymentDate.getTime() - a.paymentDate.getTime());
}

export async function getPayments(storeId: string): Promise<Payment[]> {
  if (!storeId) return [];
  const supabase = getSupabase();
  const { data, error } = await supabase.from('payments').select('*').eq('store_id', storeId);
  assertNoError(error, 'getPayments');
  return (data ?? [])
    .map((row) => rowToPayment(row))
    .sort((a, b) => b.paymentDate.getTime() - a.paymentDate.getTime());
}