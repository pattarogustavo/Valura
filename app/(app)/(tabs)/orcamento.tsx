import React, { useMemo, useState, useCallback } from 'react';
import {
  View, Text, ScrollView, ActivityIndicator, StyleSheet,
  TextInput, TouchableOpacity, Keyboard,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../../src/context/AuthContext';
import { usePrivacy } from '../../../src/context/PrivacyContext';
import { useTransactions } from '../../../src/hooks/useTransactions';
import { useGoals, useCategories } from '../../../src/hooks/useBudget';
import { theme, getMonthsFull } from '../../../src/theme';
import { categoryLabel } from '../../../src/i18n';
import { amountChf } from '../../../src/lib/fx';
import { CategoryIcon } from '../../../src/components/CategoryIcon';
import { AddCategoryModal } from '../../../src/components/AddCategoryModal';
import { EyeIcon, EyeOffIcon } from '../../../src/components/Icons';

const now = new Date();
const CY = now.getFullYear();
const CM = now.getMonth();

export default function GoalsScreen() {
  const { t } = useTranslation();
  const { user, updateProfile } = useAuth();
  const { hidden, toggle, formatAmount } = usePrivacy();
  const insets = useSafeAreaInsets();
  const userId = user!.id;

  const { transactions, loading: txLoading, refresh: refreshTx } = useTransactions({ userId, year: CY, month: CM });
  const { goals, loading: goalsLoading, updateGoal, refresh: refreshGoals } = useGoals(userId);
  const { categories, loading: catLoading, refresh: refreshCategories, addCategory } = useCategories(userId);
  const [addingCategory, setAddingCategory] = useState(false);

  useFocusEffect(
    useCallback(() => {
      refreshTx();
      refreshGoals();
      refreshCategories();
    }, [refreshTx, refreshGoals, refreshCategories])
  );

  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftValue, setDraftValue] = useState('');
  const [editingIncome, setEditingIncome] = useState(false);
  const [incomeDraft, setIncomeDraft] = useState('');

  const loading = txLoading || goalsLoading || catLoading;

  const spentByCategory = useMemo(() => {
    const map = new Map<string, number>();
    for (const t of transactions.filter(t => t.type === 'expense')) {
      map.set(t.cat_id, (map.get(t.cat_id) ?? 0) + amountChf(t));
    }
    return map;
  }, [transactions]);

  const earnedIncome = useMemo(
    () => transactions.filter(t => t.type === 'income').reduce((s, t) => s + amountChf(t), 0),
    [transactions]
  );

  const expenseCategories = categories.filter(c => c.type === 'expense');

  const totalGoal = Object.values(goals).reduce((s, v) => s + v, 0);
  const totalSpent = Array.from(spentByCategory.values()).reduce((s, v) => s + v, 0);
  const totalPct = totalGoal > 0 ? Math.round((totalSpent / totalGoal) * 100) : 0;
  const incomeGoal = user?.profile?.income_goal ?? 0;
  const incomePct = incomeGoal > 0 ? Math.round((earnedIncome / incomeGoal) * 100) : 0;
  const incomeMet = incomeGoal > 0 && earnedIncome >= incomeGoal;
  const currentMonthLabel = `${getMonthsFull()[CM]} ${CY}`;

  const startEditing = (catId: string) => {
    setEditingId(catId);
    setDraftValue(goals[catId] ? String(goals[catId]) : '');
  };

  const commitEdit = async (catId: string) => {
    const amount = parseFloat(draftValue.replace(',', '.')) || 0;
    setEditingId(null);
    Keyboard.dismiss();
    await updateGoal({ cat_id: catId, amount });
  };

  const startEditingIncome = () => {
    setEditingIncome(true);
    setIncomeDraft(incomeGoal ? String(incomeGoal) : '');
  };

  const commitIncome = async () => {
    const amount = parseFloat(incomeDraft.replace(',', '.')) || 0;
    setEditingIncome(false);
    Keyboard.dismiss();
    await updateProfile({ income_goal: amount });
  };

  if (loading) {
    return (
      <View style={s.center}>
        <ActivityIndicator size="large" color={theme.gold} />
      </View>
    );
  }

  return (
    <ScrollView style={s.scroll} contentContainerStyle={{ paddingBottom: 120 }}>
      <View style={[s.header, { paddingTop: insets.top + 16 }]}>
        <View style={s.titleRow}>
          <View>
            <Text style={s.title}>{t('goals.title')}</Text>
            <Text style={s.periodCaption}>{t('goals.periodCaption', { month: currentMonthLabel })}</Text>
          </View>
          <TouchableOpacity style={s.eyeBtn} onPress={toggle}>
            {hidden
              ? <EyeOffIcon size={16} color={theme.gold} />
              : <EyeIcon size={16} color={theme.gold} />}
          </TouchableOpacity>
        </View>
      </View>

      <View style={{ gap: 8, marginBottom: 8 }}>
        <View style={s.summaryCard}>
          <View style={s.summaryTopRow}>
            <Text style={s.summaryLabel}>{t('goals.incomeGoal')}</Text>
            {incomeGoal > 0 && (
              <Text style={[s.summaryPct, incomeMet && s.summaryPctGood]}>{incomePct}%</Text>
            )}
          </View>
          {editingIncome ? (
            <TextInput
              style={s.input}
              value={incomeDraft}
              onChangeText={setIncomeDraft}
              keyboardType="decimal-pad"
              autoFocus
              onBlur={commitIncome}
              onSubmitEditing={commitIncome}
              placeholder="0"
              placeholderTextColor={theme.textTer}
            />
          ) : (
            <Text style={s.summaryValue}>{formatAmount(incomeGoal, 0)}</Text>
          )}
          <View style={s.barTrack}>
            <View
              style={[
                s.barFill,
                {
                  width: `${incomeGoal > 0 ? Math.min(100, incomePct) : 0}%`,
                  backgroundColor: incomeMet ? theme.income : theme.gold,
                },
              ]}
            />
          </View>
          <View style={s.summaryBottomRow}>
            <Text style={[s.summaryHint, { marginTop: 0, flex: 1 }]}>
              {incomeGoal > 0
                ? t('goals.earnedOf', { earned: formatAmount(earnedIncome, 0), total: formatAmount(incomeGoal, 0) })
                : `${formatAmount(earnedIncome, 0)} ${t('goals.earnedLabel')}`}
            </Text>
            {!editingIncome && (
              <TouchableOpacity onPress={startEditingIncome}>
                <Text style={s.editLink}>{incomeGoal > 0 ? t('goals.edit') : t('goals.set')}</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>

        <View style={s.summaryCard}>
          <View style={s.summaryTopRow}>
            <Text style={s.summaryLabel}>{t('goals.totalBudgeted')}</Text>
            {totalGoal > 0 && (
              <Text style={[s.summaryPct, totalPct > 100 && s.summaryPctOver]}>{totalPct}%</Text>
            )}
          </View>
          <Text style={s.summaryValue}>{formatAmount(totalGoal, 0)}</Text>
          <View style={s.barTrack}>
            <View
              style={[
                s.barFill,
                {
                  width: `${totalGoal > 0 ? Math.min(100, (totalSpent / totalGoal) * 100) : 0}%`,
                  backgroundColor: totalSpent > totalGoal && totalGoal > 0 ? theme.danger : theme.gold,
                },
              ]}
            />
          </View>
          <Text style={s.summaryHint}>
            {t('goals.spentOf', { spent: formatAmount(totalSpent, 0), total: formatAmount(totalGoal, 0) })}
          </Text>
        </View>
      </View>

      <Text style={s.sectionTitle}>{t('goals.categoryGoals')}</Text>

      {expenseCategories.length === 0 ? (
        <View style={s.emptyBox}>
          <Text style={s.emptyText}>{t('goals.noExpenseCategories')}</Text>
        </View>
      ) : (
        <View style={{ gap: 10, paddingHorizontal: 16 }}>
          {expenseCategories.map(cat => {
            const spent = spentByCategory.get(cat.slug) ?? 0;
            const goal = goals[cat.slug] ?? 0;
            const pct = goal > 0 ? Math.round((spent / goal) * 100) : 0;
            const barWidthPct = Math.min(100, pct);
            const over = goal > 0 && spent > goal;

            return (
              <View key={cat.id} style={s.catCard}>
                <View style={s.catRow}>
                  <View style={[s.catIconWrap, { backgroundColor: cat.bg }]}>
                    <CategoryIcon slug={cat.slug} iconKey={cat.icon} size={16} color={cat.color} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={s.catLabel}>{categoryLabel(t, cat)}</Text>
                    <Text style={s.catSpent}>
                      {goal > 0 ? t('goals.spentOf', { spent: formatAmount(spent, 0), total: formatAmount(goal, 0) }) : `${formatAmount(spent, 0)} ${t('goals.spentLabel')}`}
                      {goal > 0 && (
                        <Text style={over ? s.catPctOver : s.catPct}> · {pct}%</Text>
                      )}
                    </Text>
                  </View>

                  {editingId === cat.slug ? (
                    <TextInput
                      style={s.input}
                      value={draftValue}
                      onChangeText={setDraftValue}
                      keyboardType="decimal-pad"
                      autoFocus
                      onBlur={() => commitEdit(cat.slug)}
                      onSubmitEditing={() => commitEdit(cat.slug)}
                      placeholder="0"
                      placeholderTextColor={theme.textTer}
                    />
                  ) : (
                    <TouchableOpacity onPress={() => startEditing(cat.slug)}>
                      <Text style={s.editLink}>{goal > 0 ? t('goals.edit') : t('goals.set')}</Text>
                    </TouchableOpacity>
                  )}
                </View>

                {goal > 0 && (
                  <View style={s.catBarTrack}>
                    <View
                      style={[
                        s.catBarFill,
                        { width: `${barWidthPct}%`, backgroundColor: over ? theme.danger : theme.gold },
                      ]}
                    />
                  </View>
                )}
              </View>
            );
          })}
        </View>
      )}

      <TouchableOpacity style={s.addCategoryBtn} onPress={() => setAddingCategory(true)}>
        <Text style={s.addCategoryText}>{t('addCategory.addButton')}</Text>
      </TouchableOpacity>

      <AddCategoryModal
        visible={addingCategory}
        onClose={() => setAddingCategory(false)}
        type="expense"
        nextSortOrder={categories.length + 1}
        onCreate={async (input) => { await addCategory(input); }}
      />
    </ScrollView>
  );
}

const s = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.bg },
  scroll: { flex: 1, backgroundColor: theme.bg },
  header: { padding: 20, paddingBottom: 12 },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  eyeBtn: { width: 36, height: 36, borderRadius: 18, backgroundColor: theme.surface, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 28, fontWeight: '800', color: theme.white, letterSpacing: -0.5 },
  periodCaption: { fontSize: 13, color: theme.textSec, marginTop: 2 },
  summaryCard: {
    marginHorizontal: 16, backgroundColor: theme.surface, borderRadius: 14,
    borderWidth: 1, borderColor: theme.border, padding: 16, marginBottom: 8,
  },
  summaryTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 },
  summaryLabel: { fontSize: 11, color: theme.textSec, textTransform: 'uppercase', letterSpacing: 0.6 },
  summaryValue: { fontSize: 24, fontWeight: '800', color: theme.white, marginBottom: 12 },
  summaryPct: { fontSize: 15, fontWeight: '800', color: theme.gold },
  summaryPctOver: { color: theme.danger },
  summaryPctGood: { color: theme.income },
  summaryHint: { fontSize: 12, color: theme.textSec, marginTop: 8 },
  summaryBottomRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 8 },
  barTrack: { height: 6, backgroundColor: 'rgba(255,255,255,.08)', borderRadius: 3, overflow: 'hidden' },
  barFill: { height: 6, borderRadius: 3 },
  sectionTitle: {
    fontSize: 15, fontWeight: '700', color: theme.white,
    marginHorizontal: 16, marginTop: 12, marginBottom: 10, letterSpacing: -0.2,
  },
  emptyBox: {
    marginHorizontal: 16, padding: 24, backgroundColor: theme.surface,
    borderRadius: 14, borderWidth: 1, borderColor: theme.border, alignItems: 'center',
  },
  emptyText: { color: theme.textSec, fontSize: 13, textAlign: 'center' },
  catCard: {
    backgroundColor: theme.surface, borderRadius: 14, borderWidth: 1,
    borderColor: theme.border, padding: 12,
  },
  catRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  catIconWrap: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  catLabel: { fontSize: 14, fontWeight: '700', color: theme.white },
  catSpent: { fontSize: 12, color: theme.textSec, marginTop: 2 },
  catPct: { color: theme.textSec, fontWeight: '700' },
  catPctOver: { color: theme.danger, fontWeight: '700' },
  editLink: { fontSize: 13, fontWeight: '700', color: theme.gold },
  input: {
    width: 80, borderWidth: 1, borderColor: theme.gold, borderRadius: 8,
    paddingHorizontal: 8, paddingVertical: 6, fontSize: 14, textAlign: 'right',
    color: theme.inputText, backgroundColor: theme.inputBg,
  },
  catBarTrack: { height: 5, backgroundColor: 'rgba(255,255,255,.08)', borderRadius: 3, overflow: 'hidden', marginTop: 10 },
  catBarFill: { height: 5, borderRadius: 3 },
  addCategoryBtn: { marginHorizontal: 16, marginTop: 14, alignItems: 'center', paddingVertical: 10 },
  addCategoryText: { color: theme.gold, fontSize: 14, fontWeight: '700' },
});
