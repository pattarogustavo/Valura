import React, { useState, useMemo } from 'react';
import {
  View, Text, ScrollView, StyleSheet, TextInput,
  TouchableOpacity, KeyboardAvoidingView, Platform, Alert, ActivityIndicator,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../src/context/AuthContext';
import { useCurrency } from '../../src/context/CurrencyContext';
import { useTransactions } from '../../src/hooks/useTransactions';
import { usePendingRecurring } from '../../src/hooks/useRecurring';
import { useCategories } from '../../src/hooks/useBudget';
import { theme, formatMoney } from '../../src/theme';
import { categoryLabel } from '../../src/i18n';
import { getHistoricalRate } from '../../src/lib/fx';
import { CURRENCY_BY_CODE } from '../../src/constants/currencies';
import { DatePickerField } from '../../src/components/DatePickerField';
import { CategoryIcon } from '../../src/components/CategoryIcon';
import { AddCategoryModal } from '../../src/components/AddCategoryModal';
import { CurrencyPickerModal } from '../../src/components/CurrencyPickerModal';
import type { Transaction } from '../../src/types';

const now = new Date();

function todayISO(): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export default function AdicionarScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const userId = user!.id;
  const { displayCurrency } = useCurrency();

  // If a transaction was passed in (tapping a row to edit), we're in edit mode.
  const { transaction: transactionParam } = useLocalSearchParams<{ transaction?: string }>();
  const editingTx: Transaction | null = useMemo(() => {
    if (!transactionParam) return null;
    try { return JSON.parse(transactionParam) as Transaction; } catch { return null; }
  }, [transactionParam]);
  const isEditing = !!editingTx;

  const { categories, addCategory } = useCategories(userId);
  const [addingCategory, setAddingCategory] = useState(false);
  const { addTransaction, updateTransaction, deleteTransaction } = useTransactions({
    userId, year: now.getFullYear(), month: now.getMonth(),
  });
  const { pending: pendingRecurring, approve: approveRecurring, reject: rejectRecurring } =
    usePendingRecurring(userId, now.getFullYear(), now.getMonth());
  const [actioningId, setActioningId] = useState<string | null>(null);

  const [type, setType] = useState<'expense' | 'income'>(editingTx?.type ?? 'expense');
  const [description, setDescription] = useState(editingTx?.description ?? '');
  const [amount, setAmount] = useState(editingTx ? String(editingTx.amount) : '');
  const [catId, setCatId] = useState<string | null>(editingTx?.cat_id ?? null);
  const [date, setDate] = useState(editingTx?.date ?? todayISO());
  const [currency, setCurrency] = useState(editingTx?.currency ?? displayCurrency);
  const [pickingCurrency, setPickingCurrency] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const filteredCategories = useMemo(
    () => categories.filter(c => c.type === type),
    [categories, type]
  );

  const canSave = description.trim().length > 0 && parseFloat(amount.replace(',', '.')) > 0 && catId;

  const handleSave = async () => {
    if (!canSave) return;
    setSaving(true);

    // Freeze the exchange rate to CHF (our internal anchor) as of this
    // transaction's own date, so past amounts never shift later just
    // because exchange rates moved.
    const fxRate = await getHistoricalRate(currency, 'CHF', date);

    const payload = {
      description: description.trim(),
      amount: parseFloat(amount.replace(',', '.')),
      currency,
      fx_rate: fxRate,
      cat_id: catId!,
      type,
      date,
      notes: null,
    };

    const result = isEditing
      ? await updateTransaction(editingTx!.id, payload)
      : await addTransaction(payload);

    setSaving(false);

    if (result.ok) {
      router.back();
    } else {
      Alert.alert(t('addTransaction.errorSaveTitle'), result.error ?? t('addTransaction.errorSaveMessage'));
    }
  };

  const handleDelete = () => {
    if (!editingTx) return;
    Alert.alert(
      t('addTransaction.deleteTitle'),
      t('addTransaction.deleteConfirm', { description: editingTx.description }),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('addTransaction.delete'),
          style: 'destructive',
          onPress: async () => {
            setDeleting(true);
            const result = await deleteTransaction(editingTx.id);
            setDeleting(false);
            if (result.ok) {
              router.back();
            } else {
              Alert.alert(t('addTransaction.errorTitle'), result.error ?? t('addTransaction.errorDeleteMessage'));
            }
          },
        },
      ]
    );
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        style={s.scroll}
        contentContainerStyle={{ padding: 20, paddingTop: insets.top + 16, paddingBottom: 60 }}
      >
        <View style={s.headerRow}>
          <Text style={s.title}>{isEditing ? t('addTransaction.editTitle') : t('addTransaction.newTitle')}</Text>
          <TouchableOpacity onPress={() => router.back()}>
            <Text style={s.close}>{t('common.close')}</Text>
          </TouchableOpacity>
        </View>

        <View style={s.typeToggle}>
          <TouchableOpacity
            style={[s.typeBtn, type === 'expense' && s.typeBtnActiveExpense]}
            onPress={() => { setType('expense'); setCatId(null); }}
          >
            <Text style={[s.typeBtnText, type === 'expense' && s.typeBtnTextActive]}>{t('addTransaction.expense')}</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[s.typeBtn, type === 'income' && s.typeBtnActiveIncome]}
            onPress={() => { setType('income'); setCatId(null); }}
          >
            <Text style={[s.typeBtnText, type === 'income' && s.typeBtnTextActive]}>{t('addTransaction.income')}</Text>
          </TouchableOpacity>
        </View>

        <Text style={s.label}>{t('addTransaction.description')}</Text>
        <TextInput
          style={s.input}
          value={description}
          onChangeText={setDescription}
          placeholder={t('addTransaction.descriptionPlaceholder')}
          placeholderTextColor={theme.textTer}
        />

        <Text style={s.label}>{t('addTransaction.amount')}</Text>
        <View style={s.amountRow}>
          <TextInput
            style={[s.input, { flex: 1 }]}
            value={amount}
            onChangeText={setAmount}
            placeholder="0.00"
            placeholderTextColor={theme.textTer}
            keyboardType="decimal-pad"
          />
          <TouchableOpacity style={s.currencyChip} onPress={() => setPickingCurrency(true)}>
            <Text style={s.currencyChipText}>{CURRENCY_BY_CODE[currency]?.symbol ?? currency}</Text>
            <Text style={s.currencyChipCode}>{currency}</Text>
          </TouchableOpacity>
        </View>

        <CurrencyPickerModal
          visible={pickingCurrency}
          value={currency}
          onSelect={setCurrency}
          onClose={() => setPickingCurrency(false)}
          title={t('addTransaction.currency')}
        />

        <Text style={s.label}>{t('addTransaction.date')}</Text>
        <DatePickerField value={date} onChange={setDate} />

        <Text style={s.label}>{t('addTransaction.category')}</Text>
        <View style={s.catGrid}>
          {filteredCategories.map(cat => (
            <TouchableOpacity
              key={cat.id}
              style={[
                s.catChip,
                catId === cat.slug && s.catChipActive,
              ]}
              onPress={() => setCatId(cat.slug)}
            >
              <CategoryIcon slug={cat.slug} iconKey={cat.icon} size={16} color={catId === cat.slug ? theme.gold : cat.color} />
              <Text style={[s.catChipLabel, catId === cat.slug && s.catChipLabelActive]} numberOfLines={1}>
                {categoryLabel(t, cat)}
              </Text>
            </TouchableOpacity>
          ))}
          {filteredCategories.length === 0 && (
            <Text style={s.emptyText}>
              {type === 'expense' ? t('addTransaction.noCategoriesOfExpense') : t('addTransaction.noCategoriesOfIncome')}
            </Text>
          )}
          <TouchableOpacity style={s.catChip} onPress={() => setAddingCategory(true)}>
            <Text style={[s.catChipLabel, { color: theme.gold }]}>{t('addCategory.addButton')}</Text>
          </TouchableOpacity>
        </View>

        <AddCategoryModal
          visible={addingCategory}
          onClose={() => setAddingCategory(false)}
          type={type}
          nextSortOrder={categories.length + 1}
          onCreate={async (input) => {
            await addCategory(input);
            setCatId(input.slug);
          }}
        />

        <TouchableOpacity
          style={[s.saveBtn, !canSave && { opacity: 0.4 }]}
          onPress={handleSave}
          disabled={!canSave || saving}
        >
          <Text style={s.saveBtnText}>
            {saving ? t('addTransaction.saving') : isEditing ? t('addTransaction.saveChanges') : t('addTransaction.save')}
          </Text>
        </TouchableOpacity>

        {isEditing && (
          <TouchableOpacity
            style={[s.deleteBtn, deleting && { opacity: 0.5 }]}
            onPress={handleDelete}
            disabled={deleting}
          >
            <Text style={s.deleteBtnText}>{deleting ? t('addTransaction.deleting') : t('addTransaction.delete')}</Text>
          </TouchableOpacity>
        )}

        {!isEditing && pendingRecurring.length > 0 && (
          <View style={s.pendingSection}>
            <Text style={s.pendingTitle}>{t('recurring.pendingTitle')}</Text>
            <Text style={s.pendingHint}>{t('recurring.pendingHint')}</Text>
            <View style={{ gap: 8, marginTop: 10 }}>
              {pendingRecurring.map(p => {
                const cat = categories.find(c => c.slug === p.recurring.cat_id);
                const busy = actioningId === p.recurring.id;
                return (
                  <View key={p.recurring.id} style={s.pendingCard}>
                    <View style={[s.pendingIconWrap, { backgroundColor: cat?.bg ?? '#233150' }]}>
                      <CategoryIcon slug={cat?.slug ?? 'other'} iconKey={cat?.icon} size={16} color={cat?.color ?? theme.textSec} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={s.pendingDesc}>{p.recurring.description}</Text>
                      <Text style={[s.pendingAmount, { color: p.recurring.type === 'income' ? theme.income : theme.expense }]}>
                        {p.recurring.type === 'income' ? '+' : '-'}{formatMoney(p.recurring.amount, p.recurring.currency)}
                      </Text>
                    </View>
                    {busy ? (
                      <ActivityIndicator color={theme.gold} size="small" />
                    ) : (
                      <View style={{ flexDirection: 'row', gap: 6 }}>
                        <TouchableOpacity
                          style={s.pendingRejectBtn}
                          onPress={async () => { setActioningId(p.recurring.id); await rejectRecurring(p); setActioningId(null); }}
                        >
                          <Text style={s.pendingRejectText}>{t('recurring.reject')}</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={s.pendingApproveBtn}
                          onPress={async () => { setActioningId(p.recurring.id); await approveRecurring(p); setActioningId(null); }}
                        >
                          <Text style={s.pendingApproveText}>{t('recurring.approve')}</Text>
                        </TouchableOpacity>
                      </View>
                    )}
                  </View>
                );
              })}
            </View>
          </View>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  scroll: { flex: 1, backgroundColor: theme.bg },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 },
  title: { fontSize: 20, fontWeight: '800', color: theme.white, letterSpacing: -0.4 },
  close: { fontSize: 14, color: theme.gold, fontWeight: '600' },
  typeToggle: { flexDirection: 'row', gap: 8, marginBottom: 20 },
  typeBtn: {
    flex: 1, paddingVertical: 12, borderRadius: 10, alignItems: 'center',
    backgroundColor: theme.surface, borderWidth: 1, borderColor: theme.border,
  },
  typeBtnActiveExpense: { backgroundColor: 'rgba(248,113,113,0.15)', borderColor: theme.expense },
  typeBtnActiveIncome: { backgroundColor: 'rgba(74,222,128,0.15)', borderColor: theme.income },
  typeBtnText: { fontSize: 14, fontWeight: '700', color: theme.textSec },
  typeBtnTextActive: { color: theme.white },
  label: { fontSize: 12, fontWeight: '600', color: theme.textSec, marginBottom: 6, marginTop: 14 },
  input: {
    borderWidth: 1, borderColor: theme.border, borderRadius: 10,
    paddingHorizontal: 14, paddingVertical: 12, fontSize: 15,
    color: theme.inputText, backgroundColor: theme.inputBg,
  },
  amountRow: { flexDirection: 'row', gap: 8, alignItems: 'stretch' },
  currencyChip: {
    flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14,
    borderRadius: 10, borderWidth: 1, borderColor: theme.border, backgroundColor: theme.surface,
  },
  currencyChipText: { fontSize: 15, fontWeight: '700', color: theme.gold },
  currencyChipCode: { fontSize: 13, fontWeight: '700', color: theme.textSec },
  catGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  catChip: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    paddingHorizontal: 12, paddingVertical: 9, borderRadius: 10,
    borderWidth: 1, borderColor: theme.border, backgroundColor: theme.surface, maxWidth: 160,
  },
  catChipActive: { borderColor: theme.gold, backgroundColor: theme.goldSoft },
  catChipLabel: { fontSize: 13, fontWeight: '600', color: theme.textSec },
  catChipLabelActive: { color: theme.white },
  emptyText: { fontSize: 13, color: theme.textSec },
  saveBtn: {
    marginTop: 28, backgroundColor: theme.gold, borderRadius: 12,
    paddingVertical: 15, alignItems: 'center',
  },
  saveBtnText: { color: theme.bg, fontSize: 15, fontWeight: '700' },
  deleteBtn: {
    marginTop: 12, borderRadius: 12, paddingVertical: 15, alignItems: 'center',
    borderWidth: 1, borderColor: theme.danger,
  },
  deleteBtnText: { color: theme.danger, fontSize: 15, fontWeight: '700' },
  pendingSection: { marginTop: 32, borderTopWidth: 1, borderTopColor: theme.border, paddingTop: 20 },
  pendingTitle: { fontSize: 15, fontWeight: '700', color: theme.white },
  pendingHint: { fontSize: 12, color: theme.textSec, marginTop: 2 },
  pendingCard: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    backgroundColor: theme.surface, borderRadius: 12, borderWidth: 1,
    borderColor: theme.border, padding: 10,
  },
  pendingIconWrap: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  pendingDesc: { fontSize: 13, fontWeight: '700', color: theme.white },
  pendingAmount: { fontSize: 12, fontWeight: '700', marginTop: 2 },
  pendingRejectBtn: {
    paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8,
    borderWidth: 1, borderColor: theme.border,
  },
  pendingRejectText: { fontSize: 12, fontWeight: '700', color: theme.textSec },
  pendingApproveBtn: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8, backgroundColor: theme.gold },
  pendingApproveText: { fontSize: 12, fontWeight: '700', color: theme.bg },
});
