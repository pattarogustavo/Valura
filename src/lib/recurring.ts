import type { RecurringFrequency, RecurringTransaction } from '../types';

function parseISODate(iso: string): { year: number; month: number; day: number } {
  const [y, m, d] = iso.split('-').map(Number);
  return { year: y, month: m - 1, day: d }; // month 0-indexed to match JS Date
}

function monthsBetween(aYear: number, aMonth: number, bYear: number, bMonth: number): number {
  return (bYear - aYear) * 12 + (bMonth - aMonth);
}

const STEP_BY_FREQUENCY: Record<RecurringFrequency, number> = {
  monthly: 1,
  quarterly: 3,
  yearly: 12,
};

export function periodKey(year: number, month: number): string {
  return `${year}-${String(month + 1).padStart(2, '0')}`;
}

/** Whether this recurring rule has an occurrence due in the given calendar
 *  month — i.e. the right number of whole steps have passed since its
 *  start date, and it hasn't ended yet. */
export function isDueInMonth(rule: RecurringTransaction, year: number, month: number): boolean {
  const start = parseISODate(rule.start_date);
  const diff = monthsBetween(start.year, start.month, year, month);
  if (diff < 0) return false;

  const step = STEP_BY_FREQUENCY[rule.frequency];
  if (diff % step !== 0) return false;

  if (rule.end_date) {
    const end = parseISODate(rule.end_date);
    if (monthsBetween(end.year, end.month, year, month) > 0) return false;
  }

  return true;
}

/** The date a rule's occurrence in (year, month) would get if approved —
 *  same day-of-month as the rule's start date, clamped to the last day of
 *  a shorter month (e.g. a 31st start date falls back to the 28th/30th). */
export function occurrenceDateFor(rule: RecurringTransaction, year: number, month: number): string {
  const { day } = parseISODate(rule.start_date);
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const clampedDay = Math.min(day, daysInMonth);
  return `${year}-${String(month + 1).padStart(2, '0')}-${String(clampedDay).padStart(2, '0')}`;
}
