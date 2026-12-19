import React, { useState } from 'react';
import { View, Text, StyleSheet, LayoutChangeEvent, ScrollView } from 'react-native';
import { theme } from '../theme';

export interface LineChartPoint {
  label: string;
  value: number;
}

export interface LineChartSeries {
  label: string;
  color: string;
  /** One value per label — same length and order as the chart's `labels`.
   *  Use `null` for a label where this series has no data (e.g. a forecast
   *  series over the history portion of a combined chart): no dot is drawn
   *  there, and no segment is drawn to/from a null neighbor. */
  values: (number | null)[];
}

interface LineChartProps {
  /** Shared x-axis labels. */
  labels: string[];
  /** One or more series plotted on the same shared y-axis scale. */
  series: LineChartSeries[];
  height?: number;
  dotBorderColor?: string;
  formatValue?: (v: number) => string;
  /** If true, the chart scrolls horizontally instead of squeezing all points in. */
  scrollable?: boolean;
  minPointSpacing?: number;
  axisLabelColor?: string;
  gridColor?: string;
  /** Index of a label to mark with a vertical reference line (e.g. "today"),
   *  separating a historical portion of the chart from a forecast portion. */
  markerIndex?: number;
  markerLabel?: string;
  markerColor?: string;
}

const DOT_RADIUS = 4;
const LINE_THICKNESS = 2;
const Y_AXIS_WIDTH = 42;

/** Picks a "nice" step size (1, 2, 2.5, 5 × 10^n) for axis gridlines. */
function niceStep(roughStep: number): number {
  if (roughStep <= 0) return 1;
  const exp = Math.floor(Math.log10(roughStep));
  const base = roughStep / Math.pow(10, exp);
  let niceBase: number;
  if (base <= 1) niceBase = 1;
  else if (base <= 2) niceBase = 2;
  else if (base <= 5) niceBase = 5;
  else niceBase = 10;
  return niceBase * Math.pow(10, exp);
}

function formatCompact(v: number): string {
  const abs = Math.abs(v);
  if (abs >= 1000) return `${Math.round(v / 1000)}k`;
  return String(Math.round(v));
}

/** A single-series convenience wrapper — builds `labels`/`series` from a
 *  flat list of {label, value} points, for callers with just one line. */
export function toSingleSeries(data: LineChartPoint[], color: string, label = ''): { labels: string[]; series: LineChartSeries[] } {
  return {
    labels: data.map(d => d.label),
    series: [{ label, color, values: data.map(d => d.value) }],
  };
}

