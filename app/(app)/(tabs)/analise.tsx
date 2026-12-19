import React, { useMemo, useState, useCallback, useEffect } from 'react';
import { View, Text, ScrollView, ActivityIndicator, StyleSheet, TouchableOpacity, TextInput } from 'react-native';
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
import { LineChart } from '../../../src/components/LineChart';
import { EyeIcon, EyeOffIcon } from '../../../src/components/Icons';
import type { Transaction } from '../../../src/types';

const MAX_MONTHLY_CATEGORIES = 8;
const DEFAULT_MONTHS_BACK = 6;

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

interface MonthlyCategorySpend {
  periods: string[]; // 'YYYY-MM', oldest first
  byCat: Map<string, number[]>; // cat_id -> one CHF total per period
}

/** Buckets every expense transaction into (calendar month x category),
 *  covering the last `monthsBack` months (current month included). */
function useMonthlyCategorySpend(userId: string, monthsBack: number) {
  const [data, setData] = useState<MonthlyCategorySpend | null>(null);

  const load = useCallback(async () => {
    if (!userId) return;
    const res = await TxRepo.getAllTransactions(userId);

    const base = new Date();
    const periods: string[] = [];
    for (let i = monthsBack - 1; i >= 0; i--) {
      const d = new Date(base.getFullYear(), base.getMonth() - i, 1);
      periods.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
    }
    const periodIndex = new Map(periods.map((p, i) => [p, i]));

    const byCat = new Map<string, number[]>();
    if (res.ok) {
      for (const tx of res.data) {
        if (tx.type !== 'expense') continue;
        const idx = periodIndex.get(tx.date.slice(0, 7));
        if (idx === undefined) continue;
        if (!byCat.has(tx.cat_id)) byCat.set(tx.cat_id, new Array(periods.length).fill(0));
        byCat.get(tx.cat_id)![idx] += amountChf(tx);
      }
    }
    setData({ periods, byCat });
  }, [userId, monthsBack]);

  useEffect(() => { load(); }, [load]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  return { data, refresh: load };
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
  const profile = user?.profile;

  const [mode, setMode] = useState<ViewMode>('month');
  const [viewYear, setViewYear] = useState(now.getFullYear());
  const [viewMonth, setViewMonth] = useState(now.getMonth());
  const [monthsBackInput, setMonthsBackInput] = useState(String(DEFAULT_MONTHS_BACK));
  const monthsBack = Math.max(2, Math.min(24, parseInt(monthsBackInput, 10) || DEFAULT_MONTHS_BACK));

  const { transactions: monthTransactions, loading: txLoading, refresh: refreshTx } = useTransactions({ userId, year: viewYear, month: viewMonth });
  const { transactions: ytdTransactions, loading: ytdLoading, refresh: refreshYtd } = useYtdTransactions(userId);
  const { categories, loading: catLoading, refresh: refreshCategories } = useCategories(userId);
  const { goals: budget, loading: budLoading, refresh: refreshBudget } = useGoals(userId);
  const { data: monthlySpend, refresh: refreshMonthlySpend } = useMonthlyCategorySpend(userId, monthsBack);

  useFocusEffect(
    useCallback(() => {
      if (!userId) return;
      refreshTx();
      refreshYtd();
      refreshCategories();
      refreshBudget();
      refreshMonthlySpend();
    }, [userId, refreshTx, refreshYtd, refreshCategories, refreshBudget, refreshMonthlySpend])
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

  // Goal totals — computed from every category with a goal, independent of
  // whether it had any transactions this period (unlike byCategory above).
  const totalGoalIncome = (profile?.income_goal ?? 0) * goalMultiplier;
  const totalGoalExpense = useMemo(
    () => categories.filter(c => c.type === 'expense').reduce((s, c) => s + (budget[c.slug] ?? 0), 0) * goalMultiplier,
    [categories, budget, goalMultiplier]
  );
  const totalGoalBalance = totalGoalIncome - totalGoalExpense;
  const totalBalance = totalIncome - totalExpense;

  const monthlyChart = useMemo(() => {
    if (!monthlySpend) return null;
    const labels = monthlySpend.periods.map(p => {
      const [y, m] = p.split('-').map(Number);
      return `${getMonthsShort()[m - 1]}/${String(y).slice(2)}`;
    });
    const entries = Array.from(monthlySpend.byCat.entries())
      .map(([catId, values]) => ({ catId, values, total: values.reduce((a, b) => a + b, 0) }))
      .filter(e => e.total > 0)
      .sort((a, b) => b.total - a.total);
    const top = entries.slice(0, MAX_MONTHLY_CATEGORIES);
    const series = top.map(e => {
      const cat = categories.find(c => c.slug === e.catId);
      return {
        label: cat ? categoryLabel(t, cat) : e.catId,
        color: cat?.color ?? theme.gold,
        values: e.values,
      };
    });
    return { labels, series, truncated: entries.length > MAX_MONTHLY_CATEGORIES };
  }, [monthlySpend, categories, t]);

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

      <View style={s.goalCard}>
        <Text style={s.goalCardTitle}>{t('analysis.vsGoalTitle')}</Text>
        <GoalRow
          label={t('analysis.income')}
          actual={totalIncome}
          goal={totalGoalIncome}
          higherIsBetter
          formatAmount={formatAmount}
          t={t}
        />
        <GoalRow
          label={t('analysis.expenses')}
          actual={totalExpense}
          goal={totalGoalExpense}
          higherIsBetter={false}
          formatAmount={formatAmount}
          t={t}
        />
        <GoalRow
          label={t('analysis.balance')}
          actual={totalBalance}
          goal={totalGoalBalance}
          higherIsBetter
          formatAmount={formatAmount}
          t={t}
          isLast
        />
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

      <View style={s.monthlyHeaderRow}>
        <Text style={[s.sectionTitle, { marginTop: 0, marginBottom: 0 }]}>{t('analysis.monthlyEvolutionTitle')}</Text>
        <View style={s.monthsField}>
          <Text style={s.monthsFieldLabel}>{t('analysis.monthsToShow')}</Text>
          <TextInput
            style={s.monthsFieldInput}
            value={monthsBackInput}
            onChangeText={setMonthsBackInput}
            keyboardType="number-pad"
            maxLength={2}
          />
        </View>
      </View>

      {monthlyChart && monthlyChart.truncated && (
        <Text style={s.monthlyNote}>
          {t('analysis.topCategoriesNote', { count: MAX_MONTHLY_CATEGORIES })}
        </Text>
      )}

      <View style={s.chartBox}>
        {!monthlyChart || monthlyChart.series.length === 0 ? (
          <Text style={s.emptyText}>{t('analysis.noMonthlyData')}</Text>
        ) : (
          <LineChart
            labels={monthlyChart.labels}
            series={monthlyChart.series}
            height={200}
            dotBorderColor={theme.white}
            scrollable
            minPointSpacing={48}
            axisLabelColor="#94A3B8"
            gridColor="rgba(11,18,32,0.08)"
          />
        )}
      </View>
    </ScrollView>
  );
}

function GoalRow({
  label, actual, goal, higherIsBetter, formatAmount, t, isLast,
}: {
  label: string;
  actual: number;
  goal: number;
  higherIsBetter: boolean;
  formatAmount: (n: number, decimals?: number) => string;
  t: any;
  isLast?: boolean;
}) {
  const hasGoal = goal !== 0;
  const met = !hasGoal ? null : (higherIsBetter ? actual >= goal : actual <= goal);
  const color = met === null ? theme.textSec : met ? theme.income : theme.danger;
  const pct = hasGoal ? Math.round((actual / goal) * 100) : null;

  return (
    <View style={[s.goalRow, !isLast && s.goalRowDivider]}>
      <Text style={s.goalRowLabel}>{label}</Text>
      <View style={{ alignItems: 'flex-end' }}>
        <Text style={[s.goalRowValue, { color }]}>{formatAmount(actual, 0)}</Text>
        {hasGoal && (
          <Text style={s.goalRowSub}>
            {formatAmount(goal, 0)} {t('analysis.ofGoal')} · <Text style={{ color, fontWeight: '700' }}>{pct}%</Text>
          </Text>
        )}
      </View>
    </View>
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
  goalCard: {
    marginHorizontal: 16, marginBottom: 8, backgroundColor: theme.surface, borderRadius: 14,
    borderWidth: 1, borderColor: theme.border, padding: 16,
  },
  goalCardTitle: { fontSize: 13, fontWeight: '700', color: theme.white, marginBottom: 10 },
  goalRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 8 },
  goalRowDivider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: theme.border },
  goalRowLabel: { fontSize: 12, color: theme.textSec, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.4 },
  goalRowValue: { fontSize: 16, fontWeight: '800' },
  goalRowSub: { fontSize: 11, color: theme.textSec, marginTop: 2 },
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
  monthlyHeaderRow: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    marginHorizontal: 16, marginTop: 20, marginBottom: 8,
  },
  monthsField: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  monthsFieldLabel: { fontSize: 12, color: theme.textSec, fontWeight: '600' },
  monthsFieldInput: {
    width: 44, borderWidth: 1, borderColor: theme.border, borderRadius: 8,
    paddingHorizontal: 6, paddingVertical: 6, fontSize: 13, textAlign: 'center',
    color: theme.inputText, backgroundColor: theme.inputBg,
  },
  monthlyNote: { fontSize: 11, color: theme.textSec, marginHorizontal: 16, marginBottom: 8 },
  chartBox: {
    marginHorizontal: 16, backgroundColor: theme.white, borderRadius: 14,
    padding: 16, minHeight: 80, alignItems: 'center', justifyContent: 'center',
  },
});
