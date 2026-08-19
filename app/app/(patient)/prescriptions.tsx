// Prescriptions — Frosted Care. The patient's own prescribed medications with
// dosage, schedule, prescriber and an active/ended chip, read live from
// `/api/medications/` through useHealthRecordsApi().
//
// WHY NOT `/api/prescriptions/`: that resource is the PHARMACY dispensing queue.
// pharmacy.views.PrescriptionViewSet gates every action behind
// IsDoctorOrPharmacy, so a patient account gets 403 on list/retrieve/create —
// there is no patient-facing prescription resource in this backend. The
// patient-scoped medication chart is the real equivalent, so that is what this
// screen reads.
//
// WHY THERE IS NO "REQUEST REFILL" BUTTON: the backend has no refill endpoint at
// all, and the only way to open a new queue row (POST /api/prescriptions/) is
// doctor/pharmacy-only. Queueing that POST in an outbox would be dead-lettered
// on a 403, never delivered, so a "Queued" chip would be a lie. Until a
// patient-facing refill endpoint exists the screen says so plainly and routes to
// booking a follow-up, which is a request the app can actually make.
//
// One big thing (§1 rule 2): the 40px greeting — nothing else exceeds 21px.
// Glass is earned (§1 rule 1): the medication list is the one primary block; the
// closing note is the only other panel. Rows are separated by hairlines, never
// by a card each.
import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';

import { useHealthRecordsApi } from '@/api/records';
import { ApiError, type MedicationDto } from '@/api/types';
import { useMe } from '@/api/useMe';
import { DemoBadge } from '@/components/DemoBadge';
import { ScreenHeader } from '@/components/ScreenHeader';
import { StaleBanner } from '@/components/StaleBanner';
import {
  BodyText,
  CardTitle,
  Chip,
  FrostedCanvas,
  GhostButton,
  Glass,
  Greeting,
  Hairline,
  Meta,
  SectionLabel,
  SafetyNote,
} from '@/components/frosted';
import { ENV } from '@/config/env';
import { OfflineNoCacheError, readWithCache } from '@/sync/readThrough';
import { colors, sizes, space } from '@/theme/tokens';

// Per-user so one account's medication list is never served to the next on a
// shared browser (the read-through cache is localStorage on web).
const medsCacheKey = (userId: number) => `records:medications:${userId}`;

// Joins only the parts the server actually filled in — dosage/frequency/
// prescribedBy are blank-not-null, so a naive template would print " · ".
const joinParts = (parts: string[]) => parts.filter((p) => p.trim()).join(' · ');

