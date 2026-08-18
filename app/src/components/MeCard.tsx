// "Signed in as" card — renders live GET /api/auth/me/ data on every portal
// home (Stage-1 gate). A non-null clerkId proves auto-provision / email-link
// worked. Handles loading, offline (Retry) and 401 (with a Sign out escape
// hatch) without ever bouncing a valid session to sign-in.
//
// FROSTED CARE: the card is heavy glass with the single avatar treatment. Failure
// states are <SafetyNote>s — a 4px alert bar on glass, never an amber or red panel.
import React from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useClerk } from '@clerk/clerk-expo';
import { useRouter } from 'expo-router';

import { ENV } from '@/config/env';
import { useMe } from '@/api/useMe';
import { colors, space } from '@/theme/tokens';
import {
  Avatar,
  ButtonRow,
  CardTitle,
  Chip,
  GhostButton,
  Glass,
  Hairline,
  InkButton,
  Meta,
  SafetyNote,
  SectionLabel,
} from '@/components/frosted';

const titleCase = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function MeCard() {
  const { me, loading, error, retry } = useMe();
  const { signOut } = ENV.DEMO_BYPASS ? { signOut: async () => {} } : useClerk();
  const router = useRouter();

  const doSignOut = async () => {
    await signOut();
    router.replace('/(auth)/sign-in');
  };

  if (loading) {
    return (
      <Glass level="heavy" padding={space.glass} style={styles.card}>
        <View style={styles.loadingRow}>
          <ActivityIndicator color={colors.ink} />
          <Meta>Loading your profile…</Meta>
        </View>
      </Glass>
    );
  }

  if (error) {
    if (error.offline) {
      return (
        <Glass level="heavy" padding={space.glass} style={styles.card}>
          <SafetyNote>Offline — cannot reach server.</SafetyNote>
          <InkButton label="Retry" onPress={retry} style={styles.retry} />
        </Glass>
      );
    }
    return (
      <Glass level="heavy" padding={space.glass} style={styles.card}>
        <SafetyNote>Could not load profile: {error.detail}</SafetyNote>
        <ButtonRow style={styles.actionsRow}>
          <InkButton label="Retry" onPress={retry} style={styles.flexBtn} />
          <GhostButton label="Sign out" onPress={doSignOut} style={styles.flexBtn} />
        </ButtonRow>
      </Glass>
    );
  }

  if (!me) return null;

  return (
    <Glass level="heavy" padding={space.glass} style={styles.card}>
      <View style={styles.identityRow}>
        <Avatar initials={me.initials} />
        <View style={styles.identity}>
          <SectionLabel style={styles.label}>Signed in as</SectionLabel>
          <CardTitle small numberOfLines={1}>
            {me.name}
          </CardTitle>
          <Meta numberOfLines={1}>{me.email}</Meta>
        </View>
      </View>
      <Hairline soft style={styles.rule} />
      <View style={styles.metaRow}>
        <Chip tone="mute">{titleCase(me.role)}</Chip>
        <Meta style={styles.clerkId} numberOfLines={1}>
          {me.clerkId ?? 'clerkId: (unlinked)'}
        </Meta>
      </View>
    </Glass>
  );
}

const styles = StyleSheet.create({
  card: { marginHorizontal: 16, marginBottom: 12 },
  loadingRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },

  identityRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  identity: { flex: 1 },
  label: { marginBottom: 5 },
  rule: { marginTop: 16, marginBottom: 14 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  clerkId: { flex: 1, fontSize: 11.5, color: colors.faint },

  retry: { marginTop: 14, alignSelf: 'flex-start', paddingHorizontal: 26 },
  actionsRow: { marginTop: 14 },
  flexBtn: { flex: 1 },
});
