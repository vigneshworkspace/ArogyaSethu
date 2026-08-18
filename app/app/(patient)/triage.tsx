// Chat triage screen (§8.5 UI, §17). Wires the pure-TS orchestrator to the
// gateway SSE client + Django persistence. L1 runs on-device (a red flag
// concludes RED with NO network), L3 goes through the gateway; a gateway
// failure rolls the turn back and offers Retry with the utterance restored.

import React, { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useAuth } from '@clerk/clerk-expo';
import * as Crypto from 'expo-crypto';
import * as Network from 'expo-network';
import Svg, { Path } from 'react-native-svg';

import { ENV } from '@/config/env';
import { chatStream } from '@/api/gateway';
import { EmergencyScreen } from '@/components/triage/EmergencyScreen';
import { UrgencyCard } from '@/components/triage/UrgencyCard';
import { ScreenHeader } from '@/components/ScreenHeader';
import {
  AiBubble,
  Chip,
  Field,
  FrostedCanvas,
  GhostButton,
  Glass,
  Greeting,
  SafetyNote,
  UserBubble,
} from '@/components/frosted';
import { colors, radius, sizes, space } from '@/theme/tokens';
import { ConsentPrompt } from '@/components/ConsentPrompt';
import { t, type Lang } from '@/i18n';
import { MAX_UTTERANCE_CHARS } from '@/triage/constants';
import { GatewayL3Engine, GatewayUnavailableError } from '@/triage/llmEngine';
import { STUB_MANIFEST } from '@/triage/manifest';
import { TriageOrchestrator } from '@/triage/orchestrator';
import { DEFAULT_RULES } from '@/triage/redflags';
import { createTreeAdapter } from '@/triage/tree';
import type { TriageResult, TurnReply } from '@/triage/types';
import { HybridL3Engine } from '@/models/hybridL3Engine';
import type { ConsentState } from '@/models/llmProvider';
import { modelManager, useModelStatus } from '@/models/manager';
import { useMedGemmaLifecycle } from '@/models/useMedGemmaLifecycle';
import { persistTriageSession } from '@/sync/outbox';
import { useIsOnline } from '@/sync/useConnectivity';
import { clearPendingCough, peekPendingCough } from '@/triage/coughAttachment';
import { clearPendingPain, peekPendingPain } from '@/triage/painAttachment';

const LANG: Lang = 'en';

interface Bubble {
  role: 'patient' | 'assistant';
  text: string;
}

