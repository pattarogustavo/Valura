import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Transaction } from '../types';

/**
 * Exchange rates via Frankfurter (https://frankfurter.dev — free, no API
 * key, ECB reference rates, updated on banking days).
 *
 * Two different needs, two different caching strategies:
 *  - `getHistoricalRate` freezes the rate between a transaction's own
 *    currency and CHF (our internal anchor) on the date it happened. That
 *    rate never changes once fetched, so it's cached forever.
 *  - `getLatestRate` is used only to convert CHF-denominated totals into
 *    whatever currency the user wants to *view* amounts in right now, so
 *    it's cached per calendar day (good enough — these are summaries, not
 *    bank transfers).
 */

const HIST_PREFIX   = 'valura:fxHist:';
const LATEST_PREFIX = 'valura:fxLatest:';

/** CHF-equivalent of a transaction — every total/sum/goal comparison in the
 *  app is computed in CHF (the internal anchor currency) and only
 *  converted to the user's display currency at render time. */
export function amountChf(tx: Pick<Transaction, 'amount' | 'fx_rate'>): number {
  return tx.amount * tx.fx_rate;
}

function todayISO(): string {
  return new Date().toISOString().slice(0, 10);
}

async function fetchRate(path: string, from: string, to: string): Promise<number | null> {
  try {
    const res = await fetch(`https://api.frankfurter.app/${path}?from=${from}&to=${to}`);
    if (!res.ok) return null;
    const json = await res.json();
    const rate = json?.rates?.[to];
    return typeof rate === 'number' ? rate : null;
  } catch (e) {
    if (__DEV__) console.warn('[fx] fetchRate failed:', e);
    return null;
  }
}

/** Rate to convert an amount in `from` into `to`, frozen at `dateISO`
 *  ('YYYY-MM-DD'). Falls back to 1 (no conversion) if the API can't be
 *  reached — better to save the transaction than to block the user. */
export async function getHistoricalRate(from: string, to: string, dateISO: string): Promise<number> {
  if (from === to) return 1;

  const key = `${HIST_PREFIX}${from}_${to}_${dateISO}`;
  try {
    const cached = await AsyncStorage.getItem(key);
    if (cached) return Number(cached);
  } catch { /* ignore — just re-fetch */ }

  // Frankfurter only has rates for banking days up to today; a future date
  // isn't meaningful here anyway, so it's never passed in.
  const rate = await fetchRate(dateISO, from, to);
  const resolved = rate ?? 1;

  try { await AsyncStorage.setItem(key, String(resolved)); } catch { /* best-effort cache */ }
  return resolved;
}

/** Current rate to convert `from` into `to`, cached for the day. Used to
 *  display CHF-denominated totals in the user's chosen display currency. */
export async function getLatestRate(from: string, to: string): Promise<number> {
  if (from === to) return 1;

  const key = `${LATEST_PREFIX}${from}_${to}_${todayISO()}`;
  try {
    const cached = await AsyncStorage.getItem(key);
    if (cached) return Number(cached);
  } catch { /* ignore — just re-fetch */ }

  const rate = await fetchRate('latest', from, to);
  const resolved = rate ?? 1;

  try { await AsyncStorage.setItem(key, String(resolved)); } catch { /* best-effort cache */ }
  return resolved;
}
