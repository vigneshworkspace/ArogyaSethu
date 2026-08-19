// Health Records — Frosted Care. Read-only view of the patient's own chart:
// visits, medications, allergies and lab results, read live from the four
// patient-scoped Django endpoints through useHealthRecordsApi(). Reached from
// the Home quick-access grid (not a tab root → has a back button).
//
// HONESTY CONSTRAINTS (this screen used to render a fabricated chart from
// src/data/health-records.ts — never reintroduce one):
//   - Every value here comes from the server. There is NO vitals resource in
//     this backend (no blood pressure / heart rate / SpO2 / temperature, and no
//     height / weight / BMI / blood group column anywhere in clinical.models),
//     so the screen shows no vitals at all rather than inventing them.
//   - "Conditions" likewise has no endpoint; a diagnosis only exists on a
//     visit row, so it is shown there.
//   - An empty section renders an explicit "none on record" line.
//
// getHealthRecordsBundle() rejects on the FIRST failed request, so the screen
// shows one error state instead of a partly-loaded chart that could read as a
// complete one. The read-through cache is keyed by user id: on web it is backed
// by localStorage, so a globally-keyed chart would leak between accounts on a
// shared browser.
//
// One big thing (§1 rule 2): the 64px active-medication count. Nothing else on
// the screen exceeds 21px, and there is no second numeral at display size.
// Glass is earned (§1 rule 1): two panels only — the medication list (the
// primary object) and the closing privacy note. Every other section is bare on
// the canvas, separated by hairlines.
import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useHealthRecordsApi, type HealthRecordsBundle } from '@/api/records';
import {
  ApiError,
  type AllergyDto,
  type AllergySeverity,
  type HealthRecordDto,
  type LabResultDto,
  type MedicationDto,
} from '@/api/types';
import { useMe } from '@/api/useMe';
import { DemoBadge } from '@/components/DemoBadge';
import { ScreenHeader } from '@/components/ScreenHeader';
import { StaleBanner } from '@/components/StaleBanner';
import {
  BodyText,
  CardTitle,
  Chip,
  FrostedCanvas,
  Glass,
  Hairline,
  Meta,
  MetricBlock,
  SafetyNote,
  SectionLabel,
  type ChipTone,
} from '@/components/frosted';
import { ENV } from '@/config/env';
import { OfflineNoCacheError, readWithCache } from '@/sync/readThrough';
import { colors, font, sizes, space } from '@/theme/tokens';

// Severity and abnormal labs never get a red or amber panel (§8): the worst they
// get is a `warn` chip, plus a SafetyNote bar for severe allergies.
const ALLERGY_TONE: Record<AllergySeverity, ChipTone> = { severe: 'warn', moderate: 'warn', mild: 'mute' };

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

// Joins only the parts the server actually filled in — every text column on
// these models is blank-not-null, so a naive template would print " · ".
const joinParts = (parts: (string | null | undefined)[], sep = ' · ') =>
  parts.filter((p): p is string => Boolean(p && p.trim())).join(sep);

// Per-user so one account's chart is never served to the next on a shared
// browser (the read-through cache is localStorage on web).
const chartCacheKey = (userId: number) => `records:health:${userId}`;

const EMPTY_LINES = {
  medications: 'No medications on record',
  allergies: 'No allergies on record',
  visits: 'No visits on record',
  labResults: 'No lab results on record',
} as const;

