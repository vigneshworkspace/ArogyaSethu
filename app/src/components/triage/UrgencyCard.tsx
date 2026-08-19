// Triage result card (§8.5): urgency level chip + rationale + advice, with a
// "Find a doctor" CTA (suppressed for RED — that path uses EmergencyScreen).
//
// Every visible string resolves through t(lang, …): the level word, the §6
// advice text, the disclaimer and the CTA. This card is the patient's verdict,
// and 12 of the 13 supported languages are not English — it took a `lang` prop
// and discarded it before, so the verdict was English-only.
//
// FROSTED CARE: soft glass (an analysis block), the disclaimer in a
// <SafetyNote> (4px alert bar — never a red panel), and an ink CTA. The level
// chip keeps its colour from @/theme/urgency, the app-wide single source of
// truth for urgency colour, because RED and YELLOW must stay distinguishable
// and the three frosted chip tones cannot express that.
//
// SAFETY: a stub/fallback verdict renders <DemoBadge/>. The admin triage log
// already flags the same `usedStub`; the patient reading the verdict needs it
// more than the admin does.
//
// The card carries its own horizontal margin: app/(patient)/triage.tsx and
// app/(patient)/voice.tsx both align their wrappers to it, so it must not move
// into the callers.
import React from 'react';
import { StyleSheet, View } from 'react-native';

import type { TriageResult } from '@/triage/types';
import { t, type Lang } from '@/i18n';
import { space } from '@/theme/tokens';
import { chipFor } from '@/theme/urgency';
import { DemoBadge } from '@/components/DemoBadge';
import { BodyText, Chip, Glass, InkButton, Meta, SafetyNote } from '@/components/frosted';

export function UrgencyCard({
  result,
  onFindDoctor,
  lang,
}: {
  result: TriageResult;
  onFindDoctor: (specialtyHint: string | null) => void;
  lang: Lang;
}) {
  const chip = chipFor(result.level);
  return (
    <Glass level="soft" padding={space.glass} style={styles.card}>
      <View style={styles.body}>
        <View style={styles.headRow}>
          <Chip style={{ backgroundColor: chip.bg }} textStyle={{ color: chip.fg }}>
            {t(lang, `triage.levelWord.${result.level}`)}
          </Chip>
          <BodyText medium style={styles.advice}>
            {t(lang, `triage.advice.${result.level}`)}
          </BodyText>
        </View>

        {/* Sits directly under the verdict it qualifies, so a canned result can
            never be read as a real assessment. */}
        {result.usedStub ? <DemoBadge lang={lang} /> : null}

        {result.rationale ? <Meta style={styles.rationale}>{result.rationale}</Meta> : null}
        <SafetyNote>{t(lang, 'triage.disclaimer')}</SafetyNote>

        {result.level !== 'RED' ? (
          <InkButton
            label={t(lang, 'triage.findDoctor')}
            onPress={() => onFindDoctor(result.specialtyHint ?? null)}
          />
        ) : null}
      </View>
    </Glass>
  );
}

const styles = StyleSheet.create({
  card: { marginHorizontal: 16, marginBottom: 12 },
  body: { gap: 12 },
  // flex-start, not centre: the §6 advice strings are full sentences and wrap.
  headRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  advice: { flex: 1 },
  rationale: { lineHeight: 20 },
});