export default function TriageScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { getToken } = ENV.DEMO_BYPASS
    ? { getToken: async (_opts?: { template?: string }): Promise<string | null> => null }
    : useAuth();
  const online = useIsOnline();
  const medStatus = useModelStatus('llm-medgemma');

  // Release the MedGemma llama context when leaving triage (§9.3).
  useMedGemmaLifecycle();

  // Per-session consent for the offline model (NOT persisted across sessions).
  const consentRef = useRef<ConsentState>({ granted: false, declined: false });
  const [consentTick, setConsentTick] = useState(0);

  const orchRef = useRef<TriageOrchestrator | null>(null);
  const engineRef = useRef<GatewayL3Engine | null>(null);
  if (orchRef.current === null) {
    const gateway = new GatewayL3Engine(async (req, handlers) => {
      const jwt = await getToken({ template: 'backend' });
      // DEMO_BYPASS runs with no Clerk session, so getToken() is ALWAYS null:
      // refusing to call here killed every non-red-flag turn even with the
      // gateway up. Call anonymously instead (empty bearer) and let the gateway
      // decide — this pairs with its ALLOW_ANONYMOUS=1 flag. BOTH are dev-only
      // and default OFF. With DEMO_BYPASS off, a missing token stays a hard
      // error: we never silently drop auth on a real build.
      if (!jwt && !ENV.DEMO_BYPASS) throw new GatewayUnavailableError('no auth token');
      return chatStream(req, jwt ?? '', handlers);
    });
    engineRef.current = gateway;
    orchRef.current = new TriageOrchestrator({
      rules: DEFAULT_RULES,
      manifest: STUB_MANIFEST,
      tree: createTreeAdapter(),
      l3: gateway,
      sessionId: Crypto.randomUUID(),
      text: {
        redRationale: t(LANG, 'triage.redRationale'),
        fallbackRationale: t(LANG, 'triage.fallbackRationale'),
      },
    });
  }

  const medReady = medStatus.state.kind === 'downloaded' || medStatus.state.kind === 'loaded';
  const consent = consentRef.current;

  const [bubbles, setBubbles] = useState<Bubble[]>([]);
  const [streaming, setStreaming] = useState<string | null>(null);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<TriageResult | null>(null);
  const [emergencyVisible, setEmergencyVisible] = useState(false);
  const [banner, setBanner] = useState<null | 'network' | 'offline'>(null);
  const [saveState, setSaveState] = useState<'idle' | 'saved' | 'unsaved'>('idle');

  const concluded = result !== null;

  // Pain points carried in from the 3D Pain Area screen (peeked once on mount).
  const [attachedPain] = useState(() => peekPendingPain());

  const persist = useCallback(async (r: TriageResult) => {
    const cough = peekPendingCough();
    // Stamp the cough result id onto the session (§8.5) and embed the full
    // cough object in the payload (§11.1 cough_result). Audio is NEVER sent.
    const withCough: TriageResult = cough ? { ...r, coughResultId: cough.coughResultId } : r;
    try {
      await persistTriageSession(withCough, cough ?? null);
      if (cough) clearPendingCough();
      // ponytail: pain points ride along visually + clear on save; backend has
      // no pain field yet, so nothing extra is posted.
      clearPendingPain();
      setSaveState('saved');
    } catch {
      setSaveState('unsaved');
    }
  }, []);

  const acceptConsent = useCallback(() => {
    consentRef.current = { granted: true, declined: false };
    setConsentTick((n) => n + 1);
  }, []);
  const declineConsent = useCallback(() => {
    consentRef.current = { granted: false, declined: true };
    setConsentTick((n) => n + 1);
  }, []);

  const send = useCallback(async () => {
    const text = input.trim();
    if (!text || busy || concluded) return;
    const orch = orchRef.current!;
    const engine = engineRef.current!;

    setBusy(true);
    setBanner(null);
    setInput('');
    setStreaming('');
    engine.onToken = (chunk) => setStreaming((prev) => (prev ?? '') + chunk);

    let reply: TurnReply;
    try {
      reply = await orch.turn(text);
    } finally {
      engine.onToken = undefined;
      setStreaming(null);
    }

    setBubbles(orch.state.messages.map((m) => ({ ...m })));

    switch (reply.kind) {
      case 'result':
        setResult(reply.result);
        setSaveState('idle');
        if (reply.result.level === 'RED') setEmergencyVisible(true);
        void persist(reply.result);
        break;
      case 'error': {
        // Turn was rolled back — restore the utterance so Retry resends it.
        setInput(text);
        let offline = false;
        try {
          const state = await Network.getNetworkStateAsync();
          offline = state.isConnected === false;
        } catch {
          offline = false;
        }
        setBanner(offline ? 'offline' : 'network');
        break;
      }
      case 'question':
      case 'noop':
        break;
    }
    setBusy(false);
  }, [input, busy, concluded, persist]);

  const onFindDoctor = useCallback(
    (specialtyHint: string | null) => {
      router.push({
        pathname: '/(patient)/doctors',
        params: {
          specialtyHint: specialtyHint ?? '',
          // Forward the concluded session so a booking links back to it (Job 4).
          triageSessionUuid: result?.sessionId ?? '',
        },
      });
    },
    [router, result],
  );

  const sendDisabled = !input.trim() || busy || concluded;

  return (
    <FrostedCanvas style={{ paddingTop: insets.top }}>
      <ScreenHeader title="" />

      <FlatList
        style={styles.list}
        contentContainerStyle={styles.listContent}
        data={bubbles}
        keyExtractor={(_, i) => String(i)}
        ListHeaderComponent={
          <View style={styles.intro}>
            {/* The screen's one oversized element (§1 rule 2). */}
            <Greeting>{t(LANG, 'triage.title')}</Greeting>
            {/* The AI disclaimer stays visible for the whole conversation, not
                only once a result card appears (§8 — never a red panel). */}
            <SafetyNote style={styles.introNote}>{t(LANG, 'triage.disclaimer')}</SafetyNote>
          </View>
        }
        renderItem={({ item }) =>
          item.role === 'patient' ? (
            <UserBubble>{item.text}</UserBubble>
          ) : (
            <View style={styles.aiRow}>
              <AiBubble>{item.text}</AiBubble>
            </View>
          )
        }
        ListFooterComponent={
          <View>
            {streaming !== null ? (
              streaming === '' ? (
                <View style={styles.aiRow}>
                  <Glass level="heavy" radii={BUBBLE_RADII}>
                    <View style={styles.typingPad}>
                      <ActivityIndicator
                        testID="typing-indicator"
                        size="small"
                        color={colors.muted}
                      />
                    </View>
                  </Glass>
                </View>
              ) : (
                <View style={styles.aiRow}>
                  <AiBubble>{streaming}</AiBubble>
                </View>
              )
            ) : null}

            {result ? (
              <View style={styles.cardWrap}>
                <UrgencyCard result={result} onFindDoctor={onFindDoctor} lang={LANG} />
                {saveState === 'unsaved' ? (
                  <View style={styles.saveRetry} testID="save-retry-chip">
                    <SafetyNote>{t(LANG, 'triage.notSaved')}</SafetyNote>
                    <GhostButton
                      label={t(LANG, 'triage.saveRetry')}
                      onPress={() => persist(result)}
                    />
                  </View>
                ) : null}
              </View>
            ) : null}
          </View>
        }
      />

      {banner ? (
        <View style={styles.banner}>
          <SafetyNote>
            {banner === 'offline'
              ? t(LANG, 'triage.offlineHint')
              : t(LANG, 'triage.networkError')}
          </SafetyNote>
          {banner === 'network' ? (
            <View testID="retry-btn">
              <GhostButton label={t(LANG, 'triage.retry')} onPress={send} />
            </View>
          ) : null}
        </View>
      ) : null}

      {attachedPain && attachedPain.length > 0 && !concluded ? (
        <View style={styles.painChipRow}>
          <Chip tone="mute">
            {attachedPain.length} pain point{attachedPain.length === 1 ? '' : 's'} attached ·{' '}
            {attachedPain.map((p) => p.region).join(', ')}
          </Chip>
        </View>
      ) : null}

      <View style={[styles.composerWrap, { paddingBottom: insets.bottom + 12 }]}>
        <Glass level="float" radius={radius.glassSoft}>
          <View style={styles.composerRow}>
            <Field
              style={styles.input}
              value={input}
              onChangeText={setInput}
              placeholder={t(LANG, 'triage.inputPlaceholder')}
              maxLength={MAX_UTTERANCE_CHARS}
              editable={!concluded}
              multiline
            />
            <Pressable
              testID="send-btn"
              accessibilityRole="button"
              accessibilityLabel="Send"
              accessibilityState={{ disabled: sendDisabled }}
              style={[styles.sendBtn, sendDisabled && styles.sendBtnDisabled]}
              disabled={sendDisabled}
              onPress={send}
            >
              <Svg
                width={18}
                height={18}
                viewBox="0 0 24 24"
                fill="none"
                stroke={sendDisabled ? colors.faint : '#fff'}
                strokeWidth={2.2}
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <Path d="M5 12h13M12 5l7 7-7 7" />
              </Svg>
            </Pressable>
          </View>
        </Glass>
      </View>

      <ConsentPrompt
        visible={!online && medReady && !consent.granted && !consent.declined && !concluded}
        onAccept={acceptConsent}
        onDecline={declineConsent}
        lang={LANG}
      />

      {result && result.level === 'RED' ? (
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

/** Assistant bubble corners (§5) — reused by the typing indicator. */
const BUBBLE_RADII = {
  topLeft: radius.bubble,
  topRight: radius.bubble,
  bottomLeft: 8,
  bottomRight: radius.bubble,
} as const;

const styles = StyleSheet.create({
  list: { flex: 1 },
  listContent: { paddingHorizontal: sizes.screenHPad, paddingBottom: 12, gap: 11 },

  intro: { paddingTop: 4, paddingBottom: space.section },
  introNote: { marginTop: space.labelWide },

  aiRow: { alignSelf: 'flex-start', maxWidth: '88%' },
  typingPad: { paddingVertical: 17, paddingHorizontal: 20 },

  // UrgencyCard carries its own 16px horizontal margin, so cancel the list's
  // padding here rather than restyling a component outside this screen.
  cardWrap: { marginTop: space.section, marginHorizontal: -sizes.screenHPad, gap: 11 },
  saveRetry: { marginHorizontal: 16, gap: 11 },

  painChipRow: { paddingHorizontal: sizes.screenHPad, paddingBottom: 10 },
  banner: { paddingHorizontal: sizes.screenHPad, paddingBottom: 10, gap: 11 },

  composerWrap: { paddingHorizontal: sizes.screenHPad, paddingTop: 8 },
  composerRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 9, padding: 8 },
  input: {
    flex: 1,
    maxHeight: 120,
    borderWidth: 0,
    backgroundColor: 'transparent',
    paddingHorizontal: 10,
    fontSize: 15,
  },
  sendBtn: {
    width: sizes.hit,
    height: sizes.hit,
    borderRadius: sizes.hit / 2,
    backgroundColor: colors.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendBtnDisabled: { backgroundColor: 'rgba(255,255,255,0.45)' },
});
