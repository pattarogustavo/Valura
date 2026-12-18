import React, { useMemo, useState, useEffect, useCallback } from 'react';
import { View, Text, ScrollView, StyleSheet, TextInput, ActivityIndicator, TouchableOpacity } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../../src/context/AuthContext';
import { usePrivacy } from '../../../src/context/PrivacyContext';
import * as TxRepo from '../../../src/repositories/transaction.repository';
import { theme, getMonthsShort } from '../../../src/theme';
import { amountChf } from '../../../src/lib/fx';
import { LineChart, LineChartPoint } from '../../../src/components/LineChart';
import { EyeIcon, EyeOffIcon } from '../../../src/components/Icons';

const INVESTMENT_CATEGORY_SLUG = 'investment';
const MAX_MONTHLY_YEARS = 5;
const CURRENT_YEAR = new Date().getFullYear();

interface YearProjection {
  year: number;         // 1-indexed offset from today (year 1 = next 12 months)
  calendarYear: number; // real calendar year, e.g. 2027
  contributed: number;
  value: number;
}

function projectYearly(
  startingValue: number,
  monthlyContribution: number,
  annualRatePct: number,
  years: number
): YearProjection[] {
  const monthlyRate = annualRatePct / 100 / 12;
  let value = startingValue;
  let contributed = startingValue;
  const results: YearProjection[] = [];

  for (let y = 1; y <= years; y++) {
    for (let m = 0; m < 12; m++) {
      value = value * (1 + monthlyRate) + monthlyContribution;
      contributed += monthlyContribution;
    }
    results.push({ year: y, calendarYear: CURRENT_YEAR + y, contributed, value });
  }
  return results;
}

