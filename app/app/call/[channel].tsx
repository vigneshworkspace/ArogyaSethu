// Video call screen — the design's call UI, driven by real Agora RTC.
//
// The engine lives in `@/video/useAgoraCall`; this file is presentation plus
// wiring. `call.ready` is false on web (react-native-agora ships no web build,
// so metro maps it to a no-op stub that React cannot render as a component) and
// whenever no Agora App ID is configured. In both cases the screen falls back
// to the static avatar/placeholder design instead of <RtcSurfaceView>, so it
// stays crash-proof on web and in Expo Go.
import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import Svg, { Path, Rect, Circle } from 'react-native-svg';
import { LinearGradient } from 'expo-linear-gradient';
import { RenderModeType, RtcSurfaceView } from 'react-native-agora';

import { colors, font, gradients } from '@/theme/tokens';
import { useAgoraCall } from '@/video/useAgoraCall';
import { formatElapsed } from '@/video/token';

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

  const statusLabel = (() => {
    switch (call.status) {
      case 'connected':
        return call.remoteUid === null
          ? `● ${formatElapsed(elapsed)} · Waiting for ${name}`
          : `● ${formatElapsed(elapsed)} · Connected`;
      case 'connecting':
        return '● Connecting…';
      case 'reconnecting':
        return '● Reconnecting…';
      case 'failed':
        return '● Call failed';
      case 'ended':
        return '● Call ended';
      default:
        return '● Preparing…';
    }
  })();

  const showRemoteVideo = call.ready && call.remoteUid !== null;
  const showLocalVideo = call.ready && !call.cameraOff && call.status !== 'ended';

  return (
    <View style={styles.container}>
      {/* Full-screen dark gradient backdrop */}
      <LinearGradient
        colors={['#20305e', '#0A1330']}
        locations={[0, 0.7]}
        start={{ x: 0.5, y: 0 }}
        end={{ x: 0.5, y: 1 }}
        style={styles.backgroundGradient}
      />

      {showRemoteVideo ? (
        <RtcSurfaceView
          canvas={{ uid: call.remoteUid!, renderMode: RenderModeType.RenderModeHidden }}
          style={styles.remoteVideo}
        />
      ) : (
        /* Large centered gradient avatar with initials — the pre-connect state */
        <LinearGradient
          colors={gradients.doctorBadge}
          start={{ x: 0, y: 0 }}
          end={{ x: 0.4, y: 1 }}
          style={styles.avatar}
        >
          <Text style={styles.avatarText}>{initialsOf(name)}</Text>
        </LinearGradient>
      )}

      {/* Self-cam preview box */}
      <View style={styles.selfCamBox}>
        {showLocalVideo ? (
          <RtcSurfaceView
            canvas={{ uid: 0, renderMode: RenderModeType.RenderModeHidden }}
            style={styles.selfCamVideo}
          />
        ) : (
          <Svg width={60} height={60} viewBox="0 0 24 24" fill="rgba(255,255,255,.5)">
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
        {/* Status pill */}
        <View style={styles.statusPillWrapper}>
          <View style={styles.statusPill}>
            <Text style={styles.statusText}>{statusLabel}</Text>
          </View>
          {call.error ? <Text style={styles.errorText}>{call.error}</Text> : null}
        </View>

        <View style={styles.lowerBlock}>
          {/* Callee name + subtitle */}
          <View style={styles.nameBlock}>
            <Text style={styles.calleeName}>{name}</Text>
            <Text style={styles.calleeSubtitle}>{subtitle}</Text>
          </View>

          {/* Controls: mic / end-call / camera */}
          <View style={styles.controlsRow}>
            <Pressable
              style={[styles.controlBtnSecondary, !call.ready && styles.controlDisabled]}
              onPress={call.toggleMic}
              disabled={!call.ready}
              accessibilityRole="button"
              accessibilityState={{ disabled: !call.ready }}
              accessibilityLabel={call.micMuted ? 'Unmute microphone' : 'Mute microphone'}
            >
              <Svg
                width={24}
                height={24}
                viewBox="0 0 24 24"
                fill="none"
                stroke="#fff"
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
            </Pressable>

            <Pressable
              style={styles.controlBtnPrimary}
              onPress={endCall}
              accessibilityRole="button"
              accessibilityLabel="End call"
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
              style={[styles.controlBtnSecondary, !call.ready && styles.controlDisabled]}
              onPress={call.switchCamera}
              disabled={!call.ready}
              accessibilityRole="button"
              accessibilityState={{ disabled: !call.ready }}
              accessibilityLabel="Switch camera"
            >
              <Svg
                width={24}
                height={24}
                viewBox="0 0 24 24"
                fill="none"
                stroke="#fff"
                strokeWidth={1.8}
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <Path d="M23 7l-7 5 7 5zM1 5h15a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H1z" />
              </Svg>
            </Pressable>
          </View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0A1330' },
  backgroundGradient: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
  remoteVideo: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
  avatar: {
    position: 'absolute',
    top: '44%',
    left: '50%',
    width: 120,
    height: 120,
    borderRadius: 60,
    marginLeft: -60,
    marginTop: -60,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.6,
    shadowOffset: { width: 0, height: 24 },
    shadowRadius: 40,
    elevation: 12,
  },
  avatarText: { fontFamily: font.headingXl, fontSize: 44, color: 'rgba(255,255,255,0.92)' },
  selfCamBox: {
    position: 'absolute',
    top: 82,
    right: 20,
    width: 96,
    height: 132,
    borderRadius: 18,
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,.25)',
    backgroundColor: '#26335c',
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
    paddingHorizontal: 24,
  },
  statusPillWrapper: { alignItems: 'center' },
  statusPill: {
    backgroundColor: 'rgba(255,255,255,.14)',
    paddingVertical: 6,
    paddingHorizontal: 14,
    borderRadius: 999,
  },
  statusText: { color: '#fff', fontSize: 12.5, fontWeight: '600' },
  errorText: {
    color: '#FFD9D2',
    fontSize: 12,
    marginTop: 8,
    textAlign: 'center',
    maxWidth: 280,
  },
  lowerBlock: { alignItems: 'stretch' },
  nameBlock: { alignItems: 'center', marginBottom: 20 },
  calleeName: { fontFamily: font.heading, fontSize: 22, color: '#fff', marginBottom: 4 },
  calleeSubtitle: { fontSize: 13, color: 'rgba(255,255,255,.7)' },
  controlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 18,
    paddingHorizontal: 10,
  },
  controlBtnSecondary: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: 'rgba(255,255,255,.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  controlDisabled: { opacity: 0.4 },
  controlBtnPrimary: {
    width: 76,
    height: 76,
    borderRadius: 38,
    backgroundColor: colors.danger,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: colors.danger,
    shadowOpacity: 0.7,
    shadowOffset: { width: 0, height: 16 },
    shadowRadius: 34,
    elevation: 10,
  },
});
