// Explore — Frosted Care (design.md).
//
// The ONE oversized element is the 40px <Greeting>. Two blocks earn glass: the
// documentation link pill (light glass, which §5 lists alongside chips and search
// fields) and a single soft panel holding all the collapsible sections — not a
// panel per section (§1, §8). Everything else is bare on the pearl canvas.
//
// `Collapsible` is a shared component and is left untouched, so its own heading
// row still renders through the theme-aware primitives rather than the Frosted
// type scale; the content passed into it is Frosted.
import { Image } from 'expo-image';
import { SymbolView } from 'expo-symbols';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ExternalLink } from '@/components/external-link';
import { Collapsible } from '@/components/ui/collapsible';
import { WebBadge } from '@/components/web-badge';
import { MaxContentWidth } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import {
  BodyText,
  FrostedCanvas,
  Glass,
  Greeting,
  Meta,
  SectionLabel,
} from '@/components/frosted';
import { colors, font, radius, sizes, space } from '@/theme/tokens';

export default function TabTwoScreen() {
  const safeAreaInsets = useSafeAreaInsets();
  const insets = {
    ...safeAreaInsets,
    bottom: safeAreaInsets.bottom + sizes.tabBarHeight + space.section,
  };
  const theme = useTheme();

  const contentPlatformStyle = Platform.select({
    android: {
      paddingTop: insets.top,
      paddingLeft: insets.left,
      paddingRight: insets.right,
      paddingBottom: insets.bottom,
    },
    web: {
      paddingTop: space.major,
      paddingBottom: space.section,
    },
  });

  return (
    <FrostedCanvas>
      <ScrollView
        style={styles.scrollView}
        contentInset={insets}
        contentContainerStyle={[styles.contentContainer, contentPlatformStyle]}>
        <View style={styles.container}>
          {/* ── the ONE oversized element ──────────────────────────── */}
          <View style={styles.titleContainer}>
            <SectionLabel>Starter</SectionLabel>
            <Greeting>Explore</Greeting>
            <Meta style={styles.intro}>
              This starter app includes example{'\n'}code to help you get started.
            </Meta>

            <ExternalLink href="https://docs.expo.dev" asChild>
              <Pressable
                accessibilityRole="link"
                accessibilityLabel="Expo documentation"
                style={({ pressed }) => [styles.linkPressable, pressed && styles.pressed]}>
                <Glass level="light" radius={radius.pill}>
                  <View style={styles.linkButton}>
                    <Text style={styles.link}>Expo documentation</Text>
                    <SymbolView
                      tintColor={theme.text}
                      name={{ ios: 'arrow.up.right.square', android: 'link', web: 'link' }}
                      size={12}
                    />
                  </View>
                </Glass>
              </Pressable>
            </ExternalLink>
          </View>

          {/* ── one glass panel for every section ──────────────────── */}
          <Glass level="soft" padding={space.glass} style={styles.sectionsGlass}>
            <View style={styles.sectionsWrapper}>
              <Collapsible title="File-based routing">
                <BodyText>
                  This app has two screens: <Text style={styles.code}>src/app/index.tsx</Text> and{' '}
                  <Text style={styles.code}>src/app/explore.tsx</Text>
                </BodyText>
                <BodyText>
                  The layout file in <Text style={styles.code}>src/app/_layout.tsx</Text> sets up
                  the tab navigator.
                </BodyText>
                <ExternalLink href="https://docs.expo.dev/router/introduction">
                  <Text style={styles.link}>Learn more</Text>
                </ExternalLink>
              </Collapsible>

              <Collapsible title="Android, iOS, and web support">
                <View style={styles.collapsibleContent}>
                  <BodyText>
                    You can open this project on Android, iOS, and the web. To open the web version,
                    press <Text style={styles.codeStrong}>w</Text> in the terminal running this
                    project.
                  </BodyText>
                  <Image
                    source={require('@/assets/images/tutorial-web.png')}
                    style={styles.imageTutorial}
                  />
                </View>
              </Collapsible>

              <Collapsible title="Images">
                <BodyText>
                  For static images, you can use the <Text style={styles.code}>@2x</Text> and{' '}
                  <Text style={styles.code}>@3x</Text> suffixes to provide files for different
                  screen densities.
                </BodyText>
                <Image source={require('@/assets/images/react-logo.png')} style={styles.imageReact} />
                <ExternalLink href="https://reactnative.dev/docs/images">
                  <Text style={styles.link}>Learn more</Text>
                </ExternalLink>
              </Collapsible>

              <Collapsible title="Light and dark mode components">
                <BodyText>
                  This template has light and dark mode support. The{' '}
                  <Text style={styles.code}>useColorScheme()</Text> hook lets you inspect what the
                  user&apos;s current color scheme is, and so you can adjust UI colors accordingly.
                </BodyText>
                <ExternalLink href="https://docs.expo.dev/develop/user-interface/color-themes/">
                  <Text style={styles.link}>Learn more</Text>
                </ExternalLink>
              </Collapsible>

              <Collapsible title="Animations">
                <BodyText>
                  This template includes an example of an animated component. The{' '}
                  <Text style={styles.code}>src/components/ui/collapsible.tsx</Text> component uses
                  the powerful <Text style={styles.code}>react-native-reanimated</Text> library to
                  animate opening this hint.
                </BodyText>
              </Collapsible>
            </View>
          </Glass>
          {Platform.OS === 'web' && <WebBadge />}
        </View>
      </ScrollView>
    </FrostedCanvas>
  );
}

const styles = StyleSheet.create({
  scrollView: { flex: 1 },
  contentContainer: { flexDirection: 'row', justifyContent: 'center' },
  container: { maxWidth: MaxContentWidth, flexGrow: 1, paddingHorizontal: sizes.screenHPad },

  titleContainer: { paddingTop: 20, paddingBottom: space.major },
  intro: { marginTop: space.label, lineHeight: 21 },

  linkPressable: { alignSelf: 'flex-start', marginTop: space.section },
  pressed: { opacity: 0.7 },
  linkButton: {
    minHeight: sizes.hit,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 9,
    paddingHorizontal: 20,
  },
  link: { fontFamily: font.bodyMed, fontSize: 14, color: colors.accentDeep },
  code: { fontFamily: font.bodyMed, color: colors.accentInk },
  codeStrong: { fontFamily: font.bodySemi, color: colors.accentInk },

  sectionsGlass: { marginBottom: space.section },
  sectionsWrapper: { gap: space.section },
  collapsibleContent: { alignItems: 'center', gap: space.label },
  imageTutorial: {
    width: '100%',
    aspectRatio: 296 / 171,
    borderRadius: radius.tile,
    marginTop: space.row,
  },
  imageReact: { width: 100, height: 100, alignSelf: 'center' },
});
