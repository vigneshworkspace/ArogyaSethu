// Horizontal confidence bars for a model's probability map (§ x-ray / cough
// result cards). Sorted descending, each labelled with a percentage. Reused by
// both (doctor)/xray.tsx (probabilities) and (patient)/cough.tsx (riskIndicators).
//
// FROSTED CARE: a 3px 10%-ink track with an accent fill — the same track/fill
// pairing as <ProgressRing> and the metric block. One accent, never a
// multi-colour bar palette.

import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { colors, font } from '@/theme/tokens';

interface Props {
  probabilities: Record<string, number>;
  color?: string;
}

export function ProbabilityBars({ probabilities, color = colors.accent }: Props) {
  const entries = useMemo(
    () =>
      Object.entries(probabilities).sort((a, b) => b[1] - a[1]),
    [probabilities],
  );

  return (
    <View style={styles.wrap}>
      {entries.map(([label, value]) => {
        const raw = Number.isFinite(value) ? value : 0;
        const pct = Math.max(0, Math.min(100, Math.round(raw * 100)));
        return (
          <View key={label} style={styles.row}>
            <Text style={styles.label} numberOfLines={1}>
              {label}
            </Text>
            <View style={styles.track}>
              <View style={[styles.fill, { width: `${pct}%`, backgroundColor: color }]} />
            </View>
            <Text style={styles.pct}>{pct}%</Text>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  label: {
    width: 96,
    fontFamily: font.body,
    fontSize: 12.5,
    color: colors.ink,
    textTransform: 'capitalize',
  },
  track: {
    flex: 1,
    height: 3,
    borderRadius: 999,
    backgroundColor: 'rgba(29,26,40,0.1)',
    overflow: 'hidden',
  },
  fill: { height: 3, borderRadius: 999 },
  pct: {
    width: 40,
    textAlign: 'right',
    fontFamily: font.heading,
    fontSize: 13,
    color: colors.ink,
  },
});
