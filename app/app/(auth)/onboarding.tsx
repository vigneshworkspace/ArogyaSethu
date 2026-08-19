// Onboarding intro panel — Frosted Care (design.md §5–§7).
//
// One heavy-glass panel on the pearl canvas: an INSET light-glass media block
// (never a full-bleed gradient hero, §8), the 40px headline as the screen's one
// oversized element, then an ink primary + glass secondary action pair. No Clerk
// hooks here so it still renders under DEMO_BYPASS; both actions route to
// sign-in.
//
// There is ONE slide and no pager: the carousel dots that used to sit above the
// buttons were removed rather than faked, because no second slide and no copy for
// one exists anywhere in the repo. Add the dots back only together with real
// slides and a swipe handler. The media block likewise carries the CareMark line
// art itself — never a caption standing in for artwork that isn't there.
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Path } from 'react-native-svg';

import {
  BodyText,
  ButtonRow,
  FrostedCanvas,
  GhostButton,
  Glass,
  Greeting,
  InkButton,
  SectionLabel,
} from '@/components/frosted';
import { radius, serviceTints, sizes, space } from '@/theme/tokens';

/** The media block's line art, in the Doctors tint's stroke colour. */
const CareMark = ({ color }: { color: string }) => (
  <Svg
    width={56}
    height={56}
    viewBox="0 0 24 24"
    fill="none"
    stroke={color}
    strokeWidth={1.5}
    strokeLinecap="round"
    strokeLinejoin="round">
    <Path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" />
    <Path d="M3.22 13H9.5l.5-1 2 4.5 2-7 1.5 3.5h5.27" />
  </Svg>
);

export default function OnboardingScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();

  const goSignIn = () => router.push('/(auth)/sign-in');

  return (
    <FrostedCanvas style={styles.container}>
      <View
        style={[
          styles.inner,
          { paddingTop: insets.top + 40, paddingBottom: Math.max(28, insets.bottom + 12) },
        ]}>
        <Glass level="heavy" padding={space.glass}>
          {/* Media: inset light glass with a single service tint (§3). */}
          <Glass level="light" radius={radius.tile}>
            <LinearGradient
              colors={serviceTints.doctors.tile}
              start={{ x: 0, y: 0 }}
              end={{ x: 0.6, y: 1 }}
              style={styles.media}>
              <CareMark color={serviceTints.doctors.icon} />
            </LinearGradient>
          </Glass>

          <View style={styles.text}>
            <SectionLabel>Arogyasethu Health</SectionLabel>
            <Greeting>Find The Right{'\n'}Doctor Fast</Greeting>
            <BodyText style={styles.sub}>Your Health, Our Priority</BodyText>
          </View>

          <ButtonRow style={styles.footer}>
            <GhostButton label="Sign in" onPress={goSignIn} style={styles.action} />
            <InkButton label="Get Started" onPress={goSignIn} style={styles.action} />
          </ButtonRow>
        </Glass>
      </View>
    </FrostedCanvas>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  inner: { flex: 1, paddingHorizontal: sizes.screenHPad, justifyContent: 'center' },

  media: { height: 170, alignItems: 'center', justifyContent: 'center' },

  text: { paddingTop: 22 },
  sub: { marginTop: 18, lineHeight: 23 },

  footer: { paddingTop: space.section },

  action: { flex: 1 },
});
