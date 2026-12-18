import React, { useRef, useEffect, useState, useCallback } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ScrollView, Dimensions, NativeSyntheticEvent, NativeScrollEvent } from 'react-native';
import { useTranslation } from 'react-i18next';
import { theme, getMonthsShort } from '../theme';

interface MonthSelectorProps {
  year: number;
  month: number; // 0-indexed
  onChange: (year: number, month: number) => void;
  /** How many months back from the current month to offer. */
  monthsBack?: number;
}

const ITEM_WIDTH = 56;
const SCREEN_WIDTH = Dimensions.get('window').width;
const TRACK_HORIZONTAL_MARGIN = 24;

function buildMonthList(monthsBack: number): { year: number; month: number }[] {
  const now = new Date();
  const list: { year: number; month: number }[] = [];
  for (let i = monthsBack; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    list.push({ year: d.getFullYear(), month: d.getMonth() });
  }
  return list;
}

export function MonthSelector({ year, month, onChange, monthsBack = 24 }: MonthSelectorProps) {
  useTranslation(); // re-render this component when the language changes
  const monthsShort = getMonthsShort();
  const scrollRef = useRef<ScrollView>(null);
  const months = useRef(buildMonthList(monthsBack)).current;

  const selectedIndex = months.findIndex(m => m.year === year && m.month === month);

  const [contentWidth, setContentWidth] = useState(0);
  const [viewportWidth, setViewportWidth] = useState(SCREEN_WIDTH);
  const [scrollX, setScrollX] = useState(0);

  useEffect(() => {
    if (selectedIndex < 0) return;
    // Center the selected pill in the visible strip.
    const x = Math.max(0, selectedIndex * ITEM_WIDTH - SCREEN_WIDTH / 2 + ITEM_WIDTH / 2);
    // Defer to next tick so the ScrollView has laid out.
    const t = setTimeout(() => {
      scrollRef.current?.scrollTo({ x, animated: false });
    }, 0);
    return () => clearTimeout(t);
    // Only re-center on mount — after that, the user's own scroll takes over.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleScroll = useCallback((e: NativeSyntheticEvent<NativeScrollEvent>) => {
    setScrollX(e.nativeEvent.contentOffset.x);
  }, []);

  const trackWidth = Math.max(0, viewportWidth - TRACK_HORIZONTAL_MARGIN * 2);
  const canScroll = contentWidth > viewportWidth;
  const thumbWidth = canScroll
    ? Math.max(24, trackWidth * (viewportWidth / contentWidth))
    : trackWidth;
  const maxScrollX = Math.max(1, contentWidth - viewportWidth);
  const maxThumbOffset = Math.max(0, trackWidth - thumbWidth);
  const thumbOffset = canScroll
    ? Math.min(maxThumbOffset, (scrollX / maxScrollX) * maxThumbOffset)
    : 0;

  return (
    <View>
      <ScrollView
        ref={scrollRef}
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={s.content}
        onScroll={handleScroll}
        scrollEventThrottle={16}
        onContentSizeChange={(w) => setContentWidth(w)}
        onLayout={(e) => setViewportWidth(e.nativeEvent.layout.width)}
      >
        {months.map(m => {
          const isSelected = m.year === year && m.month === month;
          return (
            <TouchableOpacity
              key={`${m.year}-${m.month}`}
              style={s.pill}
              onPress={() => onChange(m.year, m.month)}
            >
              <Text style={[s.pillText, isSelected && s.pillTextSelected]}>
                {monthsShort[m.month]}/{String(m.year).slice(2)}
              </Text>
              <View style={[s.underline, isSelected && s.underlineSelected]} />
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {canScroll && (
        <View style={s.trackWrap}>
          <View style={[s.track, { width: trackWidth }]}>
            <View style={[s.thumb, { width: thumbWidth, left: thumbOffset }]} />
          </View>
        </View>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  content: { paddingHorizontal: 8, alignItems: 'center' },
  pill: {
    width: ITEM_WIDTH, paddingVertical: 6,
    alignItems: 'center', justifyContent: 'center',
  },
  pillText: { fontSize: 13, fontWeight: '500', color: theme.textSec },
  pillTextSelected: { color: theme.gold, fontWeight: '700' },
  underline: { marginTop: 4, height: 2, width: 16, borderRadius: 1, backgroundColor: 'transparent' },
  underlineSelected: { backgroundColor: theme.gold },
  trackWrap: { alignItems: 'center', marginTop: 4 },
  track: {
    height: 2, borderRadius: 1,
    backgroundColor: 'rgba(255,255,255,0.08)',
    overflow: 'hidden',
  },
  thumb: {
    position: 'absolute', top: 0, height: 2, borderRadius: 1,
    backgroundColor: 'rgba(255,255,255,0.22)',
  },
});
