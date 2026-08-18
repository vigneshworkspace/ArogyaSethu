// Health Records — Frosted Care. Read-only view of the patient's vitals,
// conditions, medications, allergies and lab results. Reached from the Home
// quick-access grid (not a tab root → has a back button). Demo data from
// src/data/health-records.ts.
//
// One big thing (§1 rule 2): the 64px active-medication count. Nothing else on
// the screen exceeds 21px, and there is no second numeral at display size.
// Glass is earned (§1 rule 1): three panels only — the vitals block (the
// primary object), the medication list, and the closing privacy note. Every
// other section is bare on the canvas, separated by hairlines.
import React from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ScreenHeader } from '@/components/ScreenHeader';
import {
  CardTitle,
  Chip,
  Facts,
  FrostedCanvas,
  Glass,
  Hairline,
  Meta,
  MetricBlock,
  SafetyNote,
  SectionLabel,
  type ChipTone,
} from '@/components/frosted';
import { colors, font, sizes, space } from '@/theme/tokens';
import {
  allergies,
  conditions,
  labResults,
  medications,
  patientSummary,
  vitals,
  type AllergySeverity,
  type LabFlag,
} from '@/data/health-records';

// Severity and lab flags never get a red or amber panel (§8): the worst they
// get is a `warn` chip, plus a SafetyNote bar for high-severity allergies.
const ALLERGY_TONE: Record<AllergySeverity, ChipTone> = { high: 'warn', moderate: 'warn', low: 'mute' };
const LAB_TONE: Record<LabFlag, ChipTone> = { normal: 'ok', high: 'warn', low: 'warn' };

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export default function HealthRecordsScreen() {
  const insets = useSafeAreaInsets();

  const activeMeds = medications.filter((m) => m.active);
  const activePct = medications.length > 0 ? (activeMeds.length / medications.length) * 100 : 0;
  const highAllergies = allergies.filter((a) => a.severity === 'high');

  return (
    <FrostedCanvas style={{ paddingTop: insets.top }}>
      <ScreenHeader title="Health Records" />

      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {/* The screen's one oversized element: how much medication is live. */}
        <MetricBlock
          label="Active medications"
          value={String(activeMeds.length)}
          captionTop={`of ${medications.length} on record`}
          captionBottom="currently being taken"
          trackPct={activePct}
          facts={[
            { k: 'Age', v: String(patientSummary.age) },
            { k: 'Sex', v: patientSummary.sex },
            { k: 'Blood', v: patientSummary.bloodGroup },
          ]}
        />

        {/* Primary object on glass: the latest reading of everything measured. */}
        <SectionLabel style={styles.sectionLabel}>Latest vitals</SectionLabel>
        <Glass level="heavy" padding={space.glass}>
          <View style={styles.vitalsGrid}>
            {vitals.map((v) => (
              <View key={v.key} style={styles.vitalCell}>
                <Meta style={styles.vitalLabel}>{v.label}</Meta>
                <View style={styles.vitalValueRow}>
                  <CardTitle>{v.value}</CardTitle>
                  <Meta style={styles.vitalUnit}>{v.unit}</Meta>
                </View>
              </View>
            ))}
          </View>
          <Hairline soft style={styles.innerRule} />
          <Facts
            items={[
              { k: 'Height', v: patientSummary.height },
              { k: 'Weight', v: patientSummary.weight },
              { k: 'BMI', v: patientSummary.bmi },
            ]}
          />
        </Glass>

        {/* Primary list block on glass. */}
        <SectionLabel style={styles.sectionLabel}>Medications</SectionLabel>
        <Glass level="heavy" padding={space.glass}>
          {medications.map((m, i) => (
            <View key={m.id}>
              {i > 0 ? <Hairline soft style={styles.rowRule} /> : null}
              <View style={styles.row}>
                <View style={styles.rowInfo}>
                  <CardTitle small>{m.name}</CardTitle>
                  <Meta style={styles.rowMeta}>
                    {m.dosage} · {m.schedule}
                  </Meta>
                  <Meta style={styles.rowFaint}>{m.since}</Meta>
                </View>
                <Chip tone={m.active ? 'ok' : 'mute'}>{m.active ? 'Active' : 'Ended'}</Chip>
              </View>
            </View>
          ))}
        </Glass>

        {/* Everything below is a list — bare on the canvas, hairlines only. */}
        <SectionLabel style={styles.sectionLabel}>Conditions</SectionLabel>
        <View>
          {conditions.map((c, i) => (
            <View key={c.id}>
              {i > 0 ? <Hairline soft /> : null}
              <View style={styles.row}>
                <View style={styles.rowInfo}>
                  <CardTitle small>{c.name}</CardTitle>
                  <Meta style={styles.rowMeta}>{c.since}</Meta>
                </View>
                <Chip tone="mute">{c.status}</Chip>
              </View>
            </View>
          ))}
          <Hairline />
        </View>

        <SectionLabel style={styles.sectionLabel}>Allergies</SectionLabel>
        {highAllergies.length > 0 ? (
          <SafetyNote style={styles.safety}>
            {`Tell every clinician before treatment: ${highAllergies
              .map((a) => `${a.name} (${a.reaction.toLowerCase()})`)
              .join(', ')}.`}
          </SafetyNote>
        ) : null}
        <View>
          {allergies.map((a, i) => (
            <View key={a.id}>
              {i > 0 ? <Hairline soft /> : null}
              <View style={styles.row}>
                <View style={styles.rowInfo}>
                  <CardTitle small>{a.name}</CardTitle>
                  <Meta style={styles.rowMeta}>{a.reaction}</Meta>
                </View>
                <Chip tone={ALLERGY_TONE[a.severity]}>{cap(a.severity)}</Chip>
              </View>
            </View>
          ))}
          <Hairline />
        </View>

        <SectionLabel style={styles.sectionLabel}>Lab results</SectionLabel>
        <View>
          {labResults.map((l, i) => (
            <View key={l.id}>
              {i > 0 ? <Hairline soft /> : null}
              <View style={styles.labRow}>
                <View style={styles.rowInfo}>
                  <CardTitle small>{l.name}</CardTitle>
                  <Meta style={styles.rowMeta}>
                    {l.value} · normal {l.range}
                  </Meta>
                  <Meta style={styles.rowFaint}>{l.date}</Meta>
                </View>
                <Chip tone={LAB_TONE[l.flag]}>{cap(l.flag)}</Chip>
              </View>
            </View>
          ))}
          <Hairline />
        </View>

        {/* Closing secondary block. */}
        <Glass level="soft" padding={space.glass} style={styles.closing}>
          <Meta>Records are private to you and the doctors you consult.</Meta>
        </Glass>
      </ScrollView>
    </FrostedCanvas>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingHorizontal: sizes.screenHPad, paddingTop: 6, paddingBottom: 44 },

  sectionLabel: { marginTop: space.section },

  vitalsGrid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 18 },
  vitalCell: { width: '50%' },
  vitalLabel: { fontSize: 12, marginBottom: 4 },
  vitalValueRow: { flexDirection: 'row', alignItems: 'baseline', gap: 5 },
  vitalUnit: { fontSize: 12, color: colors.muted },
  innerRule: { marginVertical: space.glass },

  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14 },
  labRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 14, paddingVertical: 14 },
  rowInfo: { flex: 1, minWidth: 0 },
  rowRule: { marginHorizontal: -space.glass },
  rowMeta: { marginTop: 4 },
  rowFaint: { fontFamily: font.body, fontSize: 12, color: colors.muted, marginTop: 4 },

  safety: { marginBottom: 6 },

  closing: { marginTop: space.section },
});
