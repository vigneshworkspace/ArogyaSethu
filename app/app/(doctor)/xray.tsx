// Doctor X-ray screening (Task 11). On-device Swin inference — the image is
// preprocessed and classified locally and NEVER uploaded (D5). Only metadata
// (label + probabilities + modelVersion) may be saved to a patient record.
//
// Frosted Care (design.md): the ONE oversized element is the 64px <MetricBlock>
// numeral carrying the top confidence. The radiograph itself is never tinted or
// overlaid — it sits inside a heavy-glass frame with `overflow: 'hidden'`, on the
// bare pixels the clinician needs to read. The AI disclaimer and every error are
// <SafetyNote>s (4px alert bar), never red text or an amber panel (§8); a stub
// result reads as <Chip tone="warn">. Inference and its thresholds are untouched.

import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import Svg, { Path } from 'react-native-svg';
import * as ImagePicker from 'expo-image-picker';

import { modelManager } from '@/models/manager';
import type { XrayResult } from '@/models/types';
import { PreprocessError } from '@/models/preprocess/image';
import { useDjangoApi } from '@/api/django';
import { useIsOnline } from '@/sync/useConnectivity';
import { ProbabilityBars } from '@/components/ProbabilityBars';
import { ScreenHeader } from '@/components/ScreenHeader';
import {
  ButtonRow,
  Chip,
  FrostedCanvas,
  Glass,
  MetricBlock,
  Meta,
  SafetyNote,
  SectionLabel,
} from '@/components/frosted';
import { colors, font, sizes, space, type } from '@/theme/tokens';
import { t, type Lang } from '@/i18n';

const LANG: Lang = 'en';

// Demo screening shown by default so the full screen (result card + confidence
// bars + Save action) is visible before any image is picked. Replaced by a real
// on-device inference once the clinician analyzes an image. `stub: true` so the
// DEMO badge renders.
const DEMO_RESULT: XrayResult = {
  label: 'Pneumonia',
  probabilities: { Pneumonia: 0.68, 'Pleural effusion': 0.16, Normal: 0.11, Nodule: 0.05 },
  modelVersion: 'demo',
  stub: true,
};

