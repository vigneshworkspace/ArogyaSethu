// RED emergency overlay (§8.5 / §17.6): full-screen alert with a tel: call
// button and NO booking CTA. Shown as a modal when triage concludes RED.
import React from 'react';
import { Modal, View, Text, Pressable, StyleSheet, Linking } from 'react-native';

import type { TriageResult } from '@/triage/types';
import type { Lang } from '@/i18n';
import { ENV } from '@/config/env';
import { colors, font } from '@/theme/tokens';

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
  void lang;
  const emergencyNumber = ENV.EMERGENCY_NUMBER ?? '112';
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onDismiss}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <View style={styles.badge}>
            <Text style={styles.badgeText}>EMERGENCY</Text>
          </View>
          <Text style={styles.title}>This may be an emergency</Text>
          <Text style={styles.body}>
            {result.rationale ||
              'Your symptoms may need immediate medical attention. Call emergency services now.'}
          </Text>
          <Pressable
            style={styles.callBtn}
            onPress={() => Linking.openURL(`tel:${emergencyNumber}`)}>
            <Text style={styles.callBtnText}>Call {emergencyNumber}</Text>
          </Pressable>
          <Pressable style={styles.dismiss} onPress={onDismiss}>
            <Text style={styles.dismissText}>Dismiss</Text>
          </Pressable>
          <Text style={styles.disclaimer}>
            AI triage is a decision-support aid, not a diagnosis.
          </Text>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(10,19,48,0.6)', alignItems: 'center', justifyContent: 'center', padding: 28 },
  card: { backgroundColor: colors.surface, borderRadius: 22, padding: 22, width: '100%', maxWidth: 420, gap: 12, alignItems: 'center' },
  badge: { backgroundColor: '#FCE8E8', paddingVertical: 5, paddingHorizontal: 14, borderRadius: 999 },
  badgeText: { color: '#D23B3B', fontWeight: '800', fontSize: 12, letterSpacing: 0.5 },
  title: { fontFamily: font.headingXl, fontSize: 22, color: colors.ink, textAlign: 'center' },
  body: { fontSize: 14, color: '#7A4A48', textAlign: 'center', lineHeight: 21 },
  callBtn: { backgroundColor: '#E5484D', borderRadius: 14, paddingVertical: 15, alignSelf: 'stretch', alignItems: 'center' },
  callBtnText: { color: '#fff', fontWeight: '700', fontSize: 16 },
  dismiss: { paddingVertical: 8 },
  dismissText: { color: colors.muted, fontSize: 14, fontWeight: '600' },
  disclaimer: { fontSize: 10.5, color: colors.faint, textAlign: 'center' },
});
