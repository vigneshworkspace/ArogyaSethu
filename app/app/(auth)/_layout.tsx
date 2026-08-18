// Auth route group. Signed-in users never see auth screens — bounce to the
// dispatcher, which routes them to their portal (Task 13).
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
      <Stack.Screen name="onboarding" />
    </Stack>
  );
}

const styles = StyleSheet.create({
  // <FrostedCanvas> supplies flex + the pearl gradient; this only centres.
  splash: { alignItems: 'center', justifyContent: 'center' },
});
