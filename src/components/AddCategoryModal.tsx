import React, { useState } from 'react';
import {
  Modal, View, Text, TextInput, TouchableOpacity, ScrollView,
  StyleSheet, Alert, KeyboardAvoidingView, Platform,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import { theme } from '../theme';
import { CategoryIcon, ICON_OPTIONS } from './CategoryIcon';
import { CATEGORY_COLOR_OPTIONS } from '../constants/categoryColors';
import type { CreateCategoryInput } from '../types';

interface AddCategoryModalProps {
  visible: boolean;
  onClose: () => void;
  /** Which kind of category is being created — matches the tab/filter the
   *  user had open when they tapped "+ new category". */
  type: 'income' | 'expense';
  /** sort_order to give the new category (e.g. current count + 1). */
  nextSortOrder: number;
  onCreate: (input: CreateCategoryInput) => Promise<void>;
}

function slugify(name: string): string {
  const base = name
    .trim()
    .toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '') // strip accents
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 24);
  return `custom_${base || 'cat'}_${Date.now().toString(36)}`;
}

export function AddCategoryModal({ visible, onClose, type, nextSortOrder, onCreate }: AddCategoryModalProps) {
  const { t } = useTranslation();
  const [name, setName] = useState('');
  const [iconKey, setIconKey] = useState(ICON_OPTIONS[0].key);
  const [colorIdx, setColorIdx] = useState(0);
  const [saving, setSaving] = useState(false);

  const reset = () => {
    setName('');
    setIconKey(ICON_OPTIONS[0].key);
    setColorIdx(0);
  };

  const handleClose = () => {
    reset();
    onClose();
  };

  const handleCreate = async () => {
    const trimmed = name.trim();
    if (!trimmed) {
      Alert.alert(t('common.error'), t('addCategory.errorEmptyName'));
      return;
    }
    setSaving(true);
    try {
      const { color, bg } = CATEGORY_COLOR_OPTIONS[colorIdx];
      await onCreate({
        slug: slugify(trimmed),
        label: trimmed,
        icon: iconKey,
        color,
        bg,
        type,
        sort_order: nextSortOrder,
      });
      reset();
      onClose();
    } catch (e) {
      Alert.alert(t('common.error'), t('addCategory.errorSaveMessage'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={handleClose}>
      <KeyboardAvoidingView
        style={s.backdrop}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={s.card}>
          <Text style={s.title}>{t('addCategory.title')}</Text>

          <TextInput
            style={s.input}
            placeholder={t('addCategory.namePlaceholder')}
            placeholderTextColor={theme.textTer}
            value={name}
            onChangeText={setName}
            maxLength={30}
          />

          <Text style={s.sectionLabel}>{t('addCategory.icon')}</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.iconRow}>
            {ICON_OPTIONS.map(opt => {
              const selected = opt.key === iconKey;
              const { color } = CATEGORY_COLOR_OPTIONS[colorIdx];
              return (
                <TouchableOpacity
                  key={opt.key}
                  style={[s.iconSwatch, selected && { borderColor: color }]}
                  onPress={() => setIconKey(opt.key)}
                >
                  <CategoryIcon iconKey={opt.key} size={18} color={selected ? color : theme.textSec} />
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          <Text style={s.sectionLabel}>{t('addCategory.color')}</Text>
          <View style={s.colorRow}>
            {CATEGORY_COLOR_OPTIONS.map((opt, idx) => (
              <TouchableOpacity
                key={opt.color}
                style={[
                  s.colorSwatch,
                  { backgroundColor: opt.color },
                  colorIdx === idx && s.colorSwatchSelected,
                ]}
                onPress={() => setColorIdx(idx)}
              />
            ))}
          </View>

          <View style={s.actions}>
            <TouchableOpacity style={[s.btn, s.btnGhost]} onPress={handleClose} disabled={saving}>
              <Text style={s.btnGhostText}>{t('common.cancel')}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[s.btn, s.btnPrimary]} onPress={handleCreate} disabled={saving}>
              <Text style={s.btnPrimaryText}>{saving ? t('addTransaction.saving') : t('common.save')}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const s = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', padding: 24 },
  card: { backgroundColor: theme.surface, borderRadius: 16, padding: 20, gap: 4 },
  title: { color: theme.text, fontSize: 16, fontWeight: '700', marginBottom: 12 },
  input: {
    backgroundColor: theme.inputBg, color: theme.inputText, borderRadius: 10,
    paddingHorizontal: 14, paddingVertical: 10, fontSize: 15, marginBottom: 16,
  },
  sectionLabel: { color: theme.textSec, fontSize: 12, fontWeight: '600', marginBottom: 8 },
  iconRow: { gap: 8, paddingBottom: 16 },
  iconSwatch: {
    width: 40, height: 40, borderRadius: 20, backgroundColor: theme.bg,
    alignItems: 'center', justifyContent: 'center',
    borderWidth: 1.5, borderColor: 'transparent',
  },
  colorRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 20 },
  colorSwatch: { width: 28, height: 28, borderRadius: 14, borderWidth: 2, borderColor: 'transparent' },
  colorSwatchSelected: { borderColor: theme.text },
  actions: { flexDirection: 'row', gap: 10 },
  btn: { flex: 1, borderRadius: 10, paddingVertical: 12, alignItems: 'center' },
  btnGhost: { backgroundColor: theme.bg },
  btnGhostText: { color: theme.textSec, fontWeight: '600' },
  btnPrimary: { backgroundColor: theme.gold },
  btnPrimaryText: { color: theme.bg, fontWeight: '700' },
});
