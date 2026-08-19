// RED emergency overlay (§8.5 / §17.6): full-screen alert with a tel: call
// button and NO booking CTA. Shown as a modal when triage concludes RED.
//
// Every visible string resolves through t(lang, …) — the level word, the §6 RED
// advice, the reason, the call button and the dismiss. This is the highest-stakes
// screen in the product and most of its users do not read English; it took a
// `lang` prop and discarded it before.
//
// FROSTED CARE: heavy glass over an ink scrim, mirroring <ConsentPrompt>. The
// reason sits in a <SafetyNote> whose 4px alert bar IS the urgency signal — the
// design has no red panels and no red buttons, so the call action is ink.
//
// The dialer is not guaranteed to exist (tablets, emulators, locked-down MDM
// builds). Linking.openURL used to reject unhandled, leaving the most important
// button in the app silently doing nothing; a failure now surfaces the number to
// dial by hand and the button stays available for a retry.
import React, { useState } from 'react';
import { Linking, Modal, StyleSheet, View } from 'react-native';

import type { TriageResult } from '@/triage/types';
import { t, type Lang } from '@/i18n';
import { ENV } from '@/config/env';
import { space } from '@/theme/tokens';
import { chipFor } from '@/theme/urgency';
import { CardTitle, Chip, GhostButton, Glass, InkButton, Meta, SafetyNote } from '@/components/frosted';

export function EmergencyScreen({
  result,
  visible,
  lang,
  onDismiss,
}: {
  result: TriageResult;
  visible: boolean;
  lang: Lang;
  onDismiss: () => void;
}) {
  const emergencyNumber = ENV.EMERGENCY_NUMBER ?? '112';
  const [dialFailed, setDialFailed] = useState(false);
  const chip = chipFor('RED');
  // Doubles as the manual-dial instruction when the dialer cannot be opened —
  // it already reads "Call 112" / "112 पर कॉल करें" in every language.
  const callLabel = t(lang, 'triage.callEmergency', { number: emergencyNumber });

  const call = () => {
    setDialFailed(false);
    Linking.openURL(`tel:${emergencyNumber}`).catch(() => setDialFailed(true));
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onDismiss}>
      <View style={styles.backdrop}>
        <Glass level="heavy" padding={space.glass} style={styles.card}>
          <View style={styles.body}>
            <Chip
              style={[styles.badge, { backgroundColor: chip.bg }]}
              textStyle={[styles.badgeText, { color: chip.fg }]}>
              {t(lang, 'triage.levelWord.RED')}
            </Chip>
            <CardTitle style={styles.title}>{t(lang, 'triage.advice.RED')}</CardTitle>
            <SafetyNote>{result.rationale || t(lang, 'triage.redRationale')}</SafetyNote>
            <InkButton testID="emergency-call-btn" label={callLabel} onPress={call} />
            {/* No i18n key exists for "the dialer could not be opened", so the
                failure state shows the localized dial instruction rather than
                untranslated English. It is never a silent no-op. */}
            {dialFailed ? <SafetyNote testID="emergency-dial-failed">{callLabel}</SafetyNote> : null}
            <GhostButton label={t(lang, 'triage.imSafeNow')} onPress={onDismiss} />
            <Meta style={styles.disclaimer}>{t(lang, 'triage.disclaimer')}</Meta>
          </View>
        </Glass>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  // Ink at .38, the same scrim <ConsentPrompt> uses.
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(29,26,40,0.38)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  card: { width: '100%', maxWidth: 420 },
  body: { gap: 12 },
  badge: { alignSelf: 'center' },
  // Caps for the Latin scripts; a no-op on Devanagari, Tamil, Odia and the rest.
  badgeText: { textTransform: 'uppercase', letterSpacing: 0.5 },
  title: { textAlign: 'center' },
  disclaimer: { textAlign: 'center' },
});
