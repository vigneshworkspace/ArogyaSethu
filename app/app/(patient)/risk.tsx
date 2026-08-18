// RiskScreener — tabular multi-disease risk estimator. Five disease tabs, each a
// small clinical-input form (field defs in src/data/risk-forms.ts). Submitting
// calls POST /api/predict/{disease}/ (src/api/risk.ts) and renders the result as
// the screen's one oversized element: a 64px <MetricBlock> percentage with the
// level as an ink caption and the top contributing factors beneath it. A high
// risk score is NEVER a red panel, numeral or icon (design.md §8) — severity is
// carried by words and by the metric block's 3px track. Works offline in demo
// via demoData.ts.
import React, { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ScreenHeader } from '@/components/ScreenHeader';
import {
  BodyText,
  Field,
  FrostedCanvas,
  Glass,
  Hairline,
  InkButton,
  Meta,
  MetricBlock,
  SafetyNote,
  SectionLabel,
} from '@/components/frosted';
import { useRiskApi, type RiskFeatures, type RiskResult } from '@/api/risk';
import { riskForms, riskFormFor, type RiskDisease } from '@/data/risk-forms';
import { colors, font, radius, sizes, space } from '@/theme/tokens';

const LEVEL_LABEL: Record<RiskResult['level'], string> = {
  low: 'Low risk',
  moderate: 'Moderate risk',
  high: 'High risk',
};

// Build the default value map for a disease's fields.
function defaultsFor(disease: RiskDisease): Record<string, string | boolean> {
  const out: Record<string, string | boolean> = {};
  for (const f of riskFormFor(disease).fields) out[f.key] = f.default;
  return out;
}

