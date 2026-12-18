import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { formatMoney } from '../theme';
import { useCurrency } from './CurrencyContext';

const STORAGE_KEY = 'valura:hideValues';
const MASK = '••••••';

interface PrivacyContextValue {
  hidden: boolean;
  toggle: () => void;
  /** Takes a CHF-denominated amount (how everything is stored internally),
   *  converts it to the user's display currency and formats it — or
   *  returns a mask when privacy mode is on. */
  formatAmount: (amountChf: number, decimals?: number) => string;
}

const PrivacyContext = createContext<PrivacyContextValue | undefined>(undefined);

export function PrivacyProvider({ children }: { children: React.ReactNode }) {
  const [hidden, setHidden] = useState(false);
  const { displayCurrency, convert } = useCurrency();

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY).then(v => {
      if (v === '1') setHidden(true);
    });
  }, []);

  const toggle = useCallback(() => {
    setHidden(prev => {
      const next = !prev;
      AsyncStorage.setItem(STORAGE_KEY, next ? '1' : '0').catch(() => {});
      return next;
    });
  }, []);

  const formatAmount = useCallback(
    (amountChf: number, decimals = 2) =>
      hidden ? `${displayCurrency} ${MASK}` : formatMoney(convert(amountChf), displayCurrency, decimals),
    [hidden, displayCurrency, convert]
  );

  return (
    <PrivacyContext.Provider value={{ hidden, toggle, formatAmount }}>
      {children}
    </PrivacyContext.Provider>
  );
}

export function usePrivacy(): PrivacyContextValue {
  const ctx = useContext(PrivacyContext);
  if (!ctx) throw new Error('usePrivacy must be used inside <PrivacyProvider>');
  return ctx;
}
