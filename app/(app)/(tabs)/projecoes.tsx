import React, { useMemo, useState, useEffect, useCallback } from 'react';
import { View, Text, ScrollView, StyleSheet, TextInput, ActivityIndicator, TouchableOpacity } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../../src/context/AuthContext';
import { usePrivacy } from '../../../src/context/PrivacyContext';
import { useGoals, useCategories } from '../../../src/hooks/useBudget';
import * as TxRepo from '../../../src/repositories/transaction.repository';
import { theme, getMonthsShort } from '../../../src/theme';
import { amountChf } from '../../../src/lib/fx';
import { LineChart } from '../../../src/components/LineChart';
import { EyeIcon, EyeOffIcon } from '../../../src/components/Icons';

const INVESTMENT_CATEGORY_SLUG = 'investment';
const MAX_MONTHS = 600; // 50 years

interface MonthlyProjectionPoint {
  label: string;
  value: number;
  contributed: number;
}

function projectMonthlySeries(
  startingValue: number,
  monthlyContribution: number,
  annualRatePct: number,
  months: number
): MonthlyProjectionPoint[] {
  const monthlyRate = annualRatePct / 100 / 12;
  let value = startingValue;
  let contributed = startingValue;
  const results: MonthlyProjectionPoint[] = [];
  const base = new Date();

  for (let i = 1; i <= months; i++) {
    value = value * (1 + monthlyRate) + monthlyContribution;
    contributed += monthlyContribution;
    const d = new Date(base.getFullYear(), base.getMonth() + i, 1);
    results.push({
      label: `${getMonthsShort()[d.getMonth()]}/${String(d.getFullYear()).slice(2)}`,
      value,
      contributed,
    });
  }
  return results;
}

