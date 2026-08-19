// Email + password sign-in (verified path) with a "Continue with Google"
// secondary path via Clerk useSSO (PRD §5.1, Task 13). Clerk owns all auth;
// this screen only drives the SDK.
//
// Surface is Frosted Care (design.md): pearl canvas + ambient orbs, the
// wordmark, a 40px headline as the one oversized element, and the whole form on
// ONE heavy-glass panel. Errors go in a <SafetyNote> — never a red panel (§8).
import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Link, useRouter } from 'expo-router';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { isClerkAPIResponseError, useSSO, useSignIn } from '@clerk/clerk-expo';

import {
  CardTitle,
  Field,
  FrostedCanvas,
  GhostButton,
  Glass,
  Greeting,
  Hairline,
  InkButton,
  Meta,
  SafetyNote,
  SectionLabel,
} from '@/components/frosted';
import { colors, font, sizes, space } from '@/theme/tokens';

// Required so the SSO web browser session dismisses correctly on return.
WebBrowser.maybeCompleteAuthSession();

function errorMessage(err: unknown): string {
  if (isClerkAPIResponseError(err)) {
    return err.errors[0]?.longMessage ?? err.errors[0]?.message ?? 'Sign-in failed.';
  }
  return 'Something went wrong. Check your connection and try again.';
}

export default function SignInScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { signIn, setActive, isLoaded } = useSignIn();
  const { startSSOFlow } = useSSO();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const onSignIn = useCallback(async () => {
    if (!isLoaded || busy) return;
    setBusy(true);
    setError(null);
    try {
      const attempt = await signIn.create({ identifier: email.trim(), password });
      if (attempt.status === 'complete') {
        await setActive({ session: attempt.createdSessionId });
        router.replace('/');
      } else {
        setError('Additional verification required. Please finish in the Clerk flow.');
      }
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }, [isLoaded, busy, signIn, email, password, setActive, router]);

  const onGoogle = useCallback(async () => {
    setError(null);
    try {
      const { createdSessionId, setActive: ssoSetActive } = await startSSOFlow({
        strategy: 'oauth_google',
        redirectUrl: Linking.createURL('/', { scheme: 'arogyasethu' }),
      });
      if (createdSessionId && ssoSetActive) {
        await ssoSetActive({ session: createdSessionId });
        router.replace('/');
      }
    } catch (err) {
      setError(errorMessage(err));
    }
  }, [startSSOFlow, router]);

  return (
    <FrostedCanvas style={styles.container}>
      <KeyboardAvoidingView
        style={styles.container}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        {/* A scroll area, per §7 — the frosted rhythm makes the form taller than
            a short viewport, and the keyboard eats half of what is left. */}
        <ScrollView
          contentContainerStyle={[
            styles.inner,
            { paddingTop: insets.top + 40, paddingBottom: Math.max(40, insets.bottom + 24) },
          ]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <CardTitle small>
            Arogya<Text style={styles.brandMuted}> Sethu</Text>
          </CardTitle>
          <Greeting style={styles.title}>Sign in</Greeting>

          <Glass level="heavy" padding={space.glass}>
            <SectionLabel>Email</SectionLabel>
            <Field
              placeholder="Email"
              accessibilityLabel="Email"
              autoCapitalize="none"
              keyboardType="email-address"
              value={email}
              onChangeText={setEmail}
            />

            <SectionLabel style={styles.labelRow}>Password</SectionLabel>
            <Field
              placeholder="Password"
              accessibilityLabel="Password"
              secureTextEntry
              value={password}
              onChangeText={setPassword}
            />

            {error ? <SafetyNote style={styles.note}>{error}</SafetyNote> : null}

            <InkButton
              label="Sign in"
              onPress={onSignIn}
              disabled={busy}
              icon={busy ? <ActivityIndicator size="small" color={colors.faint} /> : undefined}
              style={styles.submit}
            />

            <View style={styles.orRow}>
              <Hairline style={styles.orLine} />
              <Meta>or</Meta>
              <Hairline style={styles.orLine} />
            </View>

            <GhostButton label="Continue with Google" onPress={onGoogle} />
          </Glass>

          <View style={styles.footer}>
            <Meta>New here? </Meta>
            <Link href="/(auth)/onboarding" style={styles.link}>
              <Text style={styles.linkText}>Get started</Text>
            </Link>
            <Meta> · </Meta>
            <Link href="/(auth)/onboarding" style={styles.link}>
              <Text style={styles.linkText}>Create an account</Text>
            </Link>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </FrostedCanvas>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  inner: { flexGrow: 1, paddingHorizontal: sizes.screenHPad },
  brandMuted: { color: colors.muted },
  title: { marginTop: space.label, marginBottom: space.section },

  labelRow: { marginTop: space.labelWide },
  note: { marginTop: space.labelWide },
  submit: { marginTop: space.glass },
  orRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginVertical: space.labelWide },
  orLine: { flex: 1 },

  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    flexWrap: 'wrap',
    marginTop: space.section,
    minHeight: sizes.hit,
  },
  // Padding, not height: <Link> renders a Text, so this is what grows the tap
  // area to the 44px floor (§8).
  link: { paddingVertical: 13 },
  linkText: { fontFamily: font.bodyMed, fontSize: 13, color: colors.ink },
});
