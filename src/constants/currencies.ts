/** Currencies the app supports — matches what the Frankfurter FX API (ECB
 *  reference rates) covers, so every one of these can be converted. */
export interface CurrencyOption {
  code: string;
  symbol: string;
  name: string;
}

export const CURRENCIES: CurrencyOption[] = [
  { code: 'CHF', symbol: 'CHF', name: 'Swiss Franc' },
  { code: 'EUR', symbol: '€',   name: 'Euro' },
  { code: 'USD', symbol: '$',   name: 'US Dollar' },
  { code: 'GBP', symbol: '£',   name: 'British Pound' },
  { code: 'BRL', symbol: 'R$',  name: 'Brazilian Real' },
  { code: 'JPY', symbol: '¥',   name: 'Japanese Yen' },
  { code: 'AUD', symbol: 'A$',  name: 'Australian Dollar' },
  { code: 'BGN', symbol: 'BGN', name: 'Bulgarian Lev' },
  { code: 'CAD', symbol: 'C$',  name: 'Canadian Dollar' },
  { code: 'CNY', symbol: '¥',   name: 'Chinese Yuan' },
  { code: 'CZK', symbol: 'Kč',  name: 'Czech Koruna' },
  { code: 'DKK', symbol: 'kr',  name: 'Danish Krone' },
  { code: 'HKD', symbol: 'HK$', name: 'Hong Kong Dollar' },
  { code: 'HUF', symbol: 'Ft',  name: 'Hungarian Forint' },
  { code: 'IDR', symbol: 'Rp',  name: 'Indonesian Rupiah' },
  { code: 'ILS', symbol: '₪',  name: 'Israeli Shekel' },
  { code: 'INR', symbol: '₹',  name: 'Indian Rupee' },
  { code: 'ISK', symbol: 'kr',  name: 'Icelandic Krona' },
  { code: 'KRW', symbol: '₩',  name: 'South Korean Won' },
  { code: 'MXN', symbol: '$',   name: 'Mexican Peso' },
  { code: 'MYR', symbol: 'RM',  name: 'Malaysian Ringgit' },
  { code: 'NOK', symbol: 'kr',  name: 'Norwegian Krone' },
  { code: 'NZD', symbol: 'NZ$', name: 'New Zealand Dollar' },
  { code: 'PHP', symbol: '₱',  name: 'Philippine Peso' },
  { code: 'PLN', symbol: 'zł',  name: 'Polish Zloty' },
  { code: 'RON', symbol: 'lei', name: 'Romanian Leu' },
  { code: 'SEK', symbol: 'kr',  name: 'Swedish Krona' },
  { code: 'SGD', symbol: 'S$',  name: 'Singapore Dollar' },
  { code: 'THB', symbol: '฿',  name: 'Thai Baht' },
  { code: 'TRY', symbol: '₺',  name: 'Turkish Lira' },
  { code: 'ZAR', symbol: 'R',   name: 'South African Rand' },
];

export const CURRENCY_BY_CODE: Record<string, CurrencyOption> =
  Object.fromEntries(CURRENCIES.map(c => [c.code, c]));

export const DEFAULT_CURRENCY = 'CHF';
