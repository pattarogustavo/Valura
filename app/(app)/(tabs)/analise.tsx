import React, { useMemo, useState, useCallback, useEffect } from 'react';
import { View, Text, ScrollView, ActivityIndicator, StyleSheet, TouchableOpacity } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../../src/context/AuthContext';
import { usePrivacy } from '../../../src/context/PrivacyContext';
import { useTransactions } from '../../../src/hooks/useTransactions';
import { useGoals, useCategories } from '../../../src/hooks/useBudget';
import * as TxRepo from '../../../src/repositories/transaction.repository';
import { theme, getMonthsFull, getMonthsShort } from '../../../src/theme';
import { categoryLabel } from '../../../src/i18n';
import { amountChf } from '../../../src/lib/fx';
import { MonthSelector } from '../../../src/components/MonthSelector';
import { EyeIcon, EyeOffIcon } from '../../../src/components/Icons';
import type { Transaction } from '../../../src/types';

const now = new Date();
const CURRENT_YEAR = now.getFullYear();

type ViewMode = 'month' | 'ytd';

function todayISO(): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

/** Every transaction from Jan 1st of the current year through today. */
function useYtdTransactions(userId: string) {
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!userId) return;
    setLoading(true);
    const res = await TxRepo.getAllTransactions(userId);
    if (res.ok) {
      const start = `${CURRENT_YEAR}-01-01`;
      const end = todayISO();
      setTransactions(res.data.filter(t => t.date >= start && t.date <= end));
    } else {
      setTransactions([]);
    }
    setLoading(false);
  }, [userId]);

  useEffect(() => { load(); }, [load]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  return { transactions, loading, refresh: load };
}

type InsightSeverity = 'warning' | 'caution' | 'positive';
interface Insight { id: string; severity: InsightSeverity; text: string }

function buildInsights(
  t: any,
  byCategory: { catId: string; label: string; pct: number; budgetPct: number | null }[],
  totalIncome: number,
  totalExpense: number
): Insight[] {
  const tips: Insight[] = [];

  for (const c of byCategory) {
    if (c.budgetPct === null) continue;
    if (c.budgetPct > 100) {
      tips.push({ id: `over-${c.catId}`, severity: 'warning', text: t('analysis.tipOverBudget', { category: c.label, pct: c.budgetPct - 100 }) });
    } else if (c.budgetPct >= 80) {
      tips.push({ id: `near-${c.catId}`, severity: 'caution', text: t('analysis.tipNearBudget', { category: c.label, pct: c.budgetPct }) });
    }
  }

  if (totalIncome > 0 && totalExpense > totalIncome) {
    tips.push({ id: 'overspending', severity: 'warning', text: t('analysis.tipOverspending') });
  }

  const top = byCategory[0];
  if (top && top.pct >= 40) {
    tips.push({ id: 'dominant', severity: 'caution', text: t('analysis.tipDominantCategory', { category: top.label, pct: top.pct }) });
  }

  if (totalIncome > 0) {
    const savingsRate = Math.round(((totalIncome - totalExpense) / totalIncome) * 100);
    if (savingsRate >= 20) {
      tips.push({ id: 'good-savings', severity: 'positive', text: t('analysis.tipGoodSavings', { pct: savingsRate }) });
    }
  }

  const order: Record<InsightSeverity, number> = { warning: 0, caution: 1, positive: 2 };
  return tips.sort((a, b) => order[a.severity] - order[b.severity]);
}

