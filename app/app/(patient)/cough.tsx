// Patient cough screening (Task 12). Records 5–10 s via expo-audio, analyzes it
// ON-DEVICE (D5 — audio never uploaded), and lets the patient attach the result
// to their triage session. The recorded file is deleted after analysis.
//
// Frosted Care: the 40px title is the ONE oversized element (§1 rule 2); the
// level meter and the result are the only two glass blocks (§1 rule 1); Record /
// Analyze / Attach are ink buttons, and every hint, error and disclaimer is a
// <SafetyNote> — never a red panel. A stub result keeps its <DemoBadge/>.

import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import {
  AudioModule,
  RecordingPresets,
  setAudioModeAsync,
  useAudioRecorder,
  useAudioRecorderState,
} from 'expo-audio';
import * as Crypto from 'expo-crypto';
import * as FileSystem from 'expo-file-system/legacy';

import { modelManager } from '@/models/manager';
import type { CoughResult } from '@/models/types';
import { AudioDecodeError } from '@/models/preprocess/audio';
import { ProbabilityBars } from '@/components/ProbabilityBars';
import { AiDisclaimer } from '@/components/AiDisclaimer';
import { DemoBadge } from '@/components/DemoBadge';
import { RecordingMeter, meterToLevel } from '@/components/RecordingMeter';
import { ScreenHeader } from '@/components/ScreenHeader';
import {
  BodyText,
  CardTitle,
  FrostedCanvas,
  Glass,
  Greeting,
  InkButton,
  SafetyNote,
  SectionLabel,
} from '@/components/frosted';
import { colors, sizes, space } from '@/theme/tokens';
import { setPendingCough, type AttachedCoughResult } from '@/triage/coughAttachment';
import { appendToCachedList, cacheKeys } from '@/sync/cache';
import { t, type Lang } from '@/i18n';

const LANG: Lang = 'en';
const MIN_SECONDS = 5;
const MAX_SECONDS = 10;

// HIGH_QUALITY preset already selects .m4a + MPEG-4/AAC on both platforms; we
// only narrow it to the 16 kHz mono 64 kbps profile the cough model expects and
// switch metering on for the level meter.
const RECORD_OPTIONS = {
  ...RecordingPresets.HIGH_QUALITY,
  extension: '.m4a',
  sampleRate: 16000,
  numberOfChannels: 1,
  bitRate: 64000,
  isMeteringEnabled: true,
};

