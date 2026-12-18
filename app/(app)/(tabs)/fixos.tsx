import React, { useCallback } from 'react';
import { View, Text, ScrollView, ActivityIndicator, StyleSheet, TouchableOpacity } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../../src/context/AuthContext';
import { usePrivacy } from '../../../src/context/PrivacyContext';
import { useRecurring } from '../../../src/hooks/useRecurring';
import { useCategories } from '../../../src/hooks/useBudget';
import { theme, formatMoney } from '../../../src/theme';
import { categoryLabel } from '../../../src/i18n';
import { CategoryIcon } from '../../../src/components/CategoryIcon';
import { SwipeableRow } from '../../../src/components/SwipeableRow';

export default function FixosScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const { user } = useAuth();
  const { hidden } = usePrivacy();
  const insets = useSafeAreaInsets();
  const userId = user!.id;

  const { recurring, loading, deleteRecurring, refresh } = useRecurring(userId);
  const { categories } = useCategories(userId);

  useFocusEffect(useCallback(() => { refresh(); }, [refresh]));

  const catBySlug = new Map(categories.map(c => [c.slug, c]));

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
        <Text style={s.title}>{t('recurring.title')}</Text>
      </View>

      {recurring.length === 0 ? (
        <View style={s.emptyBox}>
          <Text style={s.emptyTitle}>{t('recurring.emptyState')}</Text>
          <Text style={s.emptyHint}>{t('recurring.emptyHint')}</Text>
        </View>
      ) : (
        <View style={{ gap: 10, paddingHorizontal: 16 }}>
          {recurring.map(rule => {
            const cat = catBySlug.get(rule.cat_id);
            return (
              <SwipeableRow key={rule.id} onDelete={() => deleteRecurring(rule.id)}>
                <TouchableOpacity
                  style={s.card}
                  activeOpacity={0.7}
                  onPress={() => router.push({
                    pathname: '/(app)/adicionar-fixo',
                    params: { recurring: JSON.stringify(rule) },
                  })}
                >
                  <View style={[s.iconWrap, { backgroundColor: cat?.bg ?? '#233150' }]}>
                    <CategoryIcon slug={cat?.slug ?? 'other'} iconKey={cat?.icon} size={18} color={cat?.color ?? theme.textSec} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={s.desc}>{rule.description}</Text>
                    <Text style={s.meta}>
                      {cat ? categoryLabel(t, cat) : rule.cat_id} · {t(`recurring.frequency${rule.frequency.charAt(0).toUpperCase()}${rule.frequency.slice(1)}`)}
                    </Text>
                  </View>
                  <Text style={[s.amount, { color: rule.type === 'income' ? theme.income : theme.expense }]}>
                    {rule.type === 'income' ? '+' : '-'}{hidden ? `${rule.currency} ••••••` : formatMoney(rule.amount, rule.currency)}
                    <Text style={s.freqSuffix}>{t(`recurring.per${rule.frequency === 'monthly' ? 'Month' : rule.frequency === 'quarterly' ? 'Quarter' : 'Year'}`)}</Text>
                  </Text>
                </TouchableOpacity>
              </SwipeableRow>
            );
          })}
        </View>
      )}

      <TouchableOpacity style={s.addBtn} onPress={() => router.push('/(app)/adicionar-fixo')}>
        <Text style={s.addBtnText}>{t('recurring.addButton')}</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.bg },
  scroll: { flex: 1, backgroundColor: theme.bg },
  header: { padding: 20, paddingBottom: 12 },
  title: { fontSize: 28, fontWeight: '800', color: theme.white, letterSpacing: -0.5 },
  emptyBox: {
    marginHorizontal: 16, padding: 24, backgroundColor: theme.surface,
    borderRadius: 14, borderWidth: 1, borderColor: theme.border, alignItems: 'center', gap: 6,
  },
  emptyTitle: { color: theme.white, fontSize: 14, fontWeight: '700', textAlign: 'center' },
  emptyHint: { color: theme.textSec, fontSize: 12, textAlign: 'center' },
  card: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    backgroundColor: theme.surface, borderRadius: 14, borderWidth: 1,
    borderColor: theme.border, padding: 12,
  },
  iconWrap: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  desc: { fontSize: 14, fontWeight: '700', color: theme.white },
  meta: { fontSize: 12, color: theme.textSec, marginTop: 2 },
  amount: { fontSize: 14, fontWeight: '800' },
  freqSuffix: { fontSize: 11, fontWeight: '600', color: theme.textSec },
  addBtn: { marginHorizontal: 16, marginTop: 14, alignItems: 'center', paddingVertical: 10 },
  addBtnText: { color: theme.gold, fontSize: 14, fontWeight: '700' },
});
