import React from 'react';
import { Modal, View, Text, TouchableOpacity, ScrollView, StyleSheet } from 'react-native';
import { theme } from '../theme';
import { CURRENCIES } from '../constants/currencies';

interface CurrencyPickerModalProps {
  visible: boolean;
  value: string;
  onSelect: (code: string) => void;
  onClose: () => void;
  title: string;
}

export function CurrencyPickerModal({ visible, value, onSelect, onClose, title }: CurrencyPickerModalProps) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={s.backdrop}>
        <TouchableOpacity style={StyleSheet.absoluteFill} activeOpacity={1} onPress={onClose} />
        <View style={s.card}>
          <Text style={s.title}>{title}</Text>
          <ScrollView style={{ maxHeight: 360 }}>
            {CURRENCIES.map(c => {
              const selected = c.code === value;
              return (
                <TouchableOpacity
                  key={c.code}
                  style={[s.row, selected && s.rowSelected]}
                  onPress={() => { onSelect(c.code); onClose(); }}
                >
                  <Text style={s.symbol}>{c.symbol}</Text>
                  <View style={{ flex: 1 }}>
                    <Text style={s.code}>{c.code}</Text>
                    <Text style={s.name}>{c.name}</Text>
                  </View>
                  {selected && <Text style={s.check}>✓</Text>}
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', padding: 24 },
  card: { backgroundColor: theme.surface, borderRadius: 16, padding: 16, maxHeight: '70%' },
  title: { color: theme.text, fontSize: 16, fontWeight: '700', marginBottom: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, paddingHorizontal: 4, borderRadius: 8 },
  rowSelected: { backgroundColor: theme.goldSoft },
  symbol: { width: 36, textAlign: 'center', fontSize: 15, fontWeight: '700', color: theme.gold },
  code: { fontSize: 14, fontWeight: '700', color: theme.text },
  name: { fontSize: 12, color: theme.textSec, marginTop: 1 },
  check: { color: theme.gold, fontWeight: '800', fontSize: 15 },
});
