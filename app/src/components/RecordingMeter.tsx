// Recording level meter (§7 cough screen). A row of waveform-style bars driven
// by the 0..1 `level` the cough screen derives from expo-av metering via
// meterToLevel().
//
// FROSTED CARE: the level reads in `colors.accent` on a 10%-ink rest track —
// never red or green, and never a second saturated colour on the screen.

import React from 'react';
import { StyleSheet, View } from 'react-native';

import { colors } from '@/theme/tokens';

const BAR_COUNT = 24;
const MIN_DBFS = -60; // expo-av metering floor we treat as silence
const REST = 'rgba(29,26,40,0.1)';

/**
 * Map expo-av metering (dBFS, roughly -160..0) to a 0..1 level. Undefined/NaN
 * (metering unsupported on a platform) → 0 so the meter simply stays flat.
 */
export function meterToLevel(metering: number | undefined | null): number {
  if (metering === undefined || metering === null || !Number.isFinite(metering)) return 0;
  if (metering <= MIN_DBFS) return 0;
  if (metering >= 0) return 1;
  return (metering - MIN_DBFS) / (0 - MIN_DBFS);
}

interface Props {
  level: number; // 0..1
  bars?: number;
}

export function RecordingMeter({ level, bars = BAR_COUNT }: Props) {
  const clamped = Math.max(0, Math.min(1, Number.isFinite(level) ? level : 0));
  const active = Math.round(clamped * bars);
  const mid = (bars - 1) / 2;

  return (
    <View testID="recording-meter" style={styles.row}>
      {Array.from({ length: bars }).map((_, i) => {
        const on = i < active;
        const dist = mid === 0 ? 0 : Math.abs(i - mid) / mid; // 0 at center, 1 at edges
        const height = 6 + (1 - dist) * 26;
        return (
          <View
            key={i}
            style={[
              styles.bar,
              {
                height,
                backgroundColor: on ? colors.accent : REST,
              },
            ]}
          />
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    height: 36,
  },
  bar: {
    width: 3,
    borderRadius: 999,
  },
});
