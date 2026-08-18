// "DEMO MODE — model not installed" badge (§17.4). Rendered on any card whose
// result carries `stub: true`, so a stub result can never be mistaken for a real
// one.
//
// FROSTED CARE: a <SafetyNote> — glass with a 4px alert bar. Not a high-contrast
// amber pill, and no warning glyph: the bar is the signal.

import React from 'react';
import { StyleSheet, View } from 'react-native';

import { t, type Lang } from '@/i18n';
import { SafetyNote } from '@/components/frosted';

interface Props {
  lang?: Lang;
}

export function DemoBadge({ lang = 'en' }: Props) {
  return (
    // The wrapper only carries the test hook — <SafetyNote> takes no testID.
    <View testID="demo-badge" style={styles.wrap}>
      <SafetyNote>{t(lang, 'demoBadge')}</SafetyNote>
    </View>
  );
}

const styles = StyleSheet.create({
  // Stays compact when it sits inside a row (e.g. the model-slot row).
  wrap: { alignSelf: 'flex-start', flexShrink: 1 },
});