export default function AnaliseScreen() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { hidden, toggle, formatAmount } = usePrivacy();
  const insets = useSafeAreaInsets();
  const userId = user?.id ?? '';

  const [mode, setMode] = useState<ViewMode>('month');
  const [viewYear, setViewYear] = useState(now.getFullYear());
  const [viewMonth, setViewMonth] = useState(now.getMonth());

  const { transactions: monthTransactions, loading: txLoading, refresh: refreshTx } = useTransactions({ userId, year: viewYear, month: viewMonth });
  const { transactions: ytdTransactions, loading: ytdLoading, refresh: refreshYtd } = useYtdTransactions(userId);
  const { categories, loading: catLoading, refresh: refreshCategories } = useCategories(userId);
  const { goals: budget, loading: budLoading, refresh: refreshBudget } = useGoals(userId);

  useFocusEffect(
    useCallback(() => {
      if (!userId) return;
      refreshTx();
      refreshYtd();
      refreshCategories();
      refreshBudget();
    }, [userId, refreshTx, refreshYtd, refreshCategories, refreshBudget])
  );

  const transactions = mode === 'month' ? monthTransactions : ytdTransactions;
  const loading = (mode === 'month' ? txLoading : ytdLoading) || catLoading || budLoading;

  // Goals are a monthly figure — in YTD mode, compare against that goal
  // multiplied by how many months of the year have elapsed so far.
  const goalMultiplier = mode === 'ytd' ? now.getMonth() + 1 : 1;

  const { byCategory, totalExpense, totalIncome } = useMemo(() => {
    const expenseTxs = transactions.filter(t => t.type === 'expense');
    const totalExpense = expenseTxs.reduce((s, t) => s + amountChf(t), 0);
    const totalIncome = transactions
      .filter(t => t.type === 'income')
      .reduce((s, t) => s + amountChf(t), 0);

    const grouped = new Map<string, number>();
    for (const t of expenseTxs) {
      grouped.set(t.cat_id, (grouped.get(t.cat_id) ?? 0) + amountChf(t));
    }

    const byCategory = Array.from(grouped.entries())
      .map(([catId, amount]) => {
        const cat = categories.find(c => c.slug === catId);
        const goal = (budget[catId] ?? 0) * goalMultiplier;
        const budgetPct = goal > 0 ? Math.round((amount / goal) * 100) : null;
        return {
          catId,
          amount,
          label: cat ? categoryLabel(t, cat) : catId,
          color: cat?.color ?? theme.gold,
          pct: totalExpense > 0 ? Math.round((amount / totalExpense) * 100) : 0,
          goal,
          budgetPct,
        };
      })
      .sort((a, b) => b.amount - a.amount);

    return { byCategory, totalExpense, totalIncome };
  }, [transactions, categories, budget, goalMultiplier, t]);

  const insights = useMemo(
    () => buildInsights(t, byCategory, totalIncome, totalExpense),
    [t, byCategory, totalIncome, totalExpense]
  );

  if (!user || loading) {
    return (
      <View style={s.center}>
        <ActivityIndicator size="large" color={theme.gold} />
      </View>
    );
  }

  const maxAmount = byCategory[0]?.amount ?? 1;
  const monthsShort = getMonthsShort();

  return (
    <ScrollView style={s.scroll} contentContainerStyle={{ paddingBottom: 120 }}>
      <View style={[s.header, { paddingTop: insets.top + 16 }]}>
        <View style={s.titleRow}>
          <Text style={s.title}>{t('analysis.title')}</Text>
          <TouchableOpacity style={s.eyeBtn} onPress={toggle}>
            {hidden
              ? <EyeOffIcon size={16} color={theme.gold} />
              : <EyeIcon size={16} color={theme.gold} />}
          </TouchableOpacity>
        </View>

        <View style={s.modeToggle}>
          <TouchableOpacity
            style={[s.modeBtn, mode === 'month' && s.modeBtnActive]}
            onPress={() => setMode('month')}
          >
            <Text style={[s.modeBtnText, mode === 'month' && s.modeBtnTextActive]}>{t('analysis.viewMonth')}</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[s.modeBtn, mode === 'ytd' && s.modeBtnActive]}
            onPress={() => setMode('ytd')}
          >
            <Text style={[s.modeBtnText, mode === 'ytd' && s.modeBtnTextActive]}>{t('analysis.viewYtd')}</Text>
          </TouchableOpacity>
        </View>

        {mode === 'month' ? (
          <View style={s.monthRow}>
            <MonthSelector year={viewYear} month={viewMonth} onChange={(y, m) => { setViewYear(y); setViewMonth(m); }} />
          </View>
        ) : (
          <Text style={s.ytdRangeText}>
            {t('analysis.ytdRange', { fromLabel: monthsShort[0], toLabel: monthsShort[now.getMonth()], year: CURRENT_YEAR })}
          </Text>
        )}
      </View>

      <View style={s.kpiRow}>
        <View style={s.kpiCard}>
          <Text style={s.kpiLabel}>{t('analysis.income')}</Text>
          <Text style={[s.kpiValue, { color: theme.income }]}>{formatAmount(totalIncome, 0)}</Text>
        </View>
        <View style={s.kpiCard}>
          <Text style={s.kpiLabel}>{t('analysis.expenses')}</Text>
          <Text style={[s.kpiValue, { color: theme.expense }]}>{formatAmount(totalExpense, 0)}</Text>
        </View>
      </View>

      <Text style={s.sectionTitle}>{t('analysis.insightsTitle')}</Text>
      {insights.length === 0 ? (
        <View style={s.emptyBox}>
          <Text style={s.emptyText}>{t('analysis.noInsights')}</Text>
        </View>
      ) : (
        <View style={{ paddingHorizontal: 16, gap: 8 }}>
          {insights.map(ins => (
            <View key={ins.id} style={[s.insightCard, { borderLeftColor: SEVERITY_COLOR[ins.severity] }]}>
              <Text style={s.insightText}>{ins.text}</Text>
            </View>
          ))}
        </View>
      )}

      <Text style={s.sectionTitle}>{t('analysis.spendingByCategory')}</Text>

      {byCategory.length === 0 ? (
        <View style={s.emptyBox}>
          <Text style={s.emptyText}>
            {mode === 'month'
              ? t('analysis.noExpensesIn', { month: getMonthsFull()[viewMonth] })
              : t('analysis.noExpensesInYtd')}
          </Text>
        </View>
      ) : (
        <View style={{ paddingHorizontal: 16, gap: 10 }}>
          {byCategory.map(c => {
            const overBudget = c.budgetPct !== null && c.budgetPct > 100;
            return (
              <View key={c.catId} style={s.catCard}>
                <View style={s.barLabelRow}>
                  <Text style={s.barLabel}>{c.label}</Text>
                  <Text style={s.barPct}>{c.pct}%</Text>
                </View>
                <View style={s.barTrack}>
                  <View
                    style={[
                      s.barFill,
                      {
                        width: `${Math.max(4, (c.amount / maxAmount) * 100)}%`,
                        backgroundColor: overBudget ? theme.danger : theme.gold,
                      },
                    ]}
                  />
                </View>
                <View style={s.bottomRow}>
                  <Text style={s.barAmount}>{formatAmount(c.amount, 0)}</Text>
                  {c.budgetPct !== null && (
                    <View style={[s.budgetBadge, overBudget && s.budgetBadgeOver]}>
                      <Text style={[s.budgetBadgeText, overBudget && s.budgetBadgeTextOver]}>
                        {t('analysis.percentOfBudget', { pct: c.budgetPct })}
                      </Text>
                    </View>
                  )}
                </View>
              </View>
            );
          })}
        </View>
      )}
    </ScrollView>
  );
}