function projectMonthly(
  startingValue: number,
  monthlyContribution: number,
  annualRatePct: number,
  months: number
): { label: string; value: number }[] {
  const monthlyRate = annualRatePct / 100 / 12;
  let value = startingValue;
  const results: { label: string; value: number }[] = [];
  const base = new Date();

  for (let i = 1; i <= months; i++) {
    value = value * (1 + monthlyRate) + monthlyContribution;
    const d = new Date(base.getFullYear(), base.getMonth() + i, 1);
    results.push({ label: `${getMonthsShort()[d.getMonth()]}/${String(d.getFullYear()).slice(2)}`, value });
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

export default function ProjecoesScreen() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { hidden, toggle, formatAmount } = usePrivacy();
  const insets = useSafeAreaInsets();
  const profile = user?.profile;
  const investedSoFar = useInvestedSoFar(user?.id ?? '');

  const [initialPatrimony, setInitialPatrimony] = useState(String(profile?.net_worth ?? 0));
  const [monthlyContribution, setMonthlyContribution] = useState(
    String(profile?.monthly_income ? Math.round(profile.monthly_income * 0.2) : 500)
  );
  const [annualRate, setAnnualRate] = useState('5');
  const [years, setYears] = useState('10');
  const [view, setView] = useState<'ano' | 'mes'>('ano');

  const yearsNum = Math.max(1, Math.min(50, parseInt(years, 10) || 1));

  // Year range filter for the yearly chart — defaults to the full simulated span.
  const [fromYear, setFromYear] = useState(String(CURRENT_YEAR + 1));
  const [toYear, setToYear] = useState(String(CURRENT_YEAR + yearsNum));

  // Keep "Até" in sync when the simulated period shrinks below it.
  useEffect(() => {
    const maxYear = CURRENT_YEAR + yearsNum;
    if (parseInt(toYear, 10) > maxYear) setToYear(String(maxYear));
  }, [yearsNum]); // eslint-disable-line react-hooks/exhaustive-deps

  const effectiveStartingValue = useMemo(() => {
    const other = parseFloat(initialPatrimony.replace(',', '.')) || 0;
    return other + (investedSoFar ?? 0);
  }, [initialPatrimony, investedSoFar]);

  const mc = parseFloat(monthlyContribution.replace(',', '.')) || 0;
  const rate = parseFloat(annualRate.replace(',', '.')) || 0;

  const yearlyResults = useMemo(
    () => projectYearly(effectiveStartingValue, mc, rate, yearsNum),
    [effectiveStartingValue, mc, rate, yearsNum]
  );

  const fromYearNum = parseInt(fromYear, 10) || CURRENT_YEAR + 1;
  const toYearNum = parseInt(toYear, 10) || CURRENT_YEAR + yearsNum;

  const filteredYearlyResults = useMemo(
    () => yearlyResults.filter(r => r.calendarYear >= fromYearNum && r.calendarYear <= toYearNum),
    [yearlyResults, fromYearNum, toYearNum]
  );

  const monthlyMonthsToShow = Math.min(yearsNum, MAX_MONTHLY_YEARS) * 12;
  const monthlyResults = useMemo(
    () => projectMonthly(effectiveStartingValue, mc, rate, monthlyMonthsToShow),
    [effectiveStartingValue, mc, rate, monthlyMonthsToShow]
  );

  // The result card reflects the end of the selected year range (or the
  // full period if no filter narrows it).
  const final = filteredYearlyResults[filteredYearlyResults.length - 1] ?? yearlyResults[yearlyResults.length - 1];

  const chartData: LineChartPoint[] = view === 'ano'
    ? filteredYearlyResults.map(r => ({ label: String(r.calendarYear), value: r.value }))
    : monthlyResults.map(r => ({ label: r.label, value: r.value }));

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

      {final && (
        <View style={s.resultCard}>
          <Text style={s.resultLabel}>{t('projections.estimatedWorthIn', { year: final.calendarYear })}</Text>
          <Text style={s.resultValue}>{formatAmount(final.value, 0)}</Text>
          <View style={s.resultRow}>
            <Text style={s.resultSub}>{t('projections.totalContributed', { value: formatAmount(final.contributed, 0) })}</Text>
            <Text style={[s.resultSub, { color: theme.income }]}>
              {t('projections.returns', { value: formatAmount(final.value - final.contributed, 0) })}
            </Text>
          </View>
        </View>
      )}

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
        <Field label={t('projections.monthlyContribution')} value={monthlyContribution} onChangeText={setMonthlyContribution} />
        <Field label={t('projections.annualReturn')} value={annualRate} onChangeText={setAnnualRate} />
        <Field label={t('projections.period')} value={years} onChangeText={setYears} />
        <Text style={s.formHint}>
          {t('projections.formHint', { value: formatAmount(effectiveStartingValue, 0) })}
        </Text>
      </View>

      <View style={s.sectionHeaderRow}>
        <Text style={s.sectionTitle}>{t('projections.evolution')}</Text>
        <View style={s.toggle}>
          <TouchableOpacity
            style={[s.toggleBtn, view === 'mes' && s.toggleBtnActive]}
            onPress={() => setView('mes')}
          >
            <Text style={[s.toggleText, view === 'mes' && s.toggleTextActive]}>{t('projections.month')}</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[s.toggleBtn, view === 'ano' && s.toggleBtnActive]}
            onPress={() => setView('ano')}
          >
            <Text style={[s.toggleText, view === 'ano' && s.toggleTextActive]}>{t('projections.year')}</Text>
          </TouchableOpacity>
        </View>
      </View>

      {view === 'ano' && (
        <View style={s.yearFilterRow}>
          <Text style={s.yearFilterLabel}>{t('projections.from')}</Text>
          <TextInput
            style={s.yearFilterInput}
            value={fromYear}
            onChangeText={setFromYear}
            keyboardType="number-pad"
            maxLength={4}
          />
          <Text style={s.yearFilterLabel}>{t('projections.to')}</Text>
          <TextInput
            style={s.yearFilterInput}
            value={toYear}
            onChangeText={setToYear}
            keyboardType="number-pad"
            maxLength={4}
          />
        </View>
      )}

      {view === 'mes' && yearsNum > MAX_MONTHLY_YEARS && (
        <Text style={s.monthlyNote}>
          {t('projections.showingFirstYears', { count: MAX_MONTHLY_YEARS })}
        </Text>
      )}

      <View style={s.chartBox}>
        <LineChart
          data={chartData}
          height={180}
          color={theme.gold}
          dotBorderColor={theme.white}
          scrollable={view === 'mes'}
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
    marginHorizontal: 16, backgroundColor: theme.surface,
    borderRadius: 14, borderWidth: 1, borderColor: theme.border, padding: 18,
  },
  resultLabel: { fontSize: 12, color: theme.textSec, marginBottom: 4 },
  resultValue: { fontSize: 26, fontWeight: '800', color: theme.white, letterSpacing: -0.5, marginBottom: 10 },
  resultRow: { flexDirection: 'row', justifyContent: 'space-between' },
  resultSub: { fontSize: 12, color: theme.textSec, fontWeight: '600' },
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
  sectionHeaderRow: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    marginHorizontal: 16, marginTop: 18, marginBottom: 10,
  },
  sectionTitle: { fontSize: 15, fontWeight: '700', color: theme.white, letterSpacing: -0.2 },
  toggle: { flexDirection: 'row', backgroundColor: theme.surface, borderRadius: 8, padding: 2, borderWidth: 1, borderColor: theme.border },
  toggleBtn: { paddingHorizontal: 14, paddingVertical: 6, borderRadius: 6 },
  toggleBtnActive: { backgroundColor: theme.gold },
  toggleText: { fontSize: 12, fontWeight: '600', color: theme.textSec },
  toggleTextActive: { color: theme.bg },
  yearFilterRow: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    marginHorizontal: 16, marginBottom: 10,
  },
  yearFilterLabel: { fontSize: 12, color: theme.textSec, fontWeight: '600' },
  yearFilterInput: {
    width: 66, borderWidth: 1, borderColor: theme.border, borderRadius: 8,
    paddingHorizontal: 8, paddingVertical: 6, fontSize: 13, textAlign: 'center',
    color: theme.inputText, backgroundColor: theme.inputBg,
  },
  monthlyNote: { fontSize: 11, color: theme.textSec, marginHorizontal: 16, marginBottom: 8 },
  chartBox: {
    marginHorizontal: 16, backgroundColor: theme.white, borderRadius: 14,
    padding: 16,
  },
});
