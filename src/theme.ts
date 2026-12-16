// ─── SHARED DESIGN TOKENS — dark navy / gold identity ─────────────────────────

import i18n, { LOCALE_TAG_BY_LANGUAGE, getCurrentLanguage } from './i18n';

export const theme = {
  bg:           '#0B1220', // page background — deep navy
  surface:      '#151F35', // card background
  surfaceAlt:   '#1B2A47', // slightly lighter surface (highlighted rows)
  border:       'rgba(255,255,255,0.08)',

  gold:         '#C9A15B', // primary accent
  goldDark:     '#A9843F',
  goldSoft:     'rgba(201,161,91,0.15)',

  // Kept for backwards-compat with any code referencing `brand`
  brand:        '#C9A15B',
  brandDark:    '#A9843F',

  text:         '#FFFFFF',
  textSec:      '#94A3B8',
  textTer:      '#5B6B85',

  white:        '#FFFFFF',
  inputBg:      '#F5F7FA',
  inputText:    '#0B1220',

  income:       '#4ADE80',
  expense:      '#F87171',
  good:         '#4ADE80',
  warn:         '#FBBF24',
  danger:       '#F87171',
};

export const fCHF = (n: number, d = 2) => {
  const localeTag = LOCALE_TAG_BY_LANGUAGE[getCurrentLanguage()] ?? 'en-GB';
  return 'CHF ' + Number(n || 0).toLocaleString(localeTag, { minimumFractionDigits: d, maximumFractionDigits: d });
};

/** Full month names in the current language. Call at render time (not
 *  module load time) so it always reflects the active language — pair
 *  with a `useTranslation()` call in the component so it re-renders when
 *  the language changes. */
export const getMonthsFull = (): string[] => i18n.t('months', { returnObjects: true }) as string[];

/** Short (3-letter) month abbreviations in the current language. */
export const getMonthsShort = (): string[] => i18n.t('monthsShort', { returnObjects: true }) as string[];