export default function DoctorXrayScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const params = useLocalSearchParams<{ patientId?: string }>();
  const { request } = useDjangoApi();
  const online = useIsOnline();

  const [imageUri, setImageUri] = useState<string | null>(null);
  const [result, setResult] = useState<XrayResult | null>(DEMO_RESULT);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saveMsg, setSaveMsg] = useState<string | null>(null);

  const pick = useCallback(async (fromCamera: boolean) => {
    setError(null);
    setResult(null);
    const perm = fromCamera
      ? await ImagePicker.requestCameraPermissionsAsync()
      : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      setError(t(LANG, 'xray.permissionDenied'));
      return;
    }
    const res = fromCamera
      ? await ImagePicker.launchCameraAsync({ quality: 1 })
      : await ImagePicker.launchImageLibraryAsync({
          mediaTypes: ImagePicker.MediaTypeOptions.Images,
          quality: 1,
        });
    if (res.canceled || !res.assets || res.assets.length === 0) return;
    setImageUri(res.assets[0].uri);
  }, []);

  const analyze = useCallback(async () => {
    if (!imageUri || busy) return;
    setBusy(true);
    setError(null);
    try {
      const adapter = modelManager.getXrayAdapter();
      const r = await adapter.predict(imageUri);
      setResult(r);
    } catch (err) {
      setError(err instanceof PreprocessError ? t(LANG, 'xray.readError') : String(err));
    } finally {
      setBusy(false);
    }
  }, [imageUri, busy]);

  const save = useCallback(async () => {
    if (!result || !online) return;
    // Optional link to a patient record; null when opened without one.
    const patientId = params.patientId ? params.patientId : null;
    // Confidence for the predicted label, falling back to the top probability.
    const values = Object.values(result.probabilities);
    const confidence = result.probabilities[result.label] ?? (values.length ? Math.max(...values) : 0);
    // METADATA ONLY — the image URI / bytes are NEVER sent (D5). We keep just
    // the source filename for provenance, not the pixels.
    const filename = imageUri ? imageUri.split('/').pop() ?? null : null;
    setSaveMsg(null);
    try {
      await request('/api/xray-screenings/', {
        method: 'POST',
        body: JSON.stringify({
          patientId,
          label: result.label,
          confidence,
          probabilities: result.probabilities,
          modelVersion: result.modelVersion,
          isStub: result.stub,
          metadata: filename ? { filename } : {},
        }),
      });
      // The endpoint now exists — Save persists the screening and confirms.
      setSaveMsg('Screening saved to patient record.');
      router.push('/(doctor)');
    } catch {
      setSaveMsg('Could not save the screening — please try again.');
    }
  }, [result, online, params.patientId, imageUri, request, router]);

  // Display-only mirror of the confidence `save()` already sends. No threshold,
  // no ranking and no inference behaviour is derived from this.
  const probValues = result ? Object.values(result.probabilities) : [];
  const topProb = result
    ? result.probabilities[result.label] ?? (probValues.length ? Math.max(...probValues) : 0)
    : 0;
  const topPct = Math.max(0, Math.min(100, Math.round(topProb * 100)));

  return (
    <FrostedCanvas style={{ paddingTop: insets.top }}>
      <ScreenHeader title={t(LANG, 'xray.title')} />

      <ScrollView
        style={styles.content}
        contentContainerStyle={[styles.scrollInner, { paddingBottom: insets.bottom + 40 }]}
        showsVerticalScrollIndicator={false}>
        {/* ── the radiograph: framed in glass, never tinted ───────── */}
        <Glass level="heavy" style={styles.imageFrame}>
          <View style={styles.imageInner}>
            {imageUri ? (
              <Image source={{ uri: imageUri }} style={styles.preview} resizeMode="contain" />
            ) : (
              <Svg width={150} height={180} viewBox="0 0 24 24" fill="none" stroke="rgba(29,26,40,0.14)" strokeWidth={1} strokeLinecap="round">
                <Path d="M8 3v4M16 3v4M6 7h12l-1 4H7zM7 11c-1 3-1 7 0 10M17 11c1 3 1 7 0 10M9 12v9M15 12v9M9 14h6M9 17h6" />
              </Svg>
            )}
          </View>
        </Glass>

        {/* Source actions. Hand-rolled rather than <GhostButton> only because the
            primitives carry no `testID` passthrough and these are E2E hooks. */}
        <ButtonRow style={styles.actionsRow}>
          <Pressable
            testID="xray-pick"
            style={({ pressed }) => [styles.ghostBtn, styles.flex1, pressed && styles.ghostBtnPressed]}
            accessibilityRole="button"
            accessibilityLabel={t(LANG, 'xray.pick')}
            onPress={() => void pick(false)}>
            <Text style={styles.ghostBtnText}>{t(LANG, 'xray.pick')}</Text>
          </Pressable>
          <Pressable
            testID="xray-shoot"
            style={({ pressed }) => [styles.ghostBtn, styles.flex1, pressed && styles.ghostBtnPressed]}
            accessibilityRole="button"
            accessibilityLabel={t(LANG, 'xray.shoot')}
            onPress={() => void pick(true)}>
            <Text style={styles.ghostBtnText}>{t(LANG, 'xray.shoot')}</Text>
          </Pressable>
        </ButtonRow>

        {imageUri ? (
          <Pressable
            testID="xray-analyze"
            style={({ pressed }) => [styles.inkBtn, pressed && styles.inkBtnPressed, busy && styles.disabled]}
            disabled={busy}
            accessibilityRole="button"
            accessibilityLabel={t(LANG, 'xray.analyze')}
            accessibilityState={{ disabled: busy }}
            onPress={() => void analyze()}>
            {busy ? <ActivityIndicator color="#fff" /> : <Text style={styles.inkBtnText}>{t(LANG, 'xray.analyze')}</Text>}
          </Pressable>
        ) : null}

        {error ? <SafetyNote style={styles.note}>{error}</SafetyNote> : null}

        {result ? (
          <>
            {/* ── the ONE oversized element ─────────────────────────── */}
            <MetricBlock
              label={t(LANG, 'xray.result')}
              value={`${topPct}%`}
              captionTop={result.label}
              captionBottom="confidence"
              captionBottomColor={colors.body}
              trackPct={topPct}
              style={styles.metric}
            />

            <Glass level="soft" padding={space.glass}>
              <View style={styles.breakdownHead}>
                <SectionLabel style={styles.tightLabel}>Confidence</SectionLabel>
                {result.stub ? <Chip tone="warn">{t(LANG, 'demoBadge')}</Chip> : null}
              </View>
              <ProbabilityBars probabilities={result.probabilities} color={colors.accent} />
            </Glass>

            <SafetyNote style={styles.note}>{t(LANG, 'disclaimer.ai')}</SafetyNote>
          </>
        ) : null}

        {result ? (
          <Pressable
            testID="xray-save"
            style={({ pressed }) => [styles.inkBtn, styles.saveBtn, pressed && styles.inkBtnPressed, !online && styles.disabled]}
            disabled={!online}
            accessibilityRole="button"
            accessibilityLabel={online ? t(LANG, 'xray.save') : t(LANG, 'offline.actionDisabled')}
            accessibilityState={{ disabled: !online }}
            onPress={() => void save()}>
            <Text style={styles.inkBtnText}>
              {online ? t(LANG, 'xray.save') : t(LANG, 'offline.actionDisabled')}
            </Text>
          </Pressable>
        ) : null}
        {saveMsg ? <Meta style={styles.saveMsg}>{saveMsg}</Meta> : null}
      </ScrollView>
    </FrostedCanvas>
  );
}

const styles = StyleSheet.create({
  content: { flex: 1 },
  scrollInner: { paddingHorizontal: sizes.screenHPad, paddingTop: 20 },
  flex1: { flex: 1 },

  imageFrame: { overflow: 'hidden' },
  // The clinical pixels: no wash, no tint, no overlay above this view.
  imageInner: { height: 230, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  preview: { width: '100%', height: '100%' },

  actionsRow: { marginTop: space.section },

  // design.md §6 button spec, inlined so the testIDs survive.
  ghostBtn: {
    height: sizes.buttonHeight,
    borderRadius: sizes.buttonRadius,
    borderWidth: 1,
    borderColor: colors.rimBright,
    backgroundColor: 'rgba(255,255,255,0.6)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 18,
  },
  ghostBtnPressed: { backgroundColor: 'rgba(255,255,255,0.78)' },
  ghostBtnText: { ...type.button, color: colors.ink },
  inkBtn: {
    height: sizes.buttonHeight,
    borderRadius: sizes.buttonRadius,
    backgroundColor: colors.ink,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 18,
    marginTop: space.label,
  },
  inkBtnPressed: { backgroundColor: colors.primaryMid },
  inkBtnText: { ...type.button, color: '#FFFFFF' },
  disabled: { opacity: 0.5 },

  note: { marginTop: space.label },
  metric: { marginTop: space.section, marginBottom: space.section },
  breakdownHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: space.label,
  },
  tightLabel: { marginBottom: 0 },

  saveBtn: { marginTop: space.section },
  saveMsg: { textAlign: 'center', marginTop: 10, fontFamily: font.body },
});