export default function CoughScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();

  const recorder = useAudioRecorder(RECORD_OPTIONS);
  const recorderState = useAudioRecorderState(recorder, 100);
  const recording = recorderState.isRecording;
  const level = meterToLevel(recorderState.metering);

  // `seconds` is state (not derived) so the last duration survives stop — the
  // min-length check reads it after recording ends.
  const [seconds, setSeconds] = useState(0);
  const [audioUri, setAudioUri] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<CoughResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attached, setAttached] = useState(false);

  useEffect(() => {
    if (recording) setSeconds(Math.floor((recorderState.durationMillis ?? 0) / 1000));
  }, [recording, recorderState.durationMillis]);

  const stop = useCallback(async () => {
    if (!recorder.isRecording) return;
    try {
      await recorder.stop();
      setAudioUri(recorder.uri);
    } catch {
      setError(t(LANG, 'cough.processError'));
    }
  }, [recorder]);

  const start = useCallback(async () => {
    setError(null);
    setResult(null);
    setAudioUri(null);
    setAttached(false);
    const perm = await AudioModule.requestRecordingPermissionsAsync();
    if (!perm.granted) {
      setError(t(LANG, 'xray.permissionDenied'));
      return;
    }
    try {
      await setAudioModeAsync({ playsInSilentMode: true, allowsRecording: true });
      await recorder.prepareToRecordAsync();
      recorder.record();
      setSeconds(0);
    } catch {
      setError(t(LANG, 'cough.processError'));
    }
  }, [recorder]);

  // Auto-stop at MAX_SECONDS.
  useEffect(() => {
    if (recording && seconds >= MAX_SECONDS) void stop();
  }, [recording, seconds, stop]);

  const analyze = useCallback(async () => {
    if (!audioUri || busy) return;
    setBusy(true);
    setError(null);
    try {
      const adapter = modelManager.getCoughAdapter();
      const r = await adapter.predict(audioUri);
      setResult(r);
      // Local records list (§7) — metadata only.
      await appendToCachedList(cacheKeys.coughRecords('me'), {
        ...r,
        createdAt: new Date().toISOString(),
      }).catch(() => {});
    } catch (err) {
      setError(err instanceof AudioDecodeError ? t(LANG, 'cough.processError') : String(err));
    } finally {
      // Delete the recorded audio — nothing to upload (D5 hygiene).
      await FileSystem.deleteAsync(audioUri, { idempotent: true }).catch(() => {});
      setBusy(false);
    }
  }, [audioUri, busy]);

  const attach = useCallback(() => {
    if (!result) return;
    const payload: AttachedCoughResult = {
      coughResultId: Crypto.randomUUID(),
      riskIndicators: result.riskIndicators,
      modelVersion: result.modelVersion,
      stub: result.stub,
      createdAt: new Date().toISOString(),
    };
    setPendingCough(payload);
    setAttached(true);
    router.push('/(patient)/triage');
  }, [result, router]);

  const analyzeDisabled = !audioUri || busy || seconds < MIN_SECONDS;

  return (
    <FrostedCanvas style={{ paddingTop: insets.top }}>
      <ScreenHeader title="" />
      <ScrollView contentContainerStyle={styles.scrollInner}>
        {/* The screen's one oversized element (§1 rule 2). */}
        <Greeting>{t(LANG, 'cough.title')}</Greeting>
        <BodyText style={styles.hint}>{t(LANG, 'cough.recordHint')}</BodyText>

        <Glass level="soft" padding={space.glass} style={styles.meterGlass}>
          <View style={styles.meterInner}>
            <RecordingMeter level={recording ? level : 0} />
            <CardTitle>{seconds}s</CardTitle>
          </View>
        </Glass>

        <View testID="cough-record">
          <InkButton
            label={recording ? 'Stop' : 'Record'}
            accessibilityLabel={recording ? 'Stop recording' : 'Start recording'}
            onPress={() => (recording ? void stop() : void start())}
          />
        </View>

        {seconds > 0 && seconds < MIN_SECONDS && !recording ? (
          <View testID="too-short" style={styles.block}>
            <SafetyNote>{t(LANG, 'cough.tooShort')}</SafetyNote>
          </View>
        ) : null}

        {audioUri ? (
          <View testID="cough-analyze" style={styles.block}>
            <InkButton
              label={t(LANG, 'cough.analyze')}
              accessibilityLabel={t(LANG, 'cough.analyze')}
              disabled={analyzeDisabled}
              onPress={() => void analyze()}
              icon={busy ? <ActivityIndicator size="small" color="#fff" /> : undefined}
            />
          </View>
        ) : null}

        {error ? <SafetyNote style={styles.block}>{error}</SafetyNote> : null}

        {result ? (
          <Glass level="soft" padding={space.glass} style={styles.resultGlass}>
            <View style={styles.resultHeaderRow}>
              <SectionLabel style={styles.resultTitle}>{t(LANG, 'cough.result')}</SectionLabel>
              {/* A stub result must never read as a real one (§17.4). */}
              {result.stub ? <DemoBadge lang={LANG} /> : null}
            </View>
            <ProbabilityBars probabilities={result.riskIndicators} color={colors.accent} />
            {/* Existing safety copy — kept as the disclaimer carrier (§17.3). */}
            <AiDisclaimer lang={LANG} />
            <View testID="cough-attach" style={styles.attachBtn}>
              <InkButton
                label={attached ? t(LANG, 'cough.attached') : t(LANG, 'cough.attach')}
                accessibilityLabel={attached ? t(LANG, 'cough.attached') : t(LANG, 'cough.attach')}
                onPress={attach}
              />
            </View>
          </Glass>
        ) : null}
      </ScrollView>
    </FrostedCanvas>
  );
}

const styles = StyleSheet.create({
  scrollInner: { paddingHorizontal: sizes.screenHPad, paddingTop: 4, paddingBottom: 48 },

  hint: { color: colors.body, marginTop: space.labelWide, marginBottom: space.section },

  meterGlass: { marginBottom: space.section },
  meterInner: { alignItems: 'center', gap: 12 },

  block: { marginTop: space.section },

  resultGlass: { marginTop: space.major },
  resultHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: space.label,
  },
  resultTitle: { marginBottom: 0 },
  attachBtn: { marginTop: space.section },
});
