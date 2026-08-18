// The assistant orb and the floating assistant pill (design.md §3, §6).
//
// The orb is the ONLY saturated object allowed on a screen — never put a second
// one up against it, and never add a competing coloured element.
import React from 'react';
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, {
  Easing,
  interpolate,
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
  withRepeat,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { colors, font, radius, sizes } from '@/theme/tokens';
import { Glass } from './Glass';

const ORB_STOPS = ['#C9B8F5', '#9FD4F0', '#F7C0D5', '#FCE1B6', '#C9B8F5'] as const;

/**
 * The iridescent assistant orb.
 *
 * ponytail: the design specifies `conic-gradient(from 210deg, …)`. React Native
 * has no conic gradient, so this stacks two crossed linear gradients inside a
 * circle — visually equivalent at these sizes (26–40px). Upgrade path if it ever
 * needs to be exact: react-native-skia's `SweepGradient`.
 */
export function Orb({ size = 36, spin = true, style }: { size?: number; spin?: boolean; style?: StyleProp<ViewStyle> }) {
  const angle = useSharedValue(0);

  React.useEffect(() => {
    if (!spin) return;
    angle.value = withRepeat(withTiming(360, { duration: 9000, easing: Easing.linear }), -1, false);
  }, [spin, angle]);

  const spinStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${angle.value}deg` }] }));

  return (
    <View style={[{ width: size, height: size, borderRadius: size / 2, overflow: 'hidden' }, style]}>
      <Animated.View style={[StyleSheet.absoluteFill, spinStyle]}>
        <LinearGradient
          colors={ORB_STOPS}
          start={{ x: 0.1, y: 0 }}
          end={{ x: 0.9, y: 1 }}
          style={StyleSheet.absoluteFill}
        />
        <LinearGradient
          colors={['#9FD4F0', 'transparent', '#FCE1B6']}
          start={{ x: 1, y: 0 }}
          end={{ x: 0, y: 1 }}
          style={[StyleSheet.absoluteFill, { opacity: 0.55 }]}
        />
      </Animated.View>
      {/* The two inset highlights from §3, faked: RN has no inset shadow. */}
      <LinearGradient
        colors={['rgba(120,110,180,0.28)', 'transparent', 'rgba(255,255,255,0.85)']}
        style={StyleSheet.absoluteFill}
        pointerEvents="none"
      />
    </View>
  );
}

const Arrow = ({ size = 16 }: { size?: number }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
    <Path d="M5 12h13M12 5l7 7-7 7" />
  </Svg>
);

const LOOP_MS = 14000;

/** One cross-fading question line. Mirrors the `pillQ` keyframes from §6. */
function PillQuestion({ text, index, progress }: { text: string; index: number; progress: SharedValue<number> }) {
  // Four lines at 3.5s offsets on a 14s loop → a quarter-turn of phase each.
  const phase = useDerivedValue(() => {
    const p = progress.value - index * 0.25;
    return p - Math.floor(p);
  });

  const style = useAnimatedStyle(() => {
    const p = phase.value;
    return {
      opacity: interpolate(p, [0, 0.025, 0.21, 0.235, 1], [0, 1, 1, 0, 0]),
      transform: [{ translateY: interpolate(p, [0, 0.025, 0.21, 0.235, 1], [9, 0, 0, -9, -9]) }],
    };
  });

  return (
    <Animated.Text numberOfLines={1} style={[styles.pillQuestion, style]}>
      {text}
    </Animated.Text>
  );
}

export interface AssistantPillProps {
  /** Keep "How can I help?" first, then three screen-specific prompts (§6). */
  questions: readonly string[];
  onPress: () => void;
  /** Distance from the bottom of the screen. Defaults to the design's 32. */
  bottom?: number;
  accessibilityLabel?: string;
}

/**
 * The fixed assistant pill. Position it absolutely over the screen's content,
 * above a <FrostedScrim />.
 */
export function AssistantPill({ questions, onPress, bottom = 32, accessibilityLabel }: AssistantPillProps) {
  const progress = useSharedValue(0);

  React.useEffect(() => {
    progress.value = withRepeat(withTiming(1, { duration: LOOP_MS, easing: Easing.linear }), -1, false);
  }, [progress]);

  // The pill pulses as each new line arrives (`pillPop`, §6).
  const popStyle = useAnimatedStyle(() => {
    const p = progress.value;
    const beat = p - Math.floor(p * 4) / 4; // 0..0.25 within each quarter
    return { transform: [{ scale: interpolate(beat, [0, 0.02, 0.06, 0.25], [1, 1.035, 1, 1]) }] };
  });

  return (
    <View style={[styles.pillWrap, { bottom }]} pointerEvents="box-none">
      <Animated.View style={popStyle}>
        <Pressable
          onPress={onPress}
          accessibilityRole="button"
          accessibilityLabel={accessibilityLabel ?? 'Ask the care assistant'}>
          <Glass level="float" radius={radius.pill} style={styles.pill}>
            <View style={styles.pillInner}>
              <Orb size={36} />
              <View style={styles.pillQuestions}>
                {questions.map((q, i) => (
                  <PillQuestion key={q} text={q} index={i} progress={progress} />
                ))}
              </View>
              <View style={styles.pillGo}>
                <Arrow />
              </View>
            </View>
          </Glass>
        </Pressable>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  pillWrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  pill: { alignSelf: 'center' },
  pillInner: {
    height: sizes.pillHeight,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 10,
  },
  // Fixed-width clipping box so the lines cross-fade in place (§6).
  pillQuestions: { width: 190, height: 22, overflow: 'hidden', justifyContent: 'center' },
  pillQuestion: {
    position: 'absolute',
    left: 0,
    right: 0,
    fontFamily: font.bodyMed,
    fontSize: 15,
    color: colors.ink,
  },
  pillGo: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: colors.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
