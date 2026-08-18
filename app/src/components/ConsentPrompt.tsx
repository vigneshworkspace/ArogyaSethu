// Offline on-device AI consent prompt (§9.3). Shown when chat triage opens
// offline with MedGemma downloaded. Accept → load the local model for this
// session; Decline → L1/L2-only. Per-session only (never persisted).
//
// FROSTED CARE: heavy glass over an ink scrim, the consent copy in a <SafetyNote>
// (4px alert bar, never a coloured panel), an ink primary and a glass secondary.
// The two buttons are hand-rolled rather than <InkButton>/<GhostButton> only
// because the primitives take no testID — the styling is theirs, from tokens.

import React from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { t, type Lang } from '@/i18n';
import { colors, sizes, space, type } from '@/theme/tokens';
import { CardTitle, Glass, SafetyNote } from '@/components/frosted';

interface Props {
  visible: boolean;
  onAccept: () => void;
  onDecline: () => void;
  lang: Lang;
}

export function ConsentPrompt({ visible, onAccept, onDecline, lang }: Props) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onDecline}>
      <View style={styles.backdrop}>
        <Glass level="heavy" padding={space.glass} style={styles.card}>
          <CardTitle style={styles.title}>{t(lang, 'consent.title')}</CardTitle>
          <SafetyNote>{t(lang, 'consent.body')}</SafetyNote>
          <Pressable
            testID="consent-accept"
            accessibilityRole="button"
            accessibilityLabel={t(lang, 'consent.accept')}
            onPress={onAccept}
            style={({ pressed }) => [
              styles.btn,
              styles.accept,
              { backgroundColor: pressed ? colors.primaryMid : colors.ink },
            ]}>
            <Text style={[styles.btnText, styles.acceptText]}>{t(lang, 'consent.accept')}</Text>
          </Pressable>
          <Pressable
            testID="consent-decline"
            accessibilityRole="button"
            accessibilityLabel={t(lang, 'consent.decline')}
            onPress={onDecline}
            style={({ pressed }) => [
              styles.btn,
              styles.decline,
              { backgroundColor: pressed ? 'rgba(255,255,255,0.78)' : 'rgba(255,255,255,0.6)' },
            ]}>
            <Text style={[styles.btnText, styles.declineText]}>{t(lang, 'consent.decline')}</Text>
          </Pressable>
        </Glass>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(29,26,40,0.38)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  card: { width: '100%', maxWidth: 420 },
  title: { marginBottom: 12 },
  btn: {
    height: sizes.buttonHeight,
    borderRadius: sizes.buttonRadius,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 10,
  },
  btnText: { ...type.button },
  accept: { marginTop: 16 },
  acceptText: { color: '#fff' },
  decline: { borderWidth: 1, borderColor: colors.rimBright },
  declineText: { color: colors.ink },
});
