import { Image } from 'expo-image';
import * as SplashScreen from 'expo-splash-screen';
import { useState } from 'react';
import { Dimensions, StyleSheet, Text, View } from 'react-native';
import Animated, { Easing, Keyframe } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { FrostedCanvas, Greeting, Meta, Orb } from '@/components/frosted';
import { colors } from '@/theme/tokens';

const INITIAL_SCALE_FACTOR = Dimensions.get('screen').height / 90;
const DURATION = 600;

// The boot content's intro motion. Fresh Keyframe instances per element —
// `.duration()/.delay()` mutate the instance, so a shared one would leak its
// delay into every element. Kept short so the whole intro lands inside the
// 600ms fade-out window below; the fade timing itself is untouched.
const markIn = () => new Keyframe({ 0: { opacity: 0 }, 100: { opacity: 1 } }).duration(240);
const rise = (delay: number) =>
  new Keyframe({
    0: { opacity: 0, transform: [{ translateY: 12 }] },
    100: { opacity: 1, transform: [{ translateY: 0 }], easing: Easing.out(Easing.cubic) },
  })
    .duration(260)
    .delay(delay);

/**
 * Boot splash overlay — Frosted Care (design.md §2–§4).
 *
 * The pearl canvas and its two ambient orbs come from <FrostedCanvas>; the
 * wordmark is the screen's ONE oversized element and the assistant <Orb> is its
 * only saturated one. Nothing sits on glass — a boot screen has not earned it.
 *
 * The expo-splash-screen handoff is unchanged: `app/_layout.tsx` calls
 * preventAutoHideAsync() at import, this component calls hideAsync() from
 * onLayout, then plays the same 600ms fade and unmounts itself.
 */
export function AnimatedSplashOverlay() {
  const [animate, setAnimate] = useState(false);
  const [visible, setVisible] = useState(true);

  if (!visible) return null;

  const splashKeyframe = new Keyframe({
    0: {
      transform: [{ scale: 1 }],
      opacity: 1,
    },
    20: {
      opacity: 1,
    },
    70: {
      opacity: 0,
      easing: Easing.elastic(0.7),
    },
    100: {
      opacity: 0,
      transform: [{ scale: 1 }],
      easing: Easing.elastic(0.7),
    },
  });

  const boot = (
    <FrostedCanvas style={styles.canvas}>
      <View style={styles.bootInner}>
        <Animated.View entering={markIn()}>
          <Orb size={64} />
        </Animated.View>
        <Animated.View entering={rise(60)} style={styles.wordmarkWrap}>
          <Greeting>
            Arogya<Text style={styles.wordmarkMuted}> Sethu</Text>
          </Greeting>
        </Animated.View>
        <Animated.View entering={rise(120)} style={styles.taglineWrap}>
          <Meta>Rural telehealth, reimagined</Meta>
        </Animated.View>
      </View>
    </FrostedCanvas>
  );

  return animate ? (
    <Animated.View
      entering={splashKeyframe.duration(DURATION).withCallback((finished) => {
        'worklet';
        if (finished) {
          scheduleOnRN(setVisible, false);
        }
      })}
      style={styles.splashOverlay}>
      {boot}
    </Animated.View>
  ) : (
    <View
      onLayout={() => {
        SplashScreen.hideAsync().finally(() => {
          setAnimate(true);
        });
      }}
      style={styles.splashOverlay}>
      {boot}
    </View>
  );
}

const keyframe = new Keyframe({
  0: {
    transform: [{ scale: INITIAL_SCALE_FACTOR }],
  },
  100: {
    transform: [{ scale: 1 }],
    easing: Easing.elastic(0.7),
  },
});

const logoKeyframe = new Keyframe({
  0: {
    transform: [{ scale: 1.3 }],
    opacity: 0,
  },
  40: {
    transform: [{ scale: 1.3 }],
    opacity: 0,
    easing: Easing.elastic(0.7),
  },
  100: {
    opacity: 1,
    transform: [{ scale: 1 }],
    easing: Easing.elastic(0.7),
  },
});

const glowKeyframe = new Keyframe({
  0: {
    transform: [{ rotateZ: '0deg' }],
  },
  100: {
    transform: [{ rotateZ: '7200deg' }],
  },
});

export function AnimatedIcon() {
  return (
    <View style={styles.iconContainer}>
      <Animated.View entering={glowKeyframe.duration(60 * 1000 * 4)} style={styles.glow}>
        <Image style={styles.glow} source={require('@/assets/images/logo-glow.png')} />
      </Animated.View>

      <Animated.View entering={keyframe.duration(DURATION)} style={styles.background} />
      <Animated.View style={styles.imageContainer} entering={logoKeyframe.duration(DURATION)}>
        <Image style={styles.image} source={require('@/assets/images/expo-logo.png')} />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  imageContainer: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  glow: {
    width: 201,
    height: 201,
    position: 'absolute',
  },
  iconContainer: {
    justifyContent: 'center',
    alignItems: 'center',
    width: 128,
    height: 128,
    zIndex: 100,
  },
  image: {
    width: 76,
    height: 71,
  },
  background: {
    borderRadius: 40,
    experimental_backgroundImage: `linear-gradient(180deg, #3C9FFE, #0274DF)`,
    width: 128,
    height: 128,
    position: 'absolute',
  },
  splashOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: colors.bg,
    zIndex: 1000,
  },
  // <FrostedCanvas> paints the gradient + orbs; it also centres the boot stack.
  canvas: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  bootInner: { alignItems: 'center', paddingHorizontal: 24 },
  wordmarkWrap: { marginTop: 26 },
  wordmarkMuted: { color: colors.muted },
  taglineWrap: { marginTop: 14 },
});
