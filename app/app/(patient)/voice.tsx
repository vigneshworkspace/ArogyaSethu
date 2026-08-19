// Voice triage screen (§10.2, T10). Wires useVoiceSession into the five states
// (connecting / listening / assistant-speaking / concluded / error) and reuses
// the SAME UrgencyCard / EmergencyScreen as chat. Offline entry is blocked with
// the §10.2 hint. Layout mirrors triage.tsx (bubbles, disclaimer, card).
//
// Frosted Care: every state has exactly one oversized element — the 40px screen
// title — and every hint, error and disclaimer is a <SafetyNote> (glass block +
// 4px alert bar), never a red panel. "End" is an ink button, not a red one.

import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Linking, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import * as Network from 'expo-network';

import { EmergencyScreen } from '@/components/triage/EmergencyScreen';
import { UrgencyCard } from '@/components/triage/UrgencyCard';
import { ScreenHeader } from '@/components/ScreenHeader';
import {
  AiBubble,
  ButtonRow,
  Chip,
  FrostedCanvas,
  GhostButton,
  Greeting,
  InkButton,
  Meta,
  SafetyNote,
  UserBubble,
} from '@/components/frosted';
import { colors, sizes, space } from '@/theme/tokens';
import { t, type Lang } from '@/i18n';
import type { VoiceErrorKind } from '@/voice/types';
import { useVoiceSession } from '@/voice/useVoiceSession';

const LANG: Lang = 'en';

function errorKey(kind: VoiceErrorKind | undefined, detail?: string): string {
  switch (kind) {
    case 'mic-permission':
      return 'voice.micDenied';
    case 'ice-failed':
      return 'voice.iceFailed';
    case 'connection-lost':
      return 'voice.connectionLost';
    case 'timeout':
      return 'voice.timeout';
    case 'not-ready':
      return 'voice.notReady';
    case 'offer-rejected':
      if (detail === 'busy') return 'voice.busy';
      if (detail === 'unauthorized' || detail === 'forbidden')
        return 'voice.connectionLost';
      return 'voice.iceFailed';
    default:
      return 'voice.connectionLost';
  }
}

