import { DarkTheme, DefaultTheme, Slot, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StyleSheet, Text, View, useColorScheme } from 'react-native';
import { useEffect } from 'react';
import { useFonts } from 'expo-font';
import {
  LeagueSpartan_400Regular,
  LeagueSpartan_500Medium,
  LeagueSpartan_600SemiBold,
  LeagueSpartan_700Bold,
  LeagueSpartan_800ExtraBold
} from '@expo-google-fonts/league-spartan';
import { Inter_400Regular, Inter_500Medium, Inter_600SemiBold } from '@expo-google-fonts/inter';
// Poppins is the Frosted Care body face (design.md §4). Inter stays loaded
// because a few screens still name `Inter_*` as a raw fontFamily string.
import { Poppins_300Light, Poppins_400Regular, Poppins_500Medium, Poppins_600SemiBold } from '@expo-google-fonts/poppins';
import { ClerkLoaded, ClerkProvider, useAuth } from '@clerk/clerk-expo';

import { AnimatedSplashOverlay } from '@/components/animated-icon';
import { ENV } from '@/config/env';
import { tokenCache } from '@/auth/tokenCache';
import { flushPainReports } from '@/api/painReports';
import { modelManager } from '@/models/manager';
import { flush as flushOutbox } from '@/sync/outbox';

SplashScreen.preventAutoHideAsync();

/** One-time app init: model manager + the offline outboxes (triage sessions and
 * pain reports, both of which post without a bearer — see src/sync/outbox.ts).
 * Deliberately Clerk-FREE so it can render in the DEMO_BYPASS branch too, where
 * no <ClerkProvider> is mounted and any Clerk hook would throw. */
function AppInit() {
  useEffect(() => {
    void modelManager.init();
    void flushOutbox();
    void flushPainReports();
  }, []);
  return null;
}

/** The Clerk-dependent slice of init, mounted only inside <ClerkProvider>.
 * A session appearing is the first moment rows queued while signed-out are
 * worth retrying, so re-flush then. */
function ClerkInit() {
  const { isLoaded, isSignedIn } = useAuth();
  useEffect(() => {
    if (!isLoaded || !isSignedIn) return;
    void flushOutbox();
    void flushPainReports();
  }, [isLoaded, isSignedIn]);
  return null;
}

function MisconfiguredScreen() {
  return (
    <View style={styles.errorScreen}>
      <Text style={styles.errorTitle}>Configuration error</Text>
      <Text style={styles.errorBody}>
        EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY is not set. Copy app/.env.example to
        app/.env, fill in your Clerk publishable key, then restart Metro with
        `npx expo start -c`.
      </Text>
    </View>
  );
}

export default function RootLayout() {
  const colorScheme = useColorScheme();
  const [loaded, error] = useFonts({
    LeagueSpartan_400Regular,
    LeagueSpartan_500Medium,
    LeagueSpartan_600SemiBold,
    LeagueSpartan_700Bold,
    LeagueSpartan_800ExtraBold,
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Poppins_300Light,
    Poppins_400Regular,
    Poppins_500Medium,
    Poppins_600SemiBold,
  });

  useEffect(() => {
    if (loaded || error) {
      SplashScreen.hideAsync();
    }
  }, [loaded, error]);

  if (!loaded && !error) {
    return null;
  }

  // Both branches render the SAME shell and the SAME init — only the Clerk
  // wrapper differs. Returning early from the bypass with a bare <Slot/> used to
  // skip <AppInit/>, so modelManager.init() never ran and the offline outbox
  // never flushed in demo builds.
  const shell = (
    <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
      <AppInit />
      <AnimatedSplashOverlay />
      <Slot />
    </ThemeProvider>
  );

  // Demo/preview bypass: skip Clerk (provider + misconfig screen) entirely. It
  // skips SIGN-IN, not app initialisation. Lets the app boot on web without a
  // Clerk key or account. OFF by default (EXPO_PUBLIC_DEMO_BYPASS absent).
  if (ENV.DEMO_BYPASS) {
    return shell;
  }

  // Fail fast with a readable screen rather than a cryptic Clerk exception.
  if (!ENV.CLERK_PUBLISHABLE_KEY) {
    return <MisconfiguredScreen />;
  }

  return (
    <ClerkProvider publishableKey={ENV.CLERK_PUBLISHABLE_KEY} tokenCache={tokenCache}>
      <ClerkLoaded>
        <ClerkInit />
        {shell}
      </ClerkLoaded>
    </ClerkProvider>
  );
}

const styles = StyleSheet.create({
  errorScreen: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 12, backgroundColor: '#F1F3FC' },
  errorTitle: { fontSize: 20, fontWeight: '700', color: '#B4232A' },
  errorBody: { fontSize: 14, color: '#5B6070', textAlign: 'center', lineHeight: 20 },
});
