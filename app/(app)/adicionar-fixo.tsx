import React, { useState, useMemo } from 'react';
import {
  View, Text, ScrollView, StyleSheet, TextInput,
  TouchableOpacity, KeyboardAvoidingView, Platform, Alert, Switch,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../src/context/AuthContext';
import { useCurrency } from '../../src/context/CurrencyContext';
import { useRecurring } from '../../src/hooks/useRecurring';
import { useCategories } from '../../src/hooks/useBudget';
import { theme } from '../../src/theme';
import { categoryLabel } from '../../src/i18n';
import { CURRENCY_BY_CODE } from '../../src/constants/currencies';
import { DatePickerField } from '../../src/components/DatePickerField';
import { CategoryIcon } from '../../src/components/CategoryIcon';
import { AddCategoryModal } from '../../src/components/AddCategoryModal';
import { CurrencyPickerModal } from '../../src/components/CurrencyPickerModal';
import type { RecurringFrequency, RecurringTransaction } from '../../src/types';

function todayISO(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

const FREQUENCIES: RecurringFrequency[] = ['monthly', 'quarterly', 'yearly'];

export default function AdicionarFixoScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const userId = user!.id;
  const { displayCurrency } = useCurrency();

  const { recurring: recurringParam } = useLocalSearchParams<{ recurring?: string }>();
  const editingRule: RecurringTransaction | null = useMemo(() => {
    if (!recurringParam) return null;
    try { return JSON.parse(recurringParam) as RecurringTransaction; } catch { return null; }
  }, [recurringParam]);
  const isEditing = !!editingRule;

  const { categories, addCategory } = useCategories(userId);
  const [addingCategory, setAddingCategory] = useState(false);
  const { addRecurring, updateRecurring, deleteRecurring } = useRecurring(userId);

  const [type, setType] = useState<'expense' | 'income'>(editingRule?.type ?? 'expense');
  const [description, setDescription] = useState(editingRule?.description ?? '');
  const [amount, setAmount] = useState(editingRule ? String(editingRule.amount) : '');
  const [currency, setCurrency] = useState(editingRule?.currency ?? displayCurrency);
  const [pickingCurrency, setPickingCurrency] = useState(false);
  const [catId, setCatId] = useState<string | null>(editingRule?.cat_id ?? null);
  const [frequency, setFrequency] = useState<RecurringFrequency>(editingRule?.frequency ?? 'monthly');
  const [startDate, setStartDate] = useState(editingRule?.start_date ?? todayISO());
  const [hasEndDate, setHasEndDate] = useState(!!editingRule?.end_date);
  const [endDate, setEndDate] = useState(editingRule?.end_date ?? todayISO());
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

    const payload = {
      description: description.trim(),
      amount: parseFloat(amount.replace(',', '.')),
      currency,
      cat_id: catId!,
      type,
      frequency,
      start_date: startDate,
      end_date: hasEndDate ? endDate : null,
    };

    const result = isEditing
      ? await updateRecurring(editingRule!.id, payload)
      : await addRecurring(payload);

    setSaving(false);

    if (result.ok) {
      router.back();
    } else {
      Alert.alert(t('common.error'), result.error);
    }
  };

  const handleDelete = () => {
    if (!editingRule) return;
    Alert.alert(
      t('recurring.deleteTitle'),
      t('recurring.deleteConfirm', { description: editingRule.description }),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('recurring.delete'),
          style: 'destructive',
          onPress: async () => {
            setDeleting(true);
            const result = await deleteRecurring(editingRule.id);
            setDeleting(false);
            if (result.ok) router.back();
            else Alert.alert(t('common.error'), result.error);
          },
        },
      ]
    );
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        style={s.scroll}
        contentContainerStyle={{ padding: 20, paddingTop: insets.top + 16, paddingBottom: 60 }}
      >
        <View style={s.headerRow}>
          <Text style={s.title}>{isEditing ? t('recurring.editTitle') : t('recurring.newTitle')}</Text>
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

        <Text style={s.label}>{t('recurring.frequency')}</Text>
        <View style={s.freqRow}>
          {FREQUENCIES.map(f => (
            <TouchableOpacity
              key={f}
              style={[s.freqBtn, frequency === f && s.freqBtnActive]}
              onPress={() => setFrequency(f)}
            >
              <Text style={[s.freqBtnText, frequency === f && s.freqBtnTextActive]}>
                {t(`recurring.frequency${f.charAt(0).toUpperCase()}${f.slice(1)}`)}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        <Text style={s.label}>{t('recurring.startDate')}</Text>
        <DatePickerField value={startDate} onChange={setStartDate} />

        <View style={s.endDateRow}>
          <Text style={s.label}>{hasEndDate ? t('recurring.endDate') : t('recurring.noEndDate')}</Text>
          <Switch
            value={hasEndDate}
            onValueChange={setHasEndDate}
            trackColor={{ false: theme.border, true: theme.goldSoft }}
            thumbColor={hasEndDate ? theme.gold : undefined}
          />
        </View>
        {hasEndDate && <DatePickerField value={endDate} onChange={setEndDate} />}

        <Text style={s.label}>{t('addTransaction.category')}</Text>
        <View style={s.catGrid}>
          {filteredCategories.map(cat => (
            <TouchableOpacity
              key={cat.id}
              style={[s.catChip, catId === cat.slug && s.catChipActive]}
              onPress={() => setCatId(cat.slug)}
            >
              <CategoryIcon slug={cat.slug} iconKey={cat.icon} size={16} color={catId === cat.slug ? theme.gold : cat.color} />
              <Text style={[s.catChipLabel, catId === cat.slug && s.catChipLabelActive]} numberOfLines={1}>
                {categoryLabel(t, cat)}
              </Text>
            </TouchableOpacity>
          ))}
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
          <Text style={s.saveBtnText}>{saving ? t('addTransaction.saving') : t('recurring.save')}</Text>
        </TouchableOpacity>

        {isEditing && (
          <TouchableOpacity
            style={[s.deleteBtn, deleting && { opacity: 0.5 }]}
            onPress={handleDelete}
            disabled={deleting}
          >
            <Text style={s.deleteBtnText}>{deleting ? t('addTransaction.deleting') : t('recurring.delete')}</Text>
          </TouchableOpacity>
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
  freqRow: { flexDirection: 'row', gap: 8 },
  freqBtn: {
    flex: 1, paddingVertical: 10, borderRadius: 10, alignItems: 'center',
    backgroundColor: theme.surface, borderWidth: 1, borderColor: theme.border,
  },
  freqBtnActive: { borderColor: theme.gold, backgroundColor: theme.goldSoft },
  freqBtnText: { fontSize: 13, fontWeight: '600', color: theme.textSec },
  freqBtnTextActive: { color: theme.gold },
  endDateRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 14 },
  catGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  catChip: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    paddingHorizontal: 12, paddingVertical: 9, borderRadius: 10,
    borderWidth: 1, borderColor: theme.border, backgroundColor: theme.surface, maxWidth: 160,
  },
  catChipActive: { borderColor: theme.gold, backgroundColor: theme.goldSoft },
  catChipLabel: { fontSize: 13, fontWeight: '600', color: theme.textSec },
  catChipLabelActive: { color: theme.white },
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
});