export default function VoiceScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const vs = useVoiceSession();

  const net = Network.useNetworkState();
  const online = net.isConnected !== false;

  const [emergencyVisible, setEmergencyVisible] = useState(true);
  const startedRef = useRef(false);

  // Auto-start once, only if online (offline entry is gated below).
  useEffect(() => {
    if (!startedRef.current && online && vs.state === 'idle') {
      startedRef.current = true;
      void vs.start();
    }
  }, [online, vs]);

  const goText = () => router.replace('/(patient)/triage');

  // --- Offline gate (before a session starts) ---
  if (!online && (vs.state === 'idle' || vs.state === 'error')) {
    return (
      <FrostedCanvas style={{ paddingTop: insets.top }}>
        <ScreenHeader title="" />
        <View style={styles.centerFill}>
          <Greeting>{t(LANG, 'voice.title')}</Greeting>
          <View testID="voice-offline" style={styles.block}>
            <SafetyNote>{t(LANG, 'voice.offlineHint')}</SafetyNote>
          </View>
          <View testID="voice-usetext-btn" style={styles.block}>
            <GhostButton label={t(LANG, 'voice.useText')} onPress={goText} />
          </View>
        </View>
      </FrostedCanvas>
    );
  }

  // --- Concluded: reuse the chat card / emergency modal ---
  if (vs.state === 'concluded' && vs.result) {
    const result = vs.result;
    return (
      <FrostedCanvas style={{ paddingTop: insets.top }}>
        <ScreenHeader title="" />
        <View style={styles.hero}>
          <Greeting>{t(LANG, 'voice.title')}</Greeting>
        </View>
        <View style={styles.cardWrap}>
          <UrgencyCard
            result={result}
            lang={LANG}
            onFindDoctor={(specialtyHint: string | null) =>
              router.push({
                pathname: '/(patient)/doctors',
                params: { specialtyHint: specialtyHint ?? '' },
              })
            }
          />
          {vs.saveState === 'unsaved' ? (
            <View testID="voice-save-retry-chip" style={styles.saveRetry}>
              <SafetyNote>{t(LANG, 'triage.notSaved')}</SafetyNote>
              <GhostButton label={t(LANG, 'triage.saveRetry')} onPress={vs.retrySave} />
            </View>
          ) : null}
        </View>
        {result.level === 'RED' ? (
          <EmergencyScreen
            result={result}
            visible={emergencyVisible}
            lang={LANG}
            onDismiss={() => setEmergencyVisible(false)}
          />
        ) : null}
      </FrostedCanvas>
    );
  }

  // --- Error: kind-specific copy + restart / text-triage CTAs ---
  if (vs.state === 'error') {
    return (
      <FrostedCanvas style={{ paddingTop: insets.top }}>
        <ScreenHeader title="" />
        <View style={styles.centerFill}>
          <Greeting>{t(LANG, 'voice.title')}</Greeting>
          <View testID="voice-error" style={styles.block}>
            <SafetyNote>{t(LANG, errorKey(vs.errorKind, vs.errorDetail))}</SafetyNote>
          </View>
          {vs.errorKind === 'mic-permission' ? (
            <View testID="voice-open-settings-btn" style={styles.block}>
              <GhostButton
                label={t(LANG, 'voice.openSettings')}
                onPress={() => Linking.openSettings()}
              />
            </View>
          ) : null}
          <ButtonRow style={styles.block}>
            <View testID="voice-restart-btn" style={styles.rowItem}>
              <InkButton label={t(LANG, 'voice.restart')} onPress={vs.restart} />
            </View>
            <View testID="voice-usetext-btn" style={styles.rowItem}>
              <GhostButton label={t(LANG, 'voice.useText')} onPress={goText} />
            </View>
          </ButtonRow>
        </View>
      </FrostedCanvas>
    );
  }

  // --- Connecting ---
  if (vs.state === 'idle' || vs.state === 'connecting') {
    return (
      <FrostedCanvas style={{ paddingTop: insets.top }}>
        <ScreenHeader title="" />
        <View style={styles.centerFill}>
          <Greeting>{t(LANG, 'voice.title')}</Greeting>
          {/* Ink spinner, matching every other loading state in the app. */}
          <ActivityIndicator
            testID="voice-connecting"
            size="large"
            color={colors.ink}
            style={styles.block}
          />
          <Meta>{t(LANG, 'voice.connecting')}</Meta>
        </View>
      </FrostedCanvas>
    );
  }

  // --- Listening / assistant-speaking (live transcript) ---
  const speaking = vs.state === 'assistantSpeaking';
  return (
    <FrostedCanvas style={{ paddingTop: insets.top }}>
      <ScreenHeader title="" />

      <View style={styles.hero}>
        <Greeting>{t(LANG, 'voice.title')}</Greeting>
      </View>

      <View style={styles.statusRow}>
        <View
          testID="voice-indicator"
          style={[styles.dot, speaking ? styles.dotSpeaking : styles.dotListening]}
        />
        <Meta>{t(LANG, speaking ? 'voice.assistantSpeaking' : 'voice.listening')}</Meta>
      </View>

      {vs.stillThere ? (
        <View testID="voice-stillthere" style={styles.stillThere}>
          <Chip tone="warn">{t(LANG, 'voice.stillThere')}</Chip>
        </View>
      ) : null}

      <FlatList
        testID="voice-transcript"
        style={styles.list}
        contentContainerStyle={styles.listContent}
        data={vs.transcript}
        keyExtractor={(_, i) => String(i)}
        renderItem={({ item }) =>
          item.role === 'patient' ? (
            <UserBubble>{item.text}</UserBubble>
          ) : (
            <View style={styles.aiRow}>
              <AiBubble>{item.text}</AiBubble>
            </View>
          )
        }
      />

      {/* Persistent AI disclaimer for the live transcript (§17.3). */}
      <View testID="voice-disclaimer" style={styles.disclaimer}>
        <SafetyNote>{t(LANG, 'triage.disclaimer')}</SafetyNote>
      </View>

      <View style={[styles.footer, { paddingBottom: insets.bottom + 12 }]}>
        <View testID="voice-end-btn">
          <InkButton
            label={t(LANG, 'voice.end')}
            accessibilityLabel={t(LANG, 'voice.end')}
            onPress={() => {
              vs.end();
              router.back();
            }}
          />
        </View>
      </View>
    </FrostedCanvas>
  );
}

const styles = StyleSheet.create({
  centerFill: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: sizes.screenHPad,
    paddingBottom: space.major,
  },
  block: { marginTop: space.section },
  rowItem: { flex: 1 },

  hero: { paddingHorizontal: sizes.screenHPad, paddingBottom: space.section },

  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: sizes.screenHPad,
    paddingBottom: space.label,
  },
  dot: { width: 10, height: 10, borderRadius: 5 },
  dotListening: { backgroundColor: colors.accent },
  dotSpeaking: { backgroundColor: colors.ok },

  stillThere: { paddingHorizontal: sizes.screenHPad, paddingBottom: space.label },

  list: { flex: 1 },
  listContent: { paddingHorizontal: sizes.screenHPad, paddingBottom: 12, gap: 11 },
  aiRow: { alignSelf: 'flex-start', maxWidth: '88%' },

  disclaimer: { paddingHorizontal: sizes.screenHPad, paddingBottom: space.label },

  // UrgencyCard carries its own horizontal margin, so this wrapper matches it.
  cardWrap: { gap: 11 },
  saveRetry: { marginHorizontal: 16, gap: 11 },

  footer: { paddingHorizontal: sizes.screenHPad, paddingTop: space.label },
});
