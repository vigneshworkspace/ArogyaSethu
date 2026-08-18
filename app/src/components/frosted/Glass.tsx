// Glass panels (design.md §5).
//
// React Native has no `backdrop-filter` and no `inset` box-shadow, so each panel
// is assembled: a real BlurView, a white wash over it, a 1px rim, and a 1px
// highlight line along the top edge. That top highlight is not optional — it is
// what makes the panel read as glass rather than as translucent plastic.
//
// GLASS IS EARNED: only 2–4 elements per screen sit on glass (§1) — the primary
// object, the primary list block, the floating pill/composer, and the search
// field. Everything else is bare on the canvas, separated by hairlines.
import React from 'react';
import { Platform, StyleSheet, View, type StyleProp, type ViewProps, type ViewStyle } from 'react-native';
import { BlurView } from 'expo-blur';

import { radius } from '@/theme/tokens';

export type GlassLevel = 'heavy' | 'soft' | 'light' | 'float';

interface LevelSpec {
  wash: string;
  rim: string;
  blur: number;
  highlight: string;
  radius: number;
  shadow?: ViewStyle;
}

const LEVELS: Record<GlassLevel, LevelSpec> = {
  /** Appointment card, booking card, message bubbles. */
  heavy: {
    wash: 'rgba(255,255,255,0.52)',
    rim: 'rgba(255,255,255,0.8)',
    blur: 28,
    highlight: 'rgba(255,255,255,0.85)',
    radius: radius.glass,
    shadow: {
      shadowColor: 'rgb(40,30,80)',
      shadowOpacity: 0.22,
      shadowOffset: { width: 0, height: 22 },
      shadowRadius: 30,
      elevation: 6,
    },
  },
  /** Secondary blocks — the prep block, analysis cards. */
  soft: {
    wash: 'rgba(255,255,255,0.46)',
    rim: 'rgba(255,255,255,0.75)',
    blur: 24,
    highlight: 'rgba(255,255,255,0.8)',
    radius: radius.glassSoft,
  },
  /** Search fields, chips, service tiles, timestamps. */
  light: {
    wash: 'rgba(255,255,255,0.46)',
    rim: 'rgba(255,255,255,0.75)',
    blur: 18,
    highlight: 'rgba(255,255,255,0.7)',
    radius: radius.tile,
  },
  /** The AI pill and the composer — the brightest layer. */
  float: {
    wash: 'rgba(255,255,255,0.62)',
    rim: 'rgba(255,255,255,0.9)',
    blur: 30,
    highlight: 'rgba(255,255,255,0.9)',
    radius: radius.pill,
    shadow: {
      shadowColor: 'rgb(40,30,80)',
      shadowOpacity: 0.2,
      shadowOffset: { width: 0, height: 22 },
      shadowRadius: 26,
      elevation: 10,
    },
  },
};

export interface GlassProps extends ViewProps {
  level?: GlassLevel;
  /** Override the level's corner radius (e.g. an asymmetric bubble). */
  radius?: number;
  /** Per-corner radii, for message bubbles. */
  radii?: { topLeft?: number; topRight?: number; bottomLeft?: number; bottomRight?: number };
  padding?: number;
  /**
   * Stretch the glass to fill its parent's box and centre the children, so a
   * fixed-size round glass button works without an explicitly-sized inner View.
   */
  fill?: boolean;
  children?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}

export function Glass({
  level = 'heavy',
  radius: radiusOverride,
  radii,
  padding,
  fill,
  children,
  style,
  ...rest
}: GlassProps) {
  const spec = LEVELS[level];
  const r = radiusOverride ?? spec.radius;

  const corners: ViewStyle = radii
    ? {
        borderTopLeftRadius: radii.topLeft ?? r,
        borderTopRightRadius: radii.topRight ?? r,
        borderBottomLeftRadius: radii.bottomLeft ?? r,
        borderBottomRightRadius: radii.bottomRight ?? r,
      }
    : { borderRadius: r };

  return (
    <View style={[spec.shadow, corners, fill ? styles.fill : null, style]} {...rest}>
      {/* Clip layer: the blur, wash and highlight all need the panel's shape,
          and a shadow cannot live on an `overflow: hidden` view on Android. */}
      <View style={[styles.clip, corners, { borderColor: spec.rim }, fill ? styles.clipFill : null]}>
        <BlurView
          intensity={spec.blur}
          tint="light"
          // Android's BlurView is a cheaper approximation; the wash below
          // carries most of the weight there.
          experimentalBlurMethod={Platform.OS === 'android' ? 'dimezisBlurView' : undefined}
          style={StyleSheet.absoluteFill}
        />
        <View style={[StyleSheet.absoluteFill, { backgroundColor: spec.wash }]} />
        <View style={[styles.highlight, { backgroundColor: spec.highlight }]} />
        <View style={[padding != null ? { padding } : null, fill ? styles.clipFill : null]}>{children}</View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  clip: { overflow: 'hidden', borderWidth: 1 },
  highlight: { position: 'absolute', top: 0, left: 0, right: 0, height: 1 },
  fill: { flex: 1 },
  clipFill: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
