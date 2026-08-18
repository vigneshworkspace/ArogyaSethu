// Live offline banner — renders only while the device is offline (§14). Used
// on screens (e.g. doctor home) where online-only actions are unavailable.
//
// FROSTED CARE: a <SafetyNote> — glass with a 4px alert bar. Never an amber bar,
// never a coloured dot.

import React from 'react';
import { StyleSheet } from 'react-native';

import { useIsOnline } from '@/sync/useConnectivity';
import { SafetyNote } from '@/components/frosted';

export function OfflineBanner() {
  const online = useIsOnline();
  if (online) return null;
  return (
    <SafetyNote style={styles.banner}>
      You&apos;re offline — some actions are unavailable until you reconnect.
    </SafetyNote>
  );
}

const styles = StyleSheet.create({
  banner: { marginHorizontal: 16, marginTop: 8, marginBottom: 4 },
});
