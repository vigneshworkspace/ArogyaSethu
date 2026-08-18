// Consistent screen header — FROSTED CARE.
//
// The header is BARE on the canvas: no fill, no dark bar, no shadow. Separation
// comes from a hairline beneath it at most. The back button is a 44px light-glass
// circle with an ink chevron; the title is League Spartan 600.
//
// `variant` is kept for the screens that pass it, but Frosted Care has no dark or
// coloured headers — so "transparent" now only means "no hairline" (used where the
// header floats over immersive content such as the 3D body model). The title and
// chevron stay ink in both variants.
import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useRouter } from 'expo-router';

import { colors, sizes } from '@/theme/tokens';
import { CardTitle, Glass, Hairline } from '@/components/frosted';

export function ScreenHeader({
  title,
  onBack,
  showBack = true,
  right,
  variant = 'light',
}: {
  title: string;
  onBack?: () => void;
  showBack?: boolean;
  right?: React.ReactNode;
  // 'transparent' = for immersive screens the header floats over: no hairline, so
  // nothing rules across the artwork. Ink title either way.
  variant?: 'light' | 'transparent';
}) {
  const router = useRouter();
  const back = onBack ?? (() => (router.canGoBack() ? router.back() : router.replace('/')));
  const floating = variant === 'transparent';

  return (
    <View>
      <View style={styles.header}>
        <View style={styles.side}>
          {showBack && (
            <Pressable
              onPress={back}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Go back"
              style={({ pressed }) => (pressed ? styles.backPressed : null)}>
              <Glass level="light" radius={sizes.backButton / 2} style={styles.back}>
                <View style={styles.backInner}>
                  <Svg
                    width={20}
                    height={20}
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke={colors.ink}
                    strokeWidth={2.2}
                    strokeLinecap="round"
                    strokeLinejoin="round">
                    <Path d="m15 18-6-6 6-6" />
                  </Svg>
                </View>
              </Glass>
            </Pressable>
          )}
        </View>
        <CardTitle small numberOfLines={1} style={styles.title}>
          {title}
        </CardTitle>
        <View style={[styles.side, styles.right]}>{right}</View>
      </View>
      {floating ? null : <Hairline soft />}
    </View>
  );
}

const styles = StyleSheet.create({
  // No backgroundColor: the canvas shows through.
  header: {
    height: sizes.headerHeight,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: sizes.headerHPad,
  },
  side: { width: sizes.backButton, justifyContent: 'center' },
  right: { alignItems: 'flex-end' },
  back: { width: sizes.backButton, height: sizes.backButton },
  // Glass draws a 1px rim, so the content box is 2px smaller than the circle.
  backInner: {
    width: sizes.backButton - 2,
    height: sizes.backButton - 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backPressed: { opacity: 0.6 },
  title: { flex: 1, textAlign: 'center' },
});