export default function PrescriptionsScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  // The cache key needs the account id, so the identity load gates the list load.
  const { me, loading: meLoading, error: meError, retry: retryMe } = useMe();
  const { listMedications } = useHealthRecordsApi();

  const [items, setItems] = useState<MedicationDto[] | null>(null);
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
      // No filters: a patient's own rows ARE the whole RBAC scope, and an
      // unfiltered path is also what the demo fixture matcher recognises.
      const res = await readWithCache<MedicationDto[]>(medsCacheKey(me.id), () => listMedications());
      setItems(res.data);
      setFetchedAt(res.fetchedAt);
      setFromCache(res.fromCache);
    } catch (e) {
      setItems(null);
      setFromCache(false);
      if (e instanceof OfflineNoCacheError) {
        setNoCache(true);
      } else {
        // Render the server's own words when it gave any (e.g. a 403 detail).
        setError(e instanceof ApiError ? e.detail : 'Could not load your prescriptions. Tap to retry.');
      }
    } finally {
      setLoading(false);
    }
  }, [me, listMedications]);

  useEffect(() => {
    void load();
  }, [load]);

  const findDoctor = () => router.push('/(patient)/doctors');

  if (meError) {
    return (
      <FrostedCanvas style={{ paddingTop: insets.top }}>
        <ScreenHeader title="Prescriptions" />
        <Pressable
          style={styles.center}
          onPress={retryMe}
          accessibilityRole="button"
          accessibilityLabel="Retry loading your prescriptions">
          <SafetyNote>{`${meError.detail} Tap to retry.`}</SafetyNote>
        </Pressable>
      </FrostedCanvas>
    );
  }

  if (meLoading || loading) {
    return (
      <FrostedCanvas style={{ paddingTop: insets.top }}>
        <ScreenHeader title="Prescriptions" />
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.ink} />
        </View>
      </FrostedCanvas>
    );
  }

  if (error || noCache) {
    return (
      <FrostedCanvas style={{ paddingTop: insets.top }}>
        <ScreenHeader title="Prescriptions" />
        <Pressable
          style={styles.center}
          onPress={load}
          accessibilityRole="button"
          accessibilityLabel="Retry loading your prescriptions">
          <SafetyNote>
            {error ?? 'Could not reach your prescriptions and nothing is saved on this device. Tap to retry.'}
          </SafetyNote>
        </Pressable>
      </FrostedCanvas>
    );
  }

  const meds = items ?? [];
  const activeCount = meds.filter((m) => m.active).length;

  return (
    <FrostedCanvas style={{ paddingTop: insets.top }}>
      <ScreenHeader title="Prescriptions" />

      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <Greeting>Your{'\n'}prescriptions</Greeting>

        {/* Canned fixtures must never read as a real prescription list. */}
        {ENV.DEMO_BYPASS ? (
          <View style={styles.badgeWrap}>
            <DemoBadge />
          </View>
        ) : null}
        {/* The live read failed and a previously stored list is being served. */}
        {fromCache && fetchedAt ? <View style={styles.badgeWrap}><StaleBanner fetchedAt={fetchedAt} /></View> : null}

        {meds.length === 0 ? (
          <View style={styles.empty}>
            <BodyText style={styles.emptyText}>No prescriptions yet</BodyText>
            <Meta style={styles.emptyText}>
              Medications a doctor prescribes for you appear here.
            </Meta>
            <GhostButton label="Find a doctor" onPress={findDoctor} accessibilityLabel="Find a doctor" />
          </View>
        ) : (
          <>
            <Meta style={styles.lede}>
              {meds.length} on record · {activeCount} active
            </Meta>

            <SectionLabel style={styles.sectionLabel}>Prescribed</SectionLabel>
            <Glass level="heavy" padding={space.glass}>
              {meds.map((m, i) => {
                const schedule = joinParts([m.dosage, m.frequency]);
                return (
                  <View key={m.id}>
                    {i > 0 ? <Hairline soft style={styles.rowRule} /> : null}
                    <View style={styles.row}>
                      <View style={styles.rowHead}>
                        <View style={styles.rowInfo}>
                          <CardTitle small>{m.name}</CardTitle>
                          {m.prescribedBy ? (
                            <Meta style={styles.rowMeta}>{`by ${m.prescribedBy}`}</Meta>
                          ) : (
                            <Meta style={styles.rowMeta}>Prescriber not recorded</Meta>
                          )}
                        </View>
                        <Chip tone={m.active ? 'ok' : 'mute'}>{m.active ? 'Active' : 'Ended'}</Chip>
                      </View>

                      {schedule ? <BodyText style={styles.dosage}>{schedule}</BodyText> : null}
                    </View>
                  </View>
                );
              })}
            </Glass>
          </>
        )}

        {/* Closing secondary block — states plainly what the app cannot do, and
            offers the one request it can actually send. Only meaningful once
            there is something to refill; the empty state routes there itself. */}
        {meds.length > 0 ? (
          <Glass level="soft" padding={space.glass} style={styles.closing}>
            <Meta>
              Only your care team can change a prescription. This app cannot send refill requests yet — book a
              follow-up and ask your prescriber.
            </Meta>
            <GhostButton
              label="Book a follow-up"
              onPress={findDoctor}
              style={styles.closingAction}
              accessibilityLabel="Book a follow-up with a doctor"
            />
          </Glass>
        ) : null}
      </ScrollView>
    </FrostedCanvas>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingHorizontal: sizes.screenHPad, paddingTop: 10, paddingBottom: 44 },
  // Children stretch so the SafetyNote fills the column width.
  center: { flex: 1, justifyContent: 'center', paddingHorizontal: sizes.screenHPad },

  lede: { marginTop: 12 },
  sectionLabel: { marginTop: space.section },
  badgeWrap: { marginTop: space.label },

  row: { paddingVertical: 16 },
  rowRule: { marginHorizontal: -space.glass },
  rowHead: { flexDirection: 'row', alignItems: 'flex-start', gap: 14 },
  rowInfo: { flex: 1, minWidth: 0 },
  rowMeta: { marginTop: 4 },
  dosage: { marginTop: 10 },

  empty: { alignItems: 'center', gap: 14, paddingVertical: 60 },
  emptyText: { color: colors.body, textAlign: 'center' },

  closing: { marginTop: space.section },
  closingAction: { marginTop: space.label, alignSelf: 'flex-start' },
});
