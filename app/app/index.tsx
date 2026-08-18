// Post-sign-in dispatcher. Unauthenticated -> sign-in; authenticated -> the
// caller's role portal home (PRD §7, Task 14). Keys off Clerk `isLoaded` only
// so an offline cached session still routes without a network call.
//
// DEMO_BYPASS mode (no Clerk): render a role picker instead — the "login ->
// role -> portal" preview entry. OFF by default; original behavior otherwise.
import React from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { Redirect, useRouter } from 'expo-router';
import { useAuth } from '@clerk/clerk-expo';

import {
  ButtonRow,
  FrostedCanvas,
  GhostButton,
  Glass,
  Greeting,
  Meta,
  SectionLabel,
} from '@/components/frosted';
import { colors, sizes, space } from '@/theme/tokens';
import { ENV } from '@/config/env';
import { PORTAL_HOME } from '@/auth/RoleGate';
import { Role, useRole } from '@/auth/useRole';
import { setDemoRole } from '@/auth/demoRole';

const DEMO_ROLES: { role: Role; label: string }[] = [
  { role: 'patient', label: 'Patient' },
  { role: 'doctor', label: 'Doctor' },
  { role: 'pharmacy', label: 'Pharmacy' },
  { role: 'admin', label: 'Admin' },
];

// Laid out as gap-9 pairs so each option keeps the design's button proportions
// (§6) instead of stacking four full-width slabs.
const ROLE_ROWS = [DEMO_ROLES.slice(0, 2), DEMO_ROLES.slice(2)];

function RolePicker() {
  const router = useRouter();
  const choose = (role: Role) => {
    setDemoRole(role);
    router.push(PORTAL_HOME[role]);
  };
  return (
    <FrostedCanvas style={styles.picker}>
      <View style={styles.pickerInner}>
        <Greeting>
          Arogya<Text style={styles.wordmarkMuted}> Sethu</Text>
        </Greeting>
        <Meta style={styles.subtitle}>Demo preview — choose a portal</Meta>
        <Glass level="heavy" padding={space.glass}>
          <SectionLabel>Go to</SectionLabel>
          {ROLE_ROWS.map((row, i) => (
            <ButtonRow key={row[0]?.role ?? i} style={i > 0 ? styles.rowGap : undefined}>
              {row.map(({ role, label }) => (
                <GhostButton key={role} label={label} onPress={() => choose(role)} style={styles.action} />
              ))}
            </ButtonRow>
          ))}
        </Glass>
      </View>
    </FrostedCanvas>
  );
}

function ClerkDispatcher() {
  const { isLoaded, isSignedIn } = useAuth();
  const role = useRole();

  if (!isLoaded) {
    return (
      <FrostedCanvas style={styles.splash}>
        <ActivityIndicator size="large" color={colors.ink} />
      </FrostedCanvas>
    );
  }
  if (!isSignedIn) return <Redirect href="/(auth)/sign-in" />;
  return <Redirect href={PORTAL_HOME[role]} />;
}

export default function Index() {
  if (ENV.DEMO_BYPASS) return <RolePicker />;
  return <ClerkDispatcher />;
}

const styles = StyleSheet.create({
  // <FrostedCanvas> supplies flex + the pearl gradient; these only lay out.
  splash: { alignItems: 'center', justifyContent: 'center' },
  picker: { alignItems: 'center', justifyContent: 'center', paddingHorizontal: sizes.screenHPad },
  pickerInner: { width: '100%', maxWidth: 460 },
  wordmarkMuted: { color: colors.muted },
  subtitle: { marginTop: space.label, marginBottom: space.section },
  rowGap: { marginTop: 9 },
  action: { flex: 1 },
});
