// Shared floating bottom tab bar for portal-root screens — FROSTED CARE.
//
// One consistent size and style across patient/doctor/pharmacy/admin. The bar is
// `float`-level glass (the brightest layer, same as the assistant pill), and the
// active tab is INK: never a coloured pill, never a gradient. The orb is the only
// saturated object allowed on a screen, so the tab bar adds no colour of its own.
//
// Labels stay on EVERY tab — an icon-only row is not allowed. Icons are passed
// per portal as a render fn so each portal keeps its own glyphs while the chrome
// stays identical.
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { usePathname, useRouter } from 'expo-router';

import { colors, font, radius, sizes } from '@/theme/tokens';
import { FrostedScrim, Glass } from '@/components/frosted';

export interface TabItem {
  key: string;
  label: string;
  route: string;
  icon: (color: string) => React.ReactNode;
}

// usePathname() returns the location WITHOUT route-group segments (e.g.
// "/patients", or "/" for a group's index), but items carry group-qualified
// hrefs for navigation (e.g. "/(doctor)/patients"). Strip "(group)" segments so
// the active check compares like-for-like; navigation still uses the raw route.
const stripGroups = (p: string) => p.replace(/\/?\([^)]+\)/g, '') || '/';

export function PortalTabBar({ items }: { items: TabItem[] }) {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const pathname = usePathname();
  const bottom = Math.max(18, insets.bottom + 4);

  return (
    <>
      {/* Content scrolls under the bar, so it fades out behind it rather than
          colliding with it. */}
      <FrostedScrim height={bottom + sizes.tabBarHeight + 28} />
      <View style={[styles.wrap, { bottom }]} pointerEvents="box-none">
        <Glass level="float" radius={radius.pill}>
          <View style={styles.bar}>
            {items.map((it) => {
              const here = stripGroups(pathname);
              const target = stripGroups(it.route);
              const active = here === target || (target !== '/' && here.startsWith(target + '/'));
              if (active) {
                return (
                  <View
                    key={it.key}
                    accessibilityRole="button"
                    accessibilityLabel={it.label}
                    accessibilityState={{ selected: true }}
                    style={styles.tab}>
                    <View style={[styles.glyph, styles.glyphActive]}>{it.icon('#FFFFFF')}</View>
                    <Text numberOfLines={1} style={[styles.label, styles.labelActive]}>
                      {it.label}
                    </Text>
                  </View>
                );
              }
              return (
                <Pressable
                  key={it.key}
                  onPress={() => router.replace(it.route as never)}
                  accessibilityRole="button"
                  accessibilityLabel={it.label}
                  accessibilityState={{ selected: false }}
                  style={({ pressed }) => [styles.tab, pressed ? styles.tabPressed : null]}>
                  <View style={styles.glyph}>{it.icon(colors.muted)}</View>
                  <Text numberOfLines={1} style={styles.label}>
                    {it.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </Glass>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  // Near-full-width so every label has room; the glass panel carries the shape.
  wrap: { position: 'absolute', left: 14, right: 14 },
  bar: {
    minHeight: sizes.tabBarHeight,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 6,
  },
  // Hit target never below 44.
  tab: {
    flex: 1,
    minWidth: sizes.hit,
    minHeight: sizes.hit,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: 5,
  },
  tabPressed: { opacity: 0.6 },
  glyph: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
  // Active = ink fill, white glyph. Ink, not colour.
  glyphActive: { borderRadius: 16, backgroundColor: colors.ink },
  label: { fontFamily: font.bodyMed, fontSize: 11.5, lineHeight: 14, color: colors.muted },
  labelActive: { fontFamily: font.bodySemi, color: colors.ink },
});
