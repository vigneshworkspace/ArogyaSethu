// Persistent "guidance, not diagnosis" banner (§17.3). Rendered on every AI
// result surface (triage card, x-ray, cough) so a result is never mistaken for
// a clinical diagnosis.
//
// FROSTED CARE: a <SafetyNote> — glass with a 4px alert bar. This is the single
// treatment for every warning, disclaimer and urgent result in the app.

import React from 'react';
import { StyleSheet, Text } from 'react-native';

import { t, type Lang } from '@/i18n';
import { SafetyNote } from '@/components/frosted';

interface Props {
  lang?: Lang;
}

export function AiDisclaimer({ lang = 'en' }: Props) {
  return (
    <SafetyNote style={styles.wrap}>
      {/* Nested <Text> inherits the note's type; it only carries the test hook. */}
      <Text testID="ai-disclaimer">{t(lang, 'disclaimer.ai')}</Text>
    </SafetyNote>
  );
}

const styles = StyleSheet.create({
  wrap: { marginTop: 12 },
});