export default function RiskScreenerScreen() {
  const insets = useSafeAreaInsets();
  const { predict } = useRiskApi();

  const [disease, setDisease] = useState<RiskDisease>('diabetes');
  const [values, setValues] = useState<Record<string, string | boolean>>(() =>
    defaultsFor('diabetes'),
  );
  const [result, setResult] = useState<RiskResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const form = useMemo(() => riskFormFor(disease), [disease]);

  const selectDisease = useCallback((d: RiskDisease) => {
    setDisease(d);
    setValues(defaultsFor(d));
    setResult(null);
    setError(null);
  }, []);

  const setField = useCallback((key: string, value: string | boolean) => {
    setValues((prev) => ({ ...prev, [key]: value }));
  }, []);

  const submit = useCallback(async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    setResult(null);

    // Coerce the form values into the numeric/boolean feature map the API expects.
    const features: RiskFeatures = {};
    for (const f of form.fields) {
      const raw = values[f.key];
      if (f.type === 'boolean') features[f.key] = Boolean(raw);
      else features[f.key] = Number(raw) || 0;
    }

    try {
      const res = await predict(disease, features);
      setResult(res);
    } catch {
      setError('Could not get a prediction. Please try again.');
    } finally {
      setBusy(false);
    }
  }, [busy, disease, form, values, predict]);

  return (
    <FrostedCanvas style={{ paddingTop: insets.top }}>
      <ScreenHeader title="Risk Screener" />

      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {/* Disease tabs — selected is an ink fill with white text (§1 rule 3). */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.tabScroll}
          contentContainerStyle={styles.tabScrollInner}>
          {riskForms.map((f) => {
            const active = f.disease === disease;
            return (
              <Pressable
                key={f.disease}
                onPress={() => selectDisease(f.disease)}
                accessibilityRole="button"
                accessibilityLabel={f.label}
                accessibilityState={{ selected: active }}
                style={[styles.tab, active ? styles.tabActive : styles.tabIdle]}>
                <Text style={[styles.tabText, { color: active ? '#fff' : colors.ink }]}>
                  {f.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        <SectionLabel>{form.title}</SectionLabel>
        <BodyText style={styles.formHint}>
          Enter your details for an illustrative risk estimate.
        </BodyText>

        {/* Tabular input form — the screen's primary object, so it earns glass. */}
        <Glass level="soft" style={styles.formGlass}>
          <View style={styles.formPad}>
            {form.fields.map((f, idx) => (
              <View key={f.key}>
                {idx > 0 ? <Hairline soft /> : null}
                <View style={styles.row}>
                  <BodyText style={styles.rowLabel}>{f.label}</BodyText>
                  {f.type === 'boolean' ? (
                    <Switch
                      value={Boolean(values[f.key])}
                      onValueChange={(v) => setField(f.key, v)}
                      trackColor={{ true: colors.ink, false: 'rgba(29,26,40,0.1)' }}
                      thumbColor="#fff"
                    />
                  ) : (
                    <View style={styles.inputWrap}>
                      <Field
                        style={styles.input}
                        value={String(values[f.key] ?? '')}
                        onChangeText={(v) => setField(f.key, v)}
                        keyboardType="numeric"
                        placeholder={f.placeholder}
                        accessibilityLabel={f.label}
                      />
                      {f.unit ? <Meta style={styles.unit}>{f.unit}</Meta> : null}
                    </View>
                  )}
                </View>
              </View>
            ))}
          </View>
        </Glass>

        <InkButton
          label="Estimate risk"
          onPress={submit}
          disabled={busy}
          icon={busy ? <ActivityIndicator size="small" color="#fff" /> : undefined}
          accessibilityLabel="Estimate risk"
          style={styles.submitBtn}
        />

        {error ? <SafetyNote style={styles.block}>{error}</SafetyNote> : null}

        {result ? <ResultBlock result={result} /> : null}

        {/* Screening disclaimer — glass block with a 4px alert bar, never red. */}
        <SafetyNote style={styles.footnote}>
          For screening guidance only. This is not a medical diagnosis.
        </SafetyNote>
      </ScrollView>
    </FrostedCanvas>
  );
}

/**
 * The result. The 64px percentage is the screen's ONE oversized element; the
 * level reads as an ink caption beside it and the 3px track carries the
 * magnitude, so a high score never needs a red fill.
 */
function ResultBlock({ result }: { result: RiskResult }) {
  const pct = Math.round(result.risk * 100);
  return (
    <View style={styles.result}>
      <MetricBlock
        label="Estimated risk"
        value={`${pct}%`}
        captionTop={LEVEL_LABEL[result.level]}
        captionBottom={`Model ${result.modelVersion}${result.stub ? ' · demo' : ''}`}
        captionBottomColor={colors.body}
        trackPct={pct}
      />

      {result.topFactors.length > 0 ? (
        <View style={styles.factors}>
          <SectionLabel>Top contributing factors</SectionLabel>
          {result.topFactors.map((f) => (
            <View key={f} style={styles.factorRow}>
              <View style={styles.factorDot} />
              <BodyText style={styles.factorText}>{f}</BodyText>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingHorizontal: sizes.screenHPad, paddingTop: 6, paddingBottom: 56 },

  tabScroll: { marginHorizontal: -sizes.screenHPad, marginBottom: space.section },
  tabScrollInner: { paddingHorizontal: sizes.screenHPad, gap: 9 },
  tab: {
    minHeight: sizes.hit,
    justifyContent: 'center',
    paddingHorizontal: 18,
    borderRadius: radius.pill,
  },
  tabActive: { backgroundColor: colors.ink },
  tabIdle: { backgroundColor: 'rgba(255,255,255,0.5)', borderWidth: 1, borderColor: colors.rim },
  tabText: { fontFamily: font.bodyMed, fontSize: 14 },

  formHint: { color: colors.body, marginBottom: space.labelWide },

  formGlass: { marginBottom: space.section },
  formPad: { paddingHorizontal: space.glass },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    minHeight: 58,
  },
  rowLabel: { flex: 1, paddingRight: 12 },
  inputWrap: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  input: { minWidth: 76, textAlign: 'right' },
  unit: { minWidth: 40, color: colors.muted },

  submitBtn: { marginBottom: space.section },
  block: { marginBottom: space.section },

  result: { marginBottom: space.major },
  factors: { marginTop: space.section },
  factorRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 26 },
  factorDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.accent },
  factorText: { flex: 1, color: colors.body },

  footnote: { marginTop: space.label },
});
