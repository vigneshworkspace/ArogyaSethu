// Auth route group. Signed-in users never see auth screens — bounce to the
// dispatcher, which routes them to their portal (Task 13).
//
// `sign-in` is declared first because it is the group's real entry point: every
// inbound redirect (app/index.tsx, src/auth/RoleGate.tsx, app/settings.tsx) names
// it, and `onboarding` is only reached from links on sign-in itself.
import React from 'react';
import { ActivityIndicator, StyleSheet } from 'react-native';
import { Redirect, Stack } from 'expo-router';
import { useAuth } from '@clerk/clerk-expo';

import { FrostedCanvas } from '@/components/frosted';
import { colors } from '@/theme/tokens';

export default function AuthLayout() {
  const { isLoaded, isSignedIn } = useAuth();

  if (!isLoaded) {
    return (
      <FrostedCanvas style={styles.splash}>
        <ActivityIndicator size="large" color={colors.ink} />
      </FrostedCanvas>
    );
  }
  if (isSignedIn) return <Redirect href="/" />;
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="sign-in" />
      <Stack.Screen name="onboarding" />
    </Stack>
  );
}

const styles = StyleSheet.create({
  // <FrostedCanvas> supplies flex + the pearl gradient; this only centres.
  splash: { alignItems: 'center', justifyContent: 'center' },
});