const SEVERITY_COLOR: Record<InsightSeverity, string> = {
  warning: theme.danger,
  caution: theme.gold,
  positive: theme.income,
};

const s = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.bg },
  scroll: { flex: 1, backgroundColor: theme.bg },
  header: { paddingTop: 20, paddingBottom: 12, gap: 12 },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20 },
  title: { fontSize: 28, fontWeight: '800', color: theme.white, letterSpacing: -0.5 },
  eyeBtn: { width: 36, height: 36, borderRadius: 18, backgroundColor: theme.surface, alignItems: 'center', justifyContent: 'center' },
  modeToggle: {
    flexDirection: 'row', backgroundColor: theme.surface, borderRadius: 8, padding: 2,
    borderWidth: 1, borderColor: theme.border, marginHorizontal: 16, alignSelf: 'flex-start',
  },
  modeBtn: { paddingHorizontal: 16, paddingVertical: 6, borderRadius: 6 },
  modeBtnActive: { backgroundColor: theme.gold },
  modeBtnText: { fontSize: 12, fontWeight: '600', color: theme.textSec },
  modeBtnTextActive: { color: theme.bg },
  monthRow: {},
  ytdRangeText: { fontSize: 13, color: theme.textSec, fontWeight: '600', marginHorizontal: 20 },
  kpiRow: { flexDirection: 'row', gap: 8, paddingHorizontal: 16, marginBottom: 8 },
  kpiCard: {
    flex: 1, backgroundColor: theme.surface, borderRadius: 14, padding: 14,
    borderWidth: 1, borderColor: theme.border,
  },
  kpiLabel: { fontSize: 10, color: theme.textSec, textTransform: 'uppercase', letterSpacing: 0.6, marginBottom: 6 },
  kpiValue: { fontSize: 18, fontWeight: '800' },
  sectionTitle: {
    fontSize: 15, fontWeight: '700', color: theme.white,
    marginHorizontal: 16, marginTop: 16, marginBottom: 10, letterSpacing: -0.2,
  },
  emptyBox: {
    marginHorizontal: 16, padding: 24, backgroundColor: theme.surface,
    borderRadius: 14, borderWidth: 1, borderColor: theme.border, alignItems: 'center',
  },
  emptyText: { color: theme.textSec, fontSize: 13, textAlign: 'center' },
  insightCard: {
    backgroundColor: theme.surface, borderRadius: 10, borderWidth: 1, borderColor: theme.border,
    borderLeftWidth: 3, padding: 12,
  },
  insightText: { fontSize: 13, color: theme.white, lineHeight: 18 },
  catCard: {
    backgroundColor: theme.surface, borderRadius: 14,
    borderWidth: 1, borderColor: theme.border, padding: 16, gap: 8,
  },
  barLabelRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  barLabel: { fontSize: 14, fontWeight: '700', color: theme.white },
  barPct: { fontSize: 13, color: theme.textSec, fontWeight: '600' },
  barTrack: { height: 6, backgroundColor: 'rgba(255,255,255,.08)', borderRadius: 3, overflow: 'hidden' },
  barFill: { height: 6, borderRadius: 3 },
  bottomRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  barAmount: { fontSize: 12, color: theme.textSec, fontWeight: '600' },
  budgetBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8, backgroundColor: theme.goldSoft },
  budgetBadgeOver: { backgroundColor: 'rgba(248,113,113,0.15)' },
  budgetBadgeText: { fontSize: 10, fontWeight: '700', color: theme.gold },
  budgetBadgeTextOver: { color: theme.danger },
});
