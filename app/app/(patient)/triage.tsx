// Chat triage screen (§8.5 UI, §17). Wires the pure-TS orchestrator to the
// gateway SSE client + Django persistence. L1 runs on-device (a red flag
// concludes RED with NO network), L3 goes through the gateway; a gateway
// failure rolls the turn back and offers Retry with the utterance restored.
//
// The conversation itself is @/components/chat — the SAME ChatThread/ChatComposer
// the Care Assistant uses. Everything triage-specific (attachment chip, urgency
// card, emergency screen, consent modal, network banner) composes AROUND the
// thread through its header/footer slots; there is no forked chat UI here.
//
// Two things the screen feeds the brain that it previously threw away:
//   * ATTACHMENTS — the cough screening result and the points marked on the 3D
//     body were read only when the session was persisted, so the model deciding
//     the urgency never saw them. `collectAttachments` now hands them to the
//     orchestrator as features + one plain-language line (§8.5).
//   * AUTH — persistTriageSession() posted with no Authorization header, so every
//     save 401'd and every session read "not saved" forever. It now gets the same
//     Clerk bearer the gateway call already mints.

import React, { useCallback, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useAuth } from '@clerk/clerk-expo';
import * as Crypto from 'expo-crypto';
import * as Network from 'expo-network';

import { ENV } from '@/config/env';
import { chatStream } from '@/api/gateway';
import { DemoBadge } from '@/components/DemoBadge';
import { EmergencyScreen } from '@/components/triage/EmergencyScreen';
import { UrgencyCard } from '@/components/triage/UrgencyCard';
import { ScreenHeader } from '@/components/ScreenHeader';
import { ChatComposer, ChatThread, type ChatTurn } from '@/components/chat';
import {
  Chip,
  FrostedCanvas,
  GhostButton,
  Greeting,
  SafetyNote,
} from '@/components/frosted';
import { sizes, space } from '@/theme/tokens';
import { ConsentPrompt } from '@/components/ConsentPrompt';
import { t, type Lang } from '@/i18n';
import { MAX_UTTERANCE_CHARS } from '@/triage/constants';
import { GatewayL3Engine, GatewayUnavailableError } from '@/triage/llmEngine';
import { STUB_MANIFEST } from '@/triage/manifest';
import { TriageOrchestrator, type TriageAttachments } from '@/triage/orchestrator';
import { DEFAULT_RULES } from '@/triage/redflags';
import { createTreeAdapter } from '@/triage/tree';
import type { FeatureMap, TriageResult, TurnReply } from '@/triage/types';
import type { ConsentState } from '@/models/llmProvider';
import { useModelStatus } from '@/models/manager';
import { useMedGemmaLifecycle } from '@/models/useMedGemmaLifecycle';
import { persistTriageSession } from '@/sync/outbox';
import { useIsOnline } from '@/sync/useConnectivity';
import { clearPendingCough, peekPendingCough } from '@/triage/coughAttachment';
import { clearPendingPain, peekPendingPain } from '@/triage/painAttachment';

const LANG: Lang = 'en';

/** 3D marker levels are 1..5 (BodyModel3D.shared PAIN_LABELS); the manifest's
 *  `pain_severity` feature is the 0..10 scale the chat extractor also writes. */
const PAIN_LEVEL_TO_SEVERITY = 2;

/**
 * What the patient brought in from the cough screen and the 3D Pain Area screen,
 * in the two shapes the L3 layer can actually use: `features` (dumped into the
 * system prompt as structured findings) and one patient-voiced `summary` line
 * (which is what the model reads reliably).
 *
 * Read fresh on every turn rather than once on mount — this screen stays mounted
 * while the user visits the cough / pain screens and comes back.
 */
