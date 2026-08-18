// Triage result card (§8.5): urgency level chip + rationale + advice, with a
// "Find a doctor" CTA (suppressed for RED — that path uses EmergencyScreen).
import React from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';

import type { TriageResult } from '@/triage/types';
import type { Lang } from '@/i18n';
import { colors, font } from '@/theme/tokens';
import { urgencyChip, type UrgencyKey } from '@/theme/urgency';

const ADVICE: Record<string, string> = {
  RED: 'Seek emergency care now.',
  YELLOW: 'See a doctor within 24 hours.',
  GREEN: 'Self-care; book a routine visit if it persists.',
  BLUE: 'Self-care and monitor.',
};

export function UrgencyCard({
  result,
  onFindDoctor,
  lang,
}: {
  result: TriageResult;
  onFindDoctor: (specialtyHint: string | null) => void;
  lang: Lang;
}) {
  void lang;
  const chip = urgencyChip[result.level as UrgencyKey] ?? urgencyChip['No triage'];
  return (
    <View style={styles.card}>
      <View style={styles.headRow}>
        <View style={[styles.levelChip, { backgroundColor: chip.bg }]}>
          <Text style={[styles.levelChipText, { color: chip.fg }]}>{result.level}</Text>
        </View>
        <Text style={styles.advice}>{ADVICE[result.level] ?? ''}</Text>
      </View>
      {result.rationale ? <Text style={styles.rationale}>{result.rationale}</Text> : null}
      <Text style={styles.disclaimer}>
        Guidance only, not a diagnosis. Clinical judgement applies.
      </Text>
      {result.level !== 'RED' ? (
        <Pressable style={styles.cta} onPress={() => onFindDoctor(result.specialtyHint ?? null)}>
          <Text style={styles.ctaText}>Find a doctor</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderRadius: 18, padding: 16, marginHorizontal: 16, marginBottom: 12, gap: 10, shadowColor: colors.ink, shadowOpacity: 0.1, shadowOffset: { width: 0, height: 10 }, shadowRadius: 24, elevation: 3 },
  headRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  levelChip: { paddingVertical: 4, paddingHorizontal: 12, borderRadius: 10 },
  levelChipText: { fontSize: 13, fontWeight: '800' },
  advice: { flex: 1, fontFamily: font.heading, fontSize: 14, color: colors.ink },
  rationale: { fontSize: 13.5, color: '#5B6070', lineHeight: 20 },
  disclaimer: { fontSize: 10.5, color: colors.faint },
  cta: { backgroundColor: colors.primary, borderRadius: 12, paddingVertical: 12, alignItems: 'center' },
  ctaText: { color: '#fff', fontWeight: '600', fontSize: 14 },
});