function useInvestedSoFar(userId: string) {
  const [invested, setInvested] = useState<number | null>(null);

  const load = useCallback(async () => {
    if (!userId) return;
    const res = await TxRepo.getAllTransactions(userId);
    if (res.ok) {
      const total = res.data
        .filter(t => t.type === 'expense' && t.cat_id === INVESTMENT_CATEGORY_SLUG)
        .reduce((s, t) => s + amountChf(t), 0);
      setInvested(total);
    } else {
      setInvested(0);
    }
  }, [userId]);

  useEffect(() => { load(); }, [load]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  return invested;
}

/** Average of (income − expenses), in CHF, across every calendar month that
 *  has at least one recorded transaction — the "Realizado" monthly rate. */
function useRealizedMonthlyAverage(userId: string) {
  const [state, setState] = useState<{ average: number; monthsCounted: number } | null>(null);

  const load = useCallback(async () => {
    if (!userId) return;
    const res = await TxRepo.getAllTransactions(userId);
    if (!res.ok) { setState({ average: 0, monthsCounted: 0 }); return; }

    const netByPeriod = new Map<string, number>();
    for (const tx of res.data) {
      const period = tx.date.slice(0, 7); // 'YYYY-MM'
      const signed = tx.type === 'income' ? amountChf(tx) : -amountChf(tx);
      netByPeriod.set(period, (netByPeriod.get(period) ?? 0) + signed);
    }

    const nets = Array.from(netByPeriod.values());
    const average = nets.length > 0 ? nets.reduce((s, n) => s + n, 0) / nets.length : 0;
    setState({ average, monthsCounted: nets.length });
  }, [userId]);

  useEffect(() => { load(); }, [load]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  return state;
}

export default function ProjecoesScreen() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { hidden, toggle, formatAmount } = usePrivacy();
  const insets = useSafeAreaInsets();
  const profile = user?.profile;
  const userId = user?.id ?? '';

  const investedSoFar = useInvestedSoFar(userId);
  const realized = useRealizedMonthlyAverage(userId);
  const { goals } = useGoals(userId);
  const { categories } = useCategories(userId);

  const [initialPatrimony, setInitialPatrimony] = useState(String(profile?.net_worth ?? 0));
  const [annualRate, setAnnualRate] = useState('5');
  const [months, setMonths] = useState('60');

  const monthsNum = Math.max(1, Math.min(MAX_MONTHS, parseInt(months, 10) || 1));
  const rate = parseFloat(annualRate.replace(',', '.')) || 0;

  const effectiveStartingValue = useMemo(() => {
    const other = parseFloat(initialPatrimony.replace(',', '.')) || 0;
    return other + (investedSoFar ?? 0);
  }, [initialPatrimony, investedSoFar]);

  // Goal-based monthly contribution: income goal minus every expense
  // category's goal — what's left over if the plan is followed exactly.
  const goalMonthlyContribution = useMemo(() => {
    const expenseGoalsTotal = categories
      .filter(c => c.type === 'expense')
      .reduce((s, c) => s + (goals[c.slug] ?? 0), 0);
    return (profile?.income_goal ?? 0) - expenseGoalsTotal;
  }, [categories, goals, profile?.income_goal]);

  const realizedMonthlyContribution = realized?.average ?? 0;
  const hasRealizedData = (realized?.monthsCounted ?? 0) > 0;

  const goalSeries = useMemo(
    () => projectMonthlySeries(effectiveStartingValue, goalMonthlyContribution, rate, monthsNum),
    [effectiveStartingValue, goalMonthlyContribution, rate, monthsNum]
  );
  const realizedSeries = useMemo(
    () => projectMonthlySeries(effectiveStartingValue, realizedMonthlyContribution, rate, monthsNum),
    [effectiveStartingValue, realizedMonthlyContribution, rate, monthsNum]
  );

  const finalGoal = goalSeries[goalSeries.length - 1];
  const finalRealized = realizedSeries[realizedSeries.length - 1];

  const chartLabels = goalSeries.map(p => p.label);

  return (
    <ScrollView style={s.scroll} contentContainerStyle={{ paddingBottom: 120 }}>
      <View style={[s.header, { paddingTop: insets.top + 16 }]}>
        <View style={s.titleRow}>
          <View>
            <Text style={s.title}>{t('projections.title')}</Text>
            <Text style={s.subtitle}>{t('projections.subtitle')}</Text>
          </View>
          <TouchableOpacity style={s.eyeBtn} onPress={toggle}>
            {hidden
              ? <EyeOffIcon size={16} color={theme.gold} />
              : <EyeIcon size={16} color={theme.gold} />}
          </TouchableOpacity>
        </View>
      </View>

      <View style={{ flexDirection: 'row', gap: 10, marginHorizontal: 16 }}>
        {finalGoal && (
          <View style={[s.resultCard, { flex: 1, borderColor: theme.gold }]}>
            <View style={s.resultDotRow}>
              <View style={[s.resultDot, { backgroundColor: theme.gold }]} />
              <Text style={s.resultLabel}>{t('projections.curveGoal')}</Text>
            </View>
            <Text style={s.resultValue}>{formatAmount(finalGoal.value, 0)}</Text>
            <Text style={[s.resultSub, { color: theme.income }]}>
              {t('projections.returns', { value: formatAmount(finalGoal.value - finalGoal.contributed, 0) })}
            </Text>
          </View>
        )}
        {finalRealized && (
          <View style={[s.resultCard, { flex: 1, borderColor: theme.income }]}>
            <View style={s.resultDotRow}>
              <View style={[s.resultDot, { backgroundColor: theme.income }]} />
              <Text style={s.resultLabel}>{t('projections.curveRealized')}</Text>
            </View>
            <Text style={s.resultValue}>{formatAmount(finalRealized.value, 0)}</Text>
            <Text style={[s.resultSub, { color: theme.income }]}>
              {t('projections.returns', { value: formatAmount(finalRealized.value - finalRealized.contributed, 0) })}
            </Text>
          </View>
        )}
      </View>

      <View style={s.investedCard}>
        <Text style={s.investedLabel}>{t('projections.investedValue')}</Text>
        {investedSoFar === null ? (
          <ActivityIndicator size="small" color={theme.gold} style={{ marginTop: 6 }} />
        ) : (
          <>
            <Text style={s.investedValue}>{formatAmount(investedSoFar, 0)}</Text>
            <Text style={s.investedHint}>
              {t('projections.investedHint')}
            </Text>
          </>
        )}
      </View>

      <View style={s.formCard}>
        <Field label={t('projections.initialNetWorth')} value={initialPatrimony} onChangeText={setInitialPatrimony} />
        <Field label={t('projections.annualReturn')} value={annualRate} onChangeText={setAnnualRate} />
        <Field label={t('projections.monthsToProject')} value={months} onChangeText={setMonths} />
        <Text style={s.formHint}>
          {t('projections.formHint', { value: formatAmount(effectiveStartingValue, 0) })}
        </Text>
        <View style={s.contributionRow}>
          <View style={[s.contributionDot, { backgroundColor: theme.gold }]} />
          <Text style={s.contributionText}>
            {t('projections.goalMonthlyContribution', { value: formatAmount(goalMonthlyContribution, 0) })}
          </Text>
        </View>
        <View style={s.contributionRow}>
          <View style={[s.contributionDot, { backgroundColor: theme.income }]} />
          <Text style={s.contributionText}>
            {hasRealizedData
              ? t('projections.realizedMonthlyAverage', { value: formatAmount(realizedMonthlyContribution, 0) })
              : t('projections.noRealizedData')}
          </Text>
        </View>
      </View>

      <View style={s.sectionHeaderRow}>
        <Text style={s.sectionTitle}>{t('projections.evolution')}</Text>
      </View>

      <View style={s.chartBox}>
        <LineChart
          labels={chartLabels}
          series={[
            { label: t('projections.curveGoal'), color: theme.gold, values: goalSeries.map(p => p.value) },
            { label: t('projections.curveRealized'), color: theme.income, values: realizedSeries.map(p => p.value) },
          ]}
          height={180}
          dotBorderColor={theme.white}
          scrollable
          minPointSpacing={40}
          axisLabelColor="#94A3B8"
          gridColor="rgba(11,18,32,0.08)"
        />
      </View>
    </ScrollView>
  );
}

function Field({
  label, value, onChangeText,
}: { label: string; value: string; onChangeText: (v: string) => void }) {
  return (
    <View style={s.fieldRow}>
      <Text style={s.fieldLabel}>{label}</Text>
      <TextInput
        style={s.fieldInput}
        value={value}
        onChangeText={onChangeText}
        keyboardType="decimal-pad"
      />
    </View>
  );
}

const s = StyleSheet.create({
  scroll: { flex: 1, backgroundColor: theme.bg },
  header: { padding: 20, paddingBottom: 12 },
  titleRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' },
  title: { fontSize: 28, fontWeight: '800', color: theme.white, letterSpacing: -0.5 },
  subtitle: { fontSize: 14, color: theme.textSec, marginTop: 2 },
  eyeBtn: { width: 36, height: 36, borderRadius: 18, backgroundColor: theme.surface, alignItems: 'center', justifyContent: 'center' },
  resultCard: {
    backgroundColor: theme.surface,
    borderRadius: 14, borderWidth: 1, padding: 14,
  },
  resultDotRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 6 },
  resultDot: { width: 8, height: 8, borderRadius: 4 },
  resultLabel: { fontSize: 12, color: theme.textSec, fontWeight: '700' },
  resultValue: { fontSize: 19, fontWeight: '800', color: theme.white, letterSpacing: -0.4, marginBottom: 4 },
  resultSub: { fontSize: 11, fontWeight: '600' },
  investedCard: {
    marginHorizontal: 16, marginTop: 10, backgroundColor: theme.surface,
    borderRadius: 14, borderWidth: 1, borderColor: theme.border, padding: 16,
  },
  investedLabel: { fontSize: 11, color: theme.textSec, textTransform: 'uppercase', letterSpacing: 0.6, marginBottom: 6 },
  investedValue: { fontSize: 22, fontWeight: '800', color: theme.white },
  investedHint: { fontSize: 11, color: theme.textSec, marginTop: 6, lineHeight: 16 },
  formCard: {
    marginHorizontal: 16, marginTop: 12, backgroundColor: theme.surface, borderRadius: 14,
    borderWidth: 1, borderColor: theme.border, padding: 16, gap: 12,
  },
  fieldRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  fieldLabel: { fontSize: 13, color: theme.textSec, flex: 1 },
  fieldInput: {
    width: 110, borderWidth: 1, borderColor: theme.border, borderRadius: 8,
    paddingHorizontal: 10, paddingVertical: 8, fontSize: 14, textAlign: 'right',
    color: theme.inputText, backgroundColor: theme.inputBg,
  },
  formHint: { fontSize: 11, color: theme.textSec, marginTop: 2, lineHeight: 16 },
  contributionRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 2 },
  contributionDot: { width: 7, height: 7, borderRadius: 3.5 },
  contributionText: { fontSize: 11, color: theme.textSec, flex: 1, lineHeight: 15 },
  sectionHeaderRow: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    marginHorizontal: 16, marginTop: 18, marginBottom: 10,
  },
  sectionTitle: { fontSize: 15, fontWeight: '700', color: theme.white, letterSpacing: -0.2 },
  chartBox: {
    marginHorizontal: 16, backgroundColor: theme.white, borderRadius: 14,
    padding: 16,
  },
});
