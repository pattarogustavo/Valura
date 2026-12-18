import { useState, useEffect, useCallback, useMemo } from 'react';
import * as RecurringRepo from '../repositories/recurring.repository';
import * as TxRepo from '../repositories/transaction.repository';
import { getHistoricalRate } from '../lib/fx';
import { isDueInMonth, occurrenceDateFor, periodKey } from '../lib/recurring';
import type {
  RecurringTransaction, CreateRecurringInput, UpdateRecurringInput,
  PendingRecurringOccurrence, Result,
} from '../types';

interface UseRecurringReturn {
  recurring:        RecurringTransaction[];
  loading:          boolean;
  error:            string | null;
  addRecurring:     (input: CreateRecurringInput) => Promise<Result<RecurringTransaction>>;
  updateRecurring:  (id: string, input: UpdateRecurringInput) => Promise<Result<RecurringTransaction>>;
  deleteRecurring:  (id: string) => Promise<Result<void>>;
  refresh:          () => Promise<void>;
}

export function useRecurring(userId: string): UseRecurringReturn {
  const [recurring, setRecurring] = useState<RecurringTransaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!userId) { setLoading(false); return; }
    setLoading(true);
    const result = await RecurringRepo.getRecurring(userId);
    if (result.ok) { setRecurring(result.data); setError(null); }
    else setError(result.error);
    setLoading(false);
  }, [userId]);

  useEffect(() => { load(); }, [load]);

  const addRecurring = useCallback(async (input: CreateRecurringInput) => {
    const result = await RecurringRepo.createRecurring(userId, input);
    if (result.ok) setRecurring(prev => [...prev, result.data]);
    return result;
  }, [userId]);

  const updateRecurringFn = useCallback(async (id: string, input: UpdateRecurringInput) => {
    const result = await RecurringRepo.updateRecurring(userId, id, input);
    if (result.ok) setRecurring(prev => prev.map(r => r.id === id ? result.data : r));
    return result;
  }, [userId]);

  const deleteRecurringFn = useCallback(async (id: string) => {
    const result = await RecurringRepo.deleteRecurring(userId, id);
    if (result.ok) setRecurring(prev => prev.filter(r => r.id !== id));
    return result;
  }, [userId]);

  return {
    recurring, loading, error,
    addRecurring,
    updateRecurring: updateRecurringFn,
    deleteRecurring: deleteRecurringFn,
    refresh: load,
  };
}

interface UsePendingRecurringReturn {
  pending: PendingRecurringOccurrence[];
  loading: boolean;
  approve: (p: PendingRecurringOccurrence) => Promise<Result<void>>;
  reject:  (p: PendingRecurringOccurrence) => Promise<Result<void>>;
  refresh: () => Promise<void>;
}

/** Recurring rules due this month that haven't been approved or rejected
 *  yet — what the Add Transaction screen shows for the user to action. */
export function usePendingRecurring(userId: string, year: number, month: number): UsePendingRecurringReturn {
  const [pending, setPending] = useState<PendingRecurringOccurrence[]>([]);
  const [loading, setLoading] = useState(true);
  const thisPeriodKey = useMemo(() => periodKey(year, month), [year, month]);

  const load = useCallback(async () => {
    if (!userId) { setLoading(false); return; }
    setLoading(true);

    const rulesResult = await RecurringRepo.getRecurring(userId);
    if (!rulesResult.ok) { setLoading(false); return; }

    const due = rulesResult.data.filter(r => r.active && isDueInMonth(r, year, month));
    if (due.length === 0) { setPending([]); setLoading(false); return; }

    const occResult = await RecurringRepo.getOccurrences(userId, [thisPeriodKey]);
    const actioned = new Set(
      occResult.ok ? occResult.data.map(o => `${o.recurring_id}:${o.period_key}`) : []
    );

    const list: PendingRecurringOccurrence[] = due
      .filter(r => !actioned.has(`${r.id}:${thisPeriodKey}`))
      .map(r => ({ recurring: r, periodKey: thisPeriodKey, occurrenceDate: occurrenceDateFor(r, year, month) }));

    setPending(list);
    setLoading(false);
  }, [userId, year, month, thisPeriodKey]);

  useEffect(() => { load(); }, [load]);

  const approve = useCallback(async (p: PendingRecurringOccurrence): Promise<Result<void>> => {
    const fxRate = await getHistoricalRate(p.recurring.currency, 'CHF', p.occurrenceDate);
    const txResult = await TxRepo.createTransaction(userId, {
      description: p.recurring.description,
      amount: p.recurring.amount,
      currency: p.recurring.currency,
      fx_rate: fxRate,
      cat_id: p.recurring.cat_id,
      type: p.recurring.type,
      date: p.occurrenceDate,
      notes: null,
    });
    if (!txResult.ok) return { ok: false, error: txResult.error };

    const occResult = await RecurringRepo.recordOccurrence(userId, p.recurring.id, p.periodKey, 'approved', txResult.data.id);
    if (!occResult.ok) return occResult;

    setPending(prev => prev.filter(x => x.recurring.id !== p.recurring.id));
    return { ok: true, data: undefined };
  }, [userId]);

  const reject = useCallback(async (p: PendingRecurringOccurrence): Promise<Result<void>> => {
    const result = await RecurringRepo.recordOccurrence(userId, p.recurring.id, p.periodKey, 'rejected');
    if (result.ok) setPending(prev => prev.filter(x => x.recurring.id !== p.recurring.id));
    return result;
  }, [userId]);

  return { pending, loading, approve, reject, refresh: load };
}