function collectAttachments(): TriageAttachments | null {
  const cough = peekPendingCough();
  const pain = peekPendingPain();
  if (!cough && (!pain || pain.length === 0)) return null;

  const features: FeatureMap = {};
  const lines: string[] = [];

  if (cough) {
    // A completed cough screening implies a cough: reuse the manifest's own
    // `cough` feature instead of inventing a parallel concept.
    features.cough = true;
    features.cough_screening = true;
    features.cough_screening_stub = cough.stub;
    const indicators = Object.entries(cough.riskIndicators)
      .sort((a, b) => b[1] - a[1])
      .map(([key, value]) => `${key.replace(/_/g, ' ')} ${value.toFixed(2)}`)
      .join(', ');
    // A stub screening is announced as worthless rather than quietly passed on —
    // otherwise the model anchors on invented numbers (§17.4).
    lines.push(
      cough.stub
        ? 'I ran the cough screening, but it used a demo model, so its scores mean nothing.'
        : `I ran the cough screening${indicators ? `; it scored ${indicators}` : ''}.`,
    );
  }

  if (pain && pain.length > 0) {
    const worst = pain.reduce((a, b) => (b.level > a.level ? b : a));
    features.pain_severity = worst.level * PAIN_LEVEL_TO_SEVERITY;
    features.pain_points = pain.length;
    features.pain_regions = pain.map((p) => p.region).join(', ');
    lines.push(
      `I marked pain on the body model at ${pain
        .map((p) => `${p.region} (${p.levelLabel})`)
        .join(', ')}.`,
    );
  }

  return { features, summary: lines.join(' ') };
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
      getAttachments: collectAttachments,
    });
  }

  const medReady = medStatus.state.kind === 'downloaded' || medStatus.state.kind === 'loaded';
  const consent = consentRef.current;

  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const [streaming, setStreaming] = useState<string | null>(null);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<TriageResult | null>(null);
  const [emergencyVisible, setEmergencyVisible] = useState(false);
  const [banner, setBanner] = useState<null | 'network' | 'offline'>(null);
  const [saveState, setSaveState] = useState<'idle' | 'saved' | 'unsaved'>('idle');

  const concluded = result !== null;

  // Pain points carried in from the 3D Pain Area screen (peeked once on mount,
  // for the chip only — the orchestrator re-reads them on every turn).
  const [attachedPain] = useState(() => peekPendingPain());

  const persist = useCallback(
    async (r: TriageResult) => {
      const cough = peekPendingCough();
      // Stamp the cough result id onto the session (§8.5) and embed the full
      // cough object in the payload (§11.1 cough_result). Audio is NEVER sent.
      const withCough: TriageResult = cough ? { ...r, coughResultId: cough.coughResultId } : r;
      try {
        // The token getter is what makes this actually save: the POST used to go
        // out unauthenticated and Django answered 401 every single time.
        await persistTriageSession(withCough, cough ?? null, () =>
          getToken({ template: 'backend' }),
        );
        if (cough) clearPendingCough();
        // ponytail: pain points ride along visually + clear on save; backend has
        // no pain field yet, so nothing extra is posted.
        clearPendingPain();
        setSaveState('saved');
      } catch {
        setSaveState('unsaved');
      }
    },
    [getToken],
  );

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
    // Streamed prose drives the typing bubble ONLY; the verdict comes from the
    // gateway's terminal result frame (see triage/llmEngine.ts).
    engine.onToken = (chunk) => setStreaming((prev) => (prev ?? '') + chunk);

    let reply: TurnReply;
    try {
      reply = await orch.turn(text);
    } finally {
      engine.onToken = undefined;
      setStreaming(null);
    }

    setTurns(orch.state.messages.map((m) => ({ role: m.role, text: m.text })));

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

  return (
    <FrostedCanvas style={{ paddingTop: insets.top }}>
      <ScreenHeader title="" />

      <ChatThread
        turns={turns}
        streaming={streaming}
        header={
          <View style={styles.intro}>
            {/* The screen's one oversized element (§1 rule 2). */}
            <Greeting>{t(LANG, 'triage.title')}</Greeting>
            {/* The AI disclaimer stays visible for the whole conversation, not
                only once a result card appears (§8 — never a red panel). */}
            <SafetyNote style={styles.introNote}>{t(LANG, 'triage.disclaimer')}</SafetyNote>
          </View>
        }
        footer={
          result ? (
            <View style={styles.cardWrap}>
              <UrgencyCard result={result} onFindDoctor={onFindDoctor} lang={LANG} />
              {/* A canned verdict — the gateway's keyless fallback, or the local
                  unparseable-output fallback — is never shown as a model answer. */}
              {result.usedStub ? (
                <View style={styles.cardAside}>
                  <DemoBadge lang={LANG} />
                </View>
              ) : null}
              {saveState === 'unsaved' ? (
                <View style={styles.cardAside} testID="save-retry-chip">
                  <SafetyNote>{t(LANG, 'triage.notSaved')}</SafetyNote>
                  <GhostButton
                    label={t(LANG, 'triage.saveRetry')}
                    onPress={() => persist(result)}
                  />
                </View>
              ) : null}
            </View>
          ) : null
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

      <ChatComposer
        value={input}
        onChangeText={setInput}
        onSend={send}
        placeholder={t(LANG, 'triage.inputPlaceholder')}
        maxLength={MAX_UTTERANCE_CHARS}
        disabled={concluded}
        busy={busy}
        style={{ paddingBottom: insets.bottom + 12 }}
      />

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

const styles = StyleSheet.create({
  intro: { paddingBottom: space.section },
  introNote: { marginTop: space.labelWide },

  // UrgencyCard carries its own 16px horizontal margin, so cancel the thread's
  // padding here rather than restyling a component outside this screen.
  cardWrap: { marginTop: space.section, marginHorizontal: -sizes.screenHPad, gap: 11 },
  cardAside: { marginHorizontal: 16, gap: 11 },

  painChipRow: { paddingHorizontal: sizes.screenHPad, paddingBottom: 10 },
  banner: { paddingHorizontal: sizes.screenHPad, paddingBottom: 10, gap: 11 },
});
