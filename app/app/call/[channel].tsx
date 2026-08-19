// Video call screen — the design's call UI, driven by real Agora RTC.
//
// The engine lives in `@/video/useAgoraCall`; this file is presentation plus
// wiring. `call.ready` is false on web (react-native-agora ships no web build,
// so metro maps it to a no-op stub that React cannot render as a component) and
// whenever no Agora App ID is configured. In both cases the screen falls back
// to the static avatar/placeholder design instead of <RtcSurfaceView>, so it
// stays crash-proof on web and in Expo Go — and says so in a <SafetyNote>, so a
// placeholder avatar can never be mistaken for a live call.
//
// FROSTED CARE (design.md): the full-bleed navy gradient is gone — §8 forbids a
// dark full-bleed hero — so the call sits on the same pearl <FrostedCanvas> as
// every other screen. Chrome only: the status line is a <Stamp>, the peer name a
// <CardTitle>, an engine failure a <SafetyNote> (4px bar, never a red panel),
// mic/camera are float-glass circles with ink glyphs, and end-call is INK, not
// red (§1 rule 3 — the alert accent is never a filled button).
//
// The call lifecycle, token renewal and the video surfaces are untouched: both
// <RtcSurfaceView>s keep their geometry and stay plain absolutely-positioned
// children, never wrapped in a BlurView, so nothing changes about how the
// native surface mounts.
import React, { useEffect, useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import Svg, { Path, Rect, Circle } from 'react-native-svg';
import { RenderModeType, RtcSurfaceView } from 'react-native-agora';

import { colors, radius, sizes, space } from '@/theme/tokens';
import {
  Avatar,
  CardTitle,
  FrostedCanvas,
  Glass,
  Meta,
  SafetyNote,
  Stamp,
} from '@/components/frosted';
import { useAgoraCall } from '@/video/useAgoraCall';
import { formatElapsed } from '@/video/token';

const AVATAR = 120;
// Control geometry is unchanged from the working layout: 60px secondaries, a
// 76px end-call, 18px apart.
const CTRL = 60;
const END = 76;

const initialsOf = (name: string) =>
  name
    .replace(/^Dr\.?\s+/i, '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('') || '··';

export default function VideoCallScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { channel, peerName, peerSubtitle } = useLocalSearchParams<{
    channel?: string;
    peerName?: string;
    peerSubtitle?: string;
  }>();

  const call = useAgoraCall(channel);

  const name = peerName?.trim() || 'Your consult';
  const subtitle = peerSubtitle?.trim() || 'Video consult';

  // Duration ticks only while actually connected, so a stalled join never shows
  // a running clock.
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    if (call.status !== 'connected') return;
    const id = setInterval(() => setElapsed((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [call.status]);

  // Guarded so navigation can never throw an uncaught error.
  const endCall = () => {
    call.hangUp();
    try {
      if (router.canGoBack()) router.back();
      else router.replace('/');
    } catch {
      /* no-op: leaving the call must never crash */
    }
  };

  // The engine never even starts in two cases, both of which leave the static
  // placeholder on screen: the web bundle (mirrors `supported` inside the hook)
  // and a missing channel. Derived from the same facts rather than from
  // `status === 'idle'`, which is also true for the first frame of a real join.
  const noEngine = Platform.OS === 'web' || !channel?.trim();

  const statusLabel = (() => {
    if (noEngine) return 'Not connected';
    switch (call.status) {
      case 'connected':
        return call.remoteUid === null
          ? `${formatElapsed(elapsed)} · Waiting for ${name}`
          : `${formatElapsed(elapsed)} · Connected`;
      case 'connecting':
        return 'Connecting…';
      case 'reconnecting':
        return 'Reconnecting…';
      case 'failed':
        return 'Call failed';
      case 'ended':
        return 'Call ended';
      default:
        return 'Preparing…';
    }
  })();

  // One notice at a time, root cause first. `status === 'failed'` always carries
  // an `error`, so a failed call is never silent.
  const notice = noEngine
    ? 'Video is unavailable here — nothing is connected and this screen is a static preview.'
    : call.error;

  const showRemoteVideo = call.ready && call.remoteUid !== null;
  const showLocalVideo = call.ready && !call.cameraOff && call.status !== 'ended';

  return (
    <FrostedCanvas>
      {showRemoteVideo ? (
        <RtcSurfaceView
          canvas={{ uid: call.remoteUid!, renderMode: RenderModeType.RenderModeHidden }}
          style={styles.remoteVideo}
        />
      ) : (
        /* The one sanctioned avatar treatment (§6), centred — the pre-connect state */
        <Avatar initials={initialsOf(name)} size={AVATAR} style={styles.avatar} />
      )}

      {/* Self-cam preview box. Deliberately NOT a <Glass>: a BlurView must not
          wrap the native video surface. Frosted wash + 1px rim instead. */}
      <View style={styles.selfCamBox}>
        {showLocalVideo ? (
          <RtcSurfaceView
            canvas={{ uid: 0, renderMode: RenderModeType.RenderModeHidden }}
            style={styles.selfCamVideo}
          />
        ) : (
          <Svg width={60} height={60} viewBox="0 0 24 24" fill={colors.faint}>
            <Circle cx={12} cy={9} r={4} />
            <Path d="M4 22c0-4.5 3.5-7 8-7s8 2.5 8 7z" />
          </Svg>
        )}
      </View>

      <View
        style={[
          styles.content,
          { paddingTop: insets.top + 14, paddingBottom: Math.max(40, insets.bottom + 24) },
        ]}
      >
        <View style={styles.statusWrap}>
          <Stamp>{statusLabel}</Stamp>
          {notice ? <SafetyNote style={styles.notice}>{notice}</SafetyNote> : null}
        </View>

        <View style={styles.lowerBlock}>
          {/* Callee name + subtitle */}
          <View style={styles.nameBlock}>
            <CardTitle>{name}</CardTitle>
            <Meta style={styles.subtitle}>{subtitle}</Meta>
          </View>

          {/* Controls: mic / end-call / camera */}
          <View style={styles.controlsRow}>
            <Pressable
              onPress={call.toggleMic}
              disabled={!call.ready}
              accessibilityRole="button"
              accessibilityState={{ disabled: !call.ready }}
              accessibilityLabel={call.micMuted ? 'Unmute microphone' : 'Mute microphone'}
              style={({ pressed }) => [
                pressed ? styles.pressed : null,
                !call.ready ? styles.controlDisabled : null,
              ]}
            >
              <Glass level="float" radius={CTRL / 2} style={styles.ctrl}>
                <View style={styles.ctrlInner}>
                  <Svg
                    width={24}
                    height={24}
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke={colors.ink}
                    strokeWidth={1.8}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    {call.micMuted ? (
                      <Path d="M1 1l22 22M9 9v3a3 3 0 0 0 5 2M12 2a3 3 0 0 1 3 3v5M5 11a7 7 0 0 0 11 5M12 18v3" />
                    ) : (
                      <>
                        <Rect x={9} y={2} width={6} height={12} rx={3} />
                        <Path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
                      </>
                    )}
                  </Svg>
                </View>
              </Glass>
            </Pressable>

            {/* End call is the primary action, so it is ink — never the alert
                accent, which is a 4px bar and nothing else (§8). */}
            <Pressable
              onPress={endCall}
              accessibilityRole="button"
              accessibilityLabel="End call"
              style={({ pressed }) => [styles.endBtn, pressed ? styles.pressed : null]}
            >
              <Svg
                width={30}
                height={30}
                viewBox="0 0 24 24"
                fill="none"
                stroke="#fff"
                strokeWidth={1.9}
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <Path
                  d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2 4.2 2 2 0 0 1 4 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.2-1.2a2 2 0 0 1 2.1-.5c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z"
                  transform="rotate(135 12 12)"
                />
              </Svg>
            </Pressable>

            <Pressable
              onPress={call.switchCamera}
              disabled={!call.ready}
              accessibilityRole="button"
              accessibilityState={{ disabled: !call.ready }}
              accessibilityLabel="Switch camera"
              style={({ pressed }) => [
                pressed ? styles.pressed : null,
                !call.ready ? styles.controlDisabled : null,
              ]}
            >
              <Glass level="float" radius={CTRL / 2} style={styles.ctrl}>
                <View style={styles.ctrlInner}>
                  <Svg
                    width={24}
                    height={24}
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke={colors.ink}
                    strokeWidth={1.8}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <Path d="M23 7l-7 5 7 5zM1 5h15a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H1z" />
                  </Svg>
                </View>
              </Glass>
            </Pressable>
          </View>
        </View>
      </View>
    </FrostedCanvas>
  );
}

const styles = StyleSheet.create({
  remoteVideo: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
  // Only positioning here — <Avatar> owns its own size, radius and gradient.
  avatar: {
    position: 'absolute',
    top: '44%',
    left: '50%',
    marginLeft: -AVATAR / 2,
    marginTop: -AVATAR / 2,
  },
  selfCamBox: {
    position: 'absolute',
    top: 82,
    right: 20,
    width: 96,
    height: 132,
    borderRadius: radius.tile,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.rim,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'flex-end',
    zIndex: 3,
  },
  selfCamVideo: { width: '100%', height: '100%' },
  content: {
    flex: 1,
    position: 'relative',
    zIndex: 2,
    justifyContent: 'space-between',
    paddingHorizontal: sizes.screenHPad,
  },
  statusWrap: { alignItems: 'center' },
  // Definite width so the note's flex:1 text cannot collapse inside a
  // shrink-to-fit, centre-aligned column.
  notice: { marginTop: 10, width: '100%', maxWidth: 320 },

  lowerBlock: { alignItems: 'stretch' },
  nameBlock: { alignItems: 'center', marginBottom: space.glass },
  subtitle: { marginTop: 4 },

  controlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 18,
    paddingHorizontal: 10,
  },
  pressed: { opacity: 0.7 },
  controlDisabled: { opacity: 0.4 },
  ctrl: { width: CTRL, height: CTRL },
  // Glass draws a 1px rim, so the content box is 2px smaller than the circle.
  ctrlInner: { width: CTRL - 2, height: CTRL - 2, alignItems: 'center', justifyContent: 'center' },
  endBtn: {
    width: END,
    height: END,
    borderRadius: END / 2,
    backgroundColor: colors.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