export function LineChart({
  labels,
  series,
  height = 180,
  dotBorderColor = theme.white,
  formatValue,
  scrollable = false,
  minPointSpacing = 44,
  axisLabelColor = theme.textTer,
  gridColor = 'rgba(0,0,0,0.08)',
  markerIndex,
  markerLabel,
  markerColor = theme.textTer,
}: LineChartProps) {
  const [measuredWidth, setMeasuredWidth] = useState(0);

  const onLayout = (e: LayoutChangeEvent) => {
    setMeasuredWidth(e.nativeEvent.layout.width);
  };

  if (labels.length === 0 || series.length === 0) return null;

  const plotAreaWidth = Math.max(0, measuredWidth - Y_AXIS_WIDTH);
  const contentWidth = scrollable
    ? Math.max(plotAreaWidth, labels.length * minPointSpacing)
    : plotAreaWidth;

  const chartH = height;
  const padding = 16;

  const allValues = series.flatMap(s => s.values).filter((v): v is number => v !== null);
  const rawMax = Math.max(...allValues, 0);
  const rawMin = Math.min(...allValues, 0);
  const step = niceStep((rawMax - Math.min(0, rawMin)) / 4);
  const axisMax = Math.ceil(rawMax / step) * step || step;
  const gridValues = [0, 1, 2, 3, 4].map(i => (axisMax / 4) * i).reverse();

  const xFor = (i: number) => labels.length === 1
    ? contentWidth / 2
    : padding + (i / (labels.length - 1)) * (contentWidth - padding * 2);
  const yFor = (v: number) => chartH - padding - (v / (axisMax || 1)) * (chartH - padding * 2);

  const seriesPoints = series.map(s => ({
    ...s,
    points: s.values.map((v, i) => (v === null ? null : { x: xFor(i), y: yFor(v), value: v })),
  }));

  const labelStep = Math.max(1, Math.ceil(labels.length / 8));

  const plot = (
    <View style={{ width: contentWidth || '100%' }}>
      <View style={{ width: contentWidth || '100%', height: chartH }}>
        {/* Gridlines */}
        {gridValues.map((v, i) => {
          const y = yFor(v);
          return (
            <View
              key={`grid-${i}`}
              style={{
                position: 'absolute', left: 0, top: y, width: contentWidth,
                height: StyleSheet.hairlineWidth, backgroundColor: gridColor,
              }}
            />
          );
        })}

        {/* "Today" / history-vs-forecast reference line */}
        {markerIndex !== undefined && markerIndex >= 0 && markerIndex < labels.length && (
          <>
            <View
              style={{
                position: 'absolute', left: xFor(markerIndex), top: 0,
                width: StyleSheet.hairlineWidth * 2, height: chartH,
                backgroundColor: markerColor, opacity: 0.5,
              }}
            />
            {markerLabel && (
              <View style={{ position: 'absolute', left: xFor(markerIndex) + 4, top: 2 }}>
                <Text style={[s.markerLabel, { color: markerColor }]}>{markerLabel}</Text>
              </View>
            )}
          </>
        )}

        {seriesPoints.map(s => s.points.slice(1).map((p2, i) => {
          const p1 = s.points[i];
          if (p1 === null || p2 === null) return null;
          const dx = p2.x - p1.x;
          const dy = p2.y - p1.y;
          const dist = Math.sqrt(dx * dx + dy * dy);
          const angle = Math.atan2(dy, dx) * (180 / Math.PI);
          const midX = (p1.x + p2.x) / 2;
          const midY = (p1.y + p2.y) / 2;
          return (
            <View
              key={`${s.label}-seg-${i}`}
              style={{
                position: 'absolute',
                left: midX - dist / 2,
                top: midY - LINE_THICKNESS / 2,
                width: dist,
                height: LINE_THICKNESS,
                backgroundColor: s.color,
                borderRadius: LINE_THICKNESS / 2,
                transform: [{ rotate: `${angle}deg` }],
              }}
            />
          );
        }))}

        {seriesPoints.map(s => s.points.map((p, i) => p === null ? null : (
          <View
            key={`${s.label}-dot-${i}`}
            style={{
              position: 'absolute',
              left: p.x - DOT_RADIUS,
              top: p.y - DOT_RADIUS,
              width: DOT_RADIUS * 2,
              height: DOT_RADIUS * 2,
              borderRadius: DOT_RADIUS,
              backgroundColor: s.color,
              borderWidth: 2,
              borderColor: dotBorderColor,
            }}
          />
        )))}
      </View>

      <View style={{ width: contentWidth || '100%', height: 18 }}>
        {labels.map((label, i) => (
          <View key={`lbl-${i}`} style={{ position: 'absolute', left: xFor(i) - 20, width: 40, alignItems: 'center' }}>
            {i % labelStep === 0 && (
              <Text style={[s.axisLabel, { color: axisLabelColor }]} numberOfLines={1}>{label}</Text>
            )}
          </View>
        ))}
      </View>
    </View>
  );

  return (
    <View>
      {series.length > 1 && (
        <View style={s.legendRow}>
          {series.map(s2 => (
            <View key={s2.label} style={s.legendItem}>
              <View style={[s.legendDot, { backgroundColor: s2.color }]} />
              <Text style={[s.legendText, { color: axisLabelColor }]}>{s2.label}</Text>
            </View>
          ))}
        </View>
      )}
      <View onLayout={onLayout} style={{ flexDirection: 'row' }}>
        {/* Y axis labels */}
        <View style={{ width: Y_AXIS_WIDTH, height: chartH }}>
          {gridValues.map((v, i) => {
            const y = yFor(v);
            return (
              <Text
                key={`ylbl-${i}`}
                style={[s.yAxisLabel, { color: axisLabelColor, top: y - 6 }]}
              >
                {formatValue ? formatValue(v) : formatCompact(v)}
              </Text>
            );
          })}
        </View>

        {measuredWidth > 0 && (
          scrollable ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              {plot}
            </ScrollView>
          ) : (
            plot
          )
        )}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  axisLabel: { fontSize: 9, marginTop: 4 },
  yAxisLabel: { position: 'absolute', fontSize: 10, fontWeight: '600', right: 8 },
  legendRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 10, paddingLeft: Y_AXIS_WIDTH },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  legendDot: { width: 8, height: 8, borderRadius: 4 },
  legendText: { fontSize: 11, fontWeight: '600' },
  markerLabel: { fontSize: 9, fontWeight: '700' },
});
