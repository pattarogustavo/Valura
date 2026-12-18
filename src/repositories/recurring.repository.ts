import { supabase } from '../lib/supabase';
import type {
  RecurringTransaction, CreateRecurringInput, UpdateRecurringInput,
  RecurringOccurrence, Result,
} from '../types';

// ─── RECURRING RULES ──────────────────────────────────────────────────────────

export async function getRecurring(userId: string): Promise<Result<RecurringTransaction[]>> {
  const { data, error } = await supabase
    .from('recurring_transactions')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: true });

  if (error) return { ok: false, error: error.message };
  return { ok: true, data: data as RecurringTransaction[] };
}

export async function createRecurring(
  userId: string,
  input: CreateRecurringInput
): Promise<Result<RecurringTransaction>> {
  const { data, error } = await supabase
    .from('recurring_transactions')
    .insert({ ...input, user_id: userId })
    .select()
    .single();

  if (error) return { ok: false, error: error.message };
  return { ok: true, data: data as RecurringTransaction };
}

export async function updateRecurring(
  userId: string,
  id: string,
  input: UpdateRecurringInput
): Promise<Result<RecurringTransaction>> {
  const { data, error } = await supabase
    .from('recurring_transactions')
    .update(input)
    .eq('id', id)
    .eq('user_id', userId)
    .select()
    .single();

  if (error) return { ok: false, error: error.message };
  return { ok: true, data: data as RecurringTransaction };
}

export async function deleteRecurring(userId: string, id: string): Promise<Result<void>> {
  const { error } = await supabase
    .from('recurring_transactions')
    .delete()
    .eq('id', id)
    .eq('user_id', userId);

  if (error) return { ok: false, error: error.message };
  return { ok: true, data: undefined };
}

// ─── OCCURRENCES (per-period approve/reject tracking) ─────────────────────────

/** Occurrence rows for a set of period keys — used to find out which
 *  recurring rules have already been actioned this month. */
export async function getOccurrences(
  userId: string,
  periodKeys: string[]
): Promise<Result<RecurringOccurrence[]>> {
  if (periodKeys.length === 0) return { ok: true, data: [] };

  const { data, error } = await supabase
    .from('recurring_occurrences')
    .select('*')
    .eq('user_id', userId)
    .in('period_key', periodKeys);

  if (error) return { ok: false, error: error.message };
  return { ok: true, data: data as RecurringOccurrence[] };
}

export async function recordOccurrence(
  userId: string,
  recurringId: string,
  periodKey: string,
  status: 'approved' | 'rejected',
  transactionId?: string
): Promise<Result<void>> {
  const { error } = await supabase
    .from('recurring_occurrences')
    .insert({
      user_id: userId,
      recurring_id: recurringId,
      period_key: periodKey,
      status,
      transaction_id: transactionId ?? null,
    });

  if (error) return { ok: false, error: error.message };
  return { ok: true, data: undefined };
}
