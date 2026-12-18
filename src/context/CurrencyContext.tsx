import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { useAuth } from './AuthContext';
import { getLatestRate } from '../lib/fx';
import { DEFAULT_CURRENCY } from '../constants/currencies';

interface CurrencyContextValue {
  /** The currency amounts are shown in across the app (profile.currency_code). */
  displayCurrency: string;
  /** Current CHF → displayCurrency rate (1 while displayCurrency is CHF,
   *  or until the first fetch resolves). */
  rate: number;
  /** Converts a CHF-denominated amount (how everything is stored/summed
   *  internally) into the display currency. */
  convert: (amountChf: number) => number;
  /** Updates the user's display currency (persists to their profile). */
  setDisplayCurrency: (code: string) => Promise<void>;
}

const CurrencyContext = createContext<CurrencyContextValue | undefined>(undefined);

export function CurrencyProvider({ children }: { children: React.ReactNode }) {
  const { user, updateProfile } = useAuth();
  const displayCurrency = user?.profile?.currency_code ?? DEFAULT_CURRENCY;
  const [rate, setRate] = useState(1);

  useEffect(() => {
    let cancelled = false;
    if (displayCurrency === 'CHF') { setRate(1); return; }
    getLatestRate('CHF', displayCurrency).then(r => { if (!cancelled) setRate(r); });
    return () => { cancelled = true; };
  }, [displayCurrency]);

  const convert = useCallback((amountChf: number) => amountChf * rate, [rate]);

  const setDisplayCurrency = useCallback(async (code: string) => {
    await updateProfile({ currency_code: code });
  }, [updateProfile]);

  return (
    <CurrencyContext.Provider value={{ displayCurrency, rate, convert, setDisplayCurrency }}>
      {children}
    </CurrencyContext.Provider>
  );
}

export function useCurrency(): CurrencyContextValue {
  const ctx = useContext(CurrencyContext);
  if (!ctx) throw new Error('useCurrency must be used inside <CurrencyProvider>');
  return ctx;
}