export default function HealthRecordsScreen() {
  const insets = useSafeAreaInsets();
  // The chart cache key needs the account id, so the identity load gates the
  // record load rather than running beside it.
  const { me, loading: meLoading, error: meError, retry: retryMe } = useMe();
  const { getHealthRecordsBundle } = useHealthRecordsApi();

  const [bundle, setBundle] = useState<HealthRecordsBundle | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [fetchedAt, setFetchedAt] = useState<string | null>(null);
  const [fromCache, setFromCache] = useState(false);
  const [noCache, setNoCache] = useState(false); // fetch failed + nothing cached

  const load = useCallback(async () => {
    if (!me) return; // still resolving the account, or it failed — see meError
    setLoading(true);
    setError(null);
    setNoCache(false);
    try {
      // No patient id: a patient's own rows ARE the whole RBAC scope, and an
      // unfiltered path is also what the demo fixture matcher recognises.
      const res = await readWithCache<HealthRecordsBundle>(chartCacheKey(me.id), () =>
        getHealthRecordsBundle(),
      );
      setBundle(res.data);
      setFetchedAt(res.fetchedAt);
      setFromCache(res.fromCache);
    } catch (e) {
      setBundle(null);
      setFromCache(false);
      if (e instanceof OfflineNoCacheError) {
        setNoCache(true);
      } else {
        // Render the server's own words when it gave any (e.g. a 403 detail).
        setError(e instanceof ApiError ? e.detail : 'Could not load your records. Tap to retry.');
      }
    } finally {
      setLoading(false);
    }
  }, [me, getHealthRecordsBundle]);

  useEffect(() => {
    void load();
  }, [load]);

  if (meError) {
    return (
      <FrostedCanvas style={{ paddingTop: insets.top }}>
        <ScreenHeader title="Health Records" />
        <Pressable
          style={styles.center}
          onPress={retryMe}
          accessibilityRole="button"
          accessibilityLabel="Retry loading your records">
          <SafetyNote>{`${meError.detail} Tap to retry.`}</SafetyNote>
        </Pressable>
      </FrostedCanvas>
    );
  }

  if (meLoading || loading) {
    return (
      <FrostedCanvas style={{ paddingTop: insets.top }}>
        <ScreenHeader title="Health Records" />
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.ink} />
        </View>
      </FrostedCanvas>
    );
  }

  if (error || noCache) {
    return (
      <FrostedCanvas style={{ paddingTop: insets.top }}>
        <ScreenHeader title="Health Records" />
        <Pressable
          style={styles.center}
          onPress={load}
          accessibilityRole="button"
          accessibilityLabel="Retry loading your records">
          <SafetyNote>
            {error ?? 'Could not reach your records and nothing is saved on this device. Tap to retry.'}
          </SafetyNote>
        </Pressable>
      </FrostedCanvas>
    );
  }

  const visits = bundle?.visits ?? [];
  const medications = bundle?.medications ?? [];
  const allergies = bundle?.allergies ?? [];
  const labResults = bundle?.labResults ?? [];

  const activeMeds = medications.filter((m) => m.active);
  const severeAllergies = allergies.filter((a) => a.severity === 'severe');
  const chartIsEmpty =
    visits.length === 0 && medications.length === 0 && allergies.length === 0 && labResults.length === 0;

  const renderMedication = (m: MedicationDto, i: number) => (
    <View key={m.id}>
      {i > 0 ? <Hairline soft style={styles.rowRule} /> : null}
      <View style={styles.row}>
        <View style={styles.rowInfo}>
          <CardTitle small>{m.name}</CardTitle>
          {joinParts([m.dosage, m.frequency]) ? (
            <Meta style={styles.rowMeta}>{joinParts([m.dosage, m.frequency])}</Meta>
          ) : null}
          {m.prescribedBy ? <Meta style={styles.rowFaint}>{`Prescribed by ${m.prescribedBy}`}</Meta> : null}
        </View>
        <Chip tone={m.active ? 'ok' : 'mute'}>{m.active ? 'Active' : 'Ended'}</Chip>
      </View>
    </View>
  );

  const renderAllergy = (a: AllergyDto, i: number) => (
    <View key={a.id}>
      {i > 0 ? <Hairline soft /> : null}
      <View style={styles.row}>
        <View style={styles.rowInfo}>
          <CardTitle small>{a.allergen}</CardTitle>
          {a.reaction ? <Meta style={styles.rowMeta}>{a.reaction}</Meta> : null}
        </View>
        <Chip tone={ALLERGY_TONE[a.severity]}>{cap(a.severity)}</Chip>
      </View>
    </View>
  );

  // There is no "conditions" resource — a diagnosis only exists on a visit row,
  // so it titles the visit when the server recorded one.
  const renderVisit = (v: HealthRecordDto, i: number) => {
    const subtitle = joinParts([v.diagnosis ? v.visitType : '', v.provider]);
    return (
      <View key={v.id}>
        {i > 0 ? <Hairline soft /> : null}
        <View style={styles.row}>
          <View style={styles.rowInfo}>
            <CardTitle small>{v.diagnosis || v.visitType || 'Visit'}</CardTitle>
            {subtitle ? <Meta style={styles.rowMeta}>{subtitle}</Meta> : null}
            {v.summary ? <Meta style={styles.rowMeta}>{v.summary}</Meta> : null}
            {/* visitDate is a calendar date (YYYY-MM-DD), not an instant —
                formatting it as local time would shift it by a day. */}
            <Meta style={styles.rowFaint}>{v.visitDate}</Meta>
          </View>
        </View>
      </View>
    );
  };

  const renderLabResult = (l: LabResultDto, i: number) => {
    // `value` is a string column (it holds "negative" as well as "12.4").
    const reading = joinParts([joinParts([l.value, l.unit], ' '), l.referenceRange ? `ref ${l.referenceRange}` : '']);
    return (
      <View key={l.id}>
        {i > 0 ? <Hairline soft /> : null}
        <View style={styles.labRow}>
          <View style={styles.rowInfo}>
            <CardTitle small>{l.testName}</CardTitle>
            {reading ? <Meta style={styles.rowMeta}>{reading}</Meta> : null}
            {/* resultDate is a calendar date (YYYY-MM-DD), not an instant —
                formatting it as local time would shift it by a day. */}
            <Meta style={styles.rowFaint}>{l.resultDate}</Meta>
          </View>
          <Chip tone={l.abnormal ? 'warn' : 'ok'}>{l.abnormal ? 'Abnormal' : 'Normal'}</Chip>
        </View>
      </View>
    );
  };

  return (
    <FrostedCanvas style={{ paddingTop: insets.top }}>
      <ScreenHeader title="Health Records" />

      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {/* Canned fixtures must never read as a real chart. */}
        {ENV.DEMO_BYPASS ? (
          <View style={styles.badgeWrap}>
            <DemoBadge />
          </View>
        ) : null}
        {/* The live read failed and a previously stored chart is being served. */}
        {fromCache && fetchedAt ? <StaleBanner fetchedAt={fetchedAt} /> : null}

        {chartIsEmpty ? (
          <View style={styles.empty}>
            <BodyText style={styles.emptyText}>No records yet</BodyText>
            <Meta style={styles.emptyText}>
              Visits, medications, allergies and lab results appear here once a doctor adds them.
            </Meta>
          </View>
        ) : (
          <>
            {/* The screen's one oversized element: how much medication is live. */}
            <MetricBlock
              label="Active medications"
              value={String(activeMeds.length)}
              captionTop={medications.length > 0 ? `of ${medications.length} on record` : 'none on record'}
              captionBottom={medications.length > 0 ? 'currently being taken' : undefined}
              trackPct={
                medications.length > 0 ? (activeMeds.length / medications.length) * 100 : undefined
              }
              facts={[
                { k: 'Visits', v: String(visits.length) },
                { k: 'Allergies', v: String(allergies.length) },
                { k: 'Lab results', v: String(labResults.length) },
              ]}
            />

            {/* Primary object on glass: the medication list. */}
            <SectionLabel style={styles.sectionLabel}>Medications</SectionLabel>
            <Glass level="heavy" padding={space.glass}>
              {medications.length === 0 ? (
                <Meta>{EMPTY_LINES.medications}</Meta>
              ) : (
                medications.map(renderMedication)
              )}
            </Glass>

            {/* Everything below is a list — bare on the canvas, hairlines only. */}
            <SectionLabel style={styles.sectionLabel}>Allergies</SectionLabel>
            {severeAllergies.length > 0 ? (
              <SafetyNote style={styles.safety}>
                {`Tell every clinician before treatment: ${severeAllergies
                  .map((a) => (a.reaction ? `${a.allergen} (${a.reaction.toLowerCase()})` : a.allergen))
                  .join(', ')}.`}
              </SafetyNote>
            ) : null}
            {allergies.length === 0 ? (
              <Meta>{EMPTY_LINES.allergies}</Meta>
            ) : (
              <View>
                {allergies.map(renderAllergy)}
                <Hairline />
              </View>
            )}

            <SectionLabel style={styles.sectionLabel}>Visits</SectionLabel>
            {visits.length === 0 ? (
              <Meta>{EMPTY_LINES.visits}</Meta>
            ) : (
              <View>
                {visits.map(renderVisit)}
                <Hairline />
              </View>
            )}

            <SectionLabel style={styles.sectionLabel}>Lab results</SectionLabel>
            {labResults.length === 0 ? (
              <Meta>{EMPTY_LINES.labResults}</Meta>
            ) : (
              <View>
                {labResults.map(renderLabResult)}
                <Hairline />
              </View>
            )}
          </>
        )}

        {/* Closing secondary block — only earned once there is a chart to
            qualify (patient sees own rows; a doctor sees their patients'). */}
        {chartIsEmpty ? null : (
          <Glass level="soft" padding={space.glass} style={styles.closing}>
            <Meta>Records are private to you and the doctors you consult.</Meta>
          </Glass>
        )}
      </ScrollView>
    </FrostedCanvas>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingHorizontal: sizes.screenHPad, paddingTop: 6, paddingBottom: 44 },
  // Children stretch so the SafetyNote fills the column width.
  center: { flex: 1, justifyContent: 'center', paddingHorizontal: sizes.screenHPad },

  sectionLabel: { marginTop: space.section },

  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14 },
  labRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 14, paddingVertical: 14 },
  rowInfo: { flex: 1, minWidth: 0 },
  rowRule: { marginHorizontal: -space.glass },
  rowMeta: { marginTop: 4 },
  rowFaint: { fontFamily: font.body, fontSize: 12, color: colors.muted, marginTop: 4 },

  safety: { marginBottom: 6 },
  badgeWrap: { marginBottom: 12 },

  empty: { alignItems: 'center', gap: 12, paddingVertical: 60 },
  emptyText: { color: colors.body, textAlign: 'center' },

  closing: { marginTop: space.section },
});
