// RoleGate — guards a route group so only the matching role may enter it
// (PRD §5.2, §7). Keys off Clerk's `isLoaded` ONLY: with a SecureStore token
// cache, Clerk hydrates `isSignedIn` + `user` (incl. `publicMetadata.role`)
// from disk without a network round-trip, so an offline cold start still
// reaches the correct portal (§5.2 / Task 17). No network call happens here.
import React from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { Redirect } from 'expo-router';
import type { Href } from 'expo-router';
import { useAuth } from '@clerk/clerk-expo';

import { ENV } from '@/config/env';
import { Role, useRole } from './useRole';
import { getDemoRole } from './demoRole';

export const PORTAL_HOME: Record<Role, Href> = {
  patient: '/(patient)',
  doctor: '/(doctor)',
  pharmacy: '/(pharmacy)',
  admin: '/(admin)',
};

function SplashPlaceholder() {
  return (
    <View style={styles.splash}>
      <ActivityIndicator size="large" color="#093095" />
    </View>
  );
}

export function RoleGate({ allow, children }: { allow: Role; children: React.ReactNode }) {
  // Demo bypass: treat the user as signed-in with the runtime-selected role and
  // skip Clerk hooks entirely (ClerkProvider isn't mounted in this mode).
  if (ENV.DEMO_BYPASS) {
    const demoRole = getDemoRole();
    if (demoRole !== allow) return <Redirect href={PORTAL_HOME[demoRole]} />;
    return <>{children}</>;
  }

  // eslint-disable-next-line react-hooks/rules-of-hooks
  const { isLoaded, isSignedIn } = useAuth();
  const role = useRole();

  if (!isLoaded) return <SplashPlaceholder />;
  if (!isSignedIn) return <Redirect href="/(auth)/sign-in" />;
  // Cross-portal deep link — bounce to the caller's own portal home.
  if (role !== allow) return <Redirect href={PORTAL_HOME[role]} />;
  return <>{children}</>;
}

const styles = StyleSheet.create({
  splash: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#F1F3FC' },
});
