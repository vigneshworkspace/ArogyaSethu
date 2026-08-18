// The Frosted Care canvas (design.md §2): a near-white pearl gradient with two
// barely-there colour clouds behind all content.
//
// The orbs are NOT decoration — they are what the glass panels refract. Without
// them glass reads as flat grey. Their opacity stays at .16; higher becomes a
// candy wash, which was explicitly rejected.
import React from 'react';
import {
  StyleSheet,
  useWindowDimensions,
  View,
  type ViewProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg';

import { colors, gradients } from '@/theme/tokens';

/**
 * One ambient orb. `hue` is the rgb triplet; alpha is fixed at .16 by design.
 *
 * The design's CSS is
 *   radial-gradient(circle at 40% 40%, rgba(h,.16), rgba(h,0) 70%)
 * where 70% is a *colour-stop offset* along the gradient ray, and the ray runs
 * to the farthest corner (CSS's default extent) — about 1.7× the circle radius.
 * Encoding that 70% as the SVG gradient's `r` instead shrinks the whole cloud
 * and leaves a visible disc edge, so both parts have to be modelled: `r` covers
 * the farthest corner, and the fade-out lives in the stop offset.
 */
const FARTHEST_CORNER = 0.85; // ≈ distance from (40%,40%) to the far corner
const FADE_STOP = 0.7; // the design's 70% colour stop

function Orb({
  size,
  hue,
  style,
}: {
  size: number;
  hue: string;
  style: StyleProp<ViewStyle>;
}) {
  const id = `orb-${hue.replace(/[^0-9]/g, '')}`;
  return (
    <View pointerEvents="none" style={[{ width: size, height: size }, style]}>
      <Svg width={size} height={size}>
        <Defs>
          <RadialGradient id={id} cx="40%" cy="40%" r={`${FARTHEST_CORNER * 100}%`}>
            <Stop offset="0" stopColor={hue} stopOpacity={0.16} />
            <Stop offset={FADE_STOP} stopColor={hue} stopOpacity={0} />
            <Stop offset="1" stopColor={hue} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Circle cx={size / 2} cy={size / 2} r={size / 2} fill={`url(#${id})`} />
      </Svg>
    </View>
  );
}

export interface FrostedCanvasProps extends ViewProps {
  children?: React.ReactNode;
  /** Skip the orbs when the screen is almost entirely covered (e.g. a map). */
  orbs?: boolean;
}

/**
 * Wraps a screen in the pearl canvas + ambient orbs. Use it as the outermost
 * element of every screen, in place of `backgroundColor: colors.bg`.
 */
export function FrostedCanvas({ children, orbs = true, style, ...rest }: FrostedCanvasProps) {
  const { width } = useWindowDimensions();
  // The design sizes the orbs 300 / 320 inside a 390pt frame. Scaling by width
  // keeps that proportion on a phone, a tablet and the web target instead of
  // stranding two small discs in the corners of a wide viewport.
  const top = Math.max(300, width * 0.77);
  const bottom = Math.max(320, width * 0.82);

  return (
    <View style={[styles.root, style]} {...rest}>
      <LinearGradient
        colors={gradients.canvas}
        locations={gradients.canvasLocations}
        style={StyleSheet.absoluteFill}
      />
      {orbs ? (
        <>
          <Orb size={top} hue="rgb(143,123,216)" style={[styles.orbTop, { left: -top * 0.3 }]} />
          <Orb size={bottom} hue="rgb(200,168,150)" style={[styles.orbBottom, { right: -bottom * 0.31 }]} />
        </>
      ) : null}
      {children}
    </View>
  );
}

/**
 * The scrim that sits above a fixed pill/composer so scrolling content fades
 * out behind it rather than colliding with it (§2).
 */
export function FrostedScrim({ height = 140, style }: { height?: number; style?: StyleProp<ViewStyle> }) {
  return (
    <LinearGradient
      pointerEvents="none"
      colors={['rgba(237,237,241,0)', 'rgba(237,237,241,0.72)', 'rgba(237,237,241,0.94)']}
      locations={[0, 0.55, 0.85]}
      style={[styles.scrim, { height }, style]}
    />
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bgDeep, overflow: 'hidden' },
  // `left`/`right` are supplied per-instance, scaled to the orb's own size.
  orbTop: { position: 'absolute', top: 90 },
  orbBottom: { position: 'absolute', bottom: 60 },
  scrim: { position: 'absolute', left: 0, right: 0, bottom: 0 },
});
