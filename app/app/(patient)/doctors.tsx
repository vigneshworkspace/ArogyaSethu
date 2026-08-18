// Find a doctor — Frosted Care. §7 order: greeting → search (speciality +
// location filters) → the matched doctors as the one primary list block on
// glass, hairline-separated. One big thing (§1 rule 2): the 40px greeting.
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';

import { useDoctorsApi } from '@/api/doctors';
import { formatLocal } from '@/api/time';
import type { DoctorMatchDto } from '@/api/types';
import { PortalTabBar } from '@/components/PortalTabBar';
import { patientTabs } from '@/components/patientTabs';
import { StaleBanner } from '@/components/StaleBanner';
import {
  BodyText,
  CardTitle,
  Chip,
  Field,
  FrostedCanvas,
  Glass,
  Greeting,
  Hairline,
  Meta,
  SafetyNote,
  SectionLabel,
} from '@/components/frosted';
import { ENV } from '@/config/env';
import { getJson, setJson } from '@/lib/persist';
import { cacheKeys, OfflineNoCacheError, readWithCache } from '@/sync/readThrough';
import { useIsOnline } from '@/sync/useConnectivity';
import { colors, font, radius, sizes, space } from '@/theme/tokens';

const SPECIALTIES = [
  'General Practitioner',
  'Cardiologist',
  'Neurologist',
  'Pediatrician',
  'Dermatologist',
  'Orthopedic Surgeon',
  'Oncologist',
  'Gastroenterologist',
  'Gynecologist',
  'Psychiatrist',
];

// Persisted last-used location filter (Task 2). Stored via src/lib/persist so it
// survives reloads on web and falls back to memory elsewhere.
const FILTER_STORAGE_KEY = 'patient.doctors.filter';
type SavedFilter = { city: string; pincode: string };
const EMPTY_FILTER: SavedFilter = { city: '', pincode: '' };

/** Selection is ink, not colour (§1 rule 3); the resting state is a rimmed pill. */
function FilterChip({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: active }}
      style={({ pressed }) => [
        styles.filterChip,
        active ? styles.filterChipActive : null,
        pressed ? styles.filterChipPressed : null,
      ]}>
      <Text style={[styles.filterChipText, active ? styles.filterChipTextActive : null]}>{label}</Text>
    </Pressable>
  );
}

export default function DoctorsScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { specialtyHint, triageSessionUuid } = useLocalSearchParams<{
    specialtyHint?: string;
    triageSessionUuid?: string;
  }>();
  const { matchDoctors } = useDoctorsApi();

  // Demo runs with no backend but the request layer returns canned data, so
  // treat it as "online with data" for both the cache read and action-gating.
  const connectivityOnline = useIsOnline();
  const isOnline = ENV.DEMO_BYPASS || connectivityOnline;

  const hint = specialtyHint ? String(specialtyHint) : '';
  const [speciality, setSpeciality] = useState<string>(hint || 'All');
  // Prefill the last-used city + pincode filter (read once, synchronously).
  const [city, setCity] = useState<string>(() => getJson<SavedFilter>(FILTER_STORAGE_KEY, EMPTY_FILTER).city);
  const [pincode, setPincode] = useState<string>(() => getJson<SavedFilter>(FILTER_STORAGE_KEY, EMPTY_FILTER).pincode);
  const [doctors, setDoctors] = useState<DoctorMatchDto[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fetchedAt, setFetchedAt] = useState<string | null>(null);
  const [fromCache, setFromCache] = useState(false);
  const [noCache, setNoCache] = useState(false); // offline + nothing cached yet

  // A specialtyHint not in the canonical list still shows as an active chip.
  const chips = useMemo(() => {
    const base = ['All', ...SPECIALTIES];
    if (hint && !base.includes(hint)) return ['All', hint, ...SPECIALTIES];
    return base;
  }, [hint]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    setNoCache(false);
    const cityQ = city.trim();
    const pincodeQ = pincode.trim();
    try {
      const key = cacheKeys.doctorsMatch(speciality, cityQ, pincodeQ);
      const res = await readWithCache<DoctorMatchDto[]>(key, () =>
        matchDoctors({
          speciality: speciality === 'All' ? undefined : speciality,
          city: cityQ || undefined,
          pincode: pincodeQ || undefined,
        }),
      );
      setDoctors(res.data);
      setFetchedAt(res.fetchedAt);
      setFromCache(res.fromCache);
      // Remember the last-used location filter for next visit.
      setJson<SavedFilter>(FILTER_STORAGE_KEY, { city: cityQ, pincode: pincodeQ });
    } catch (e) {
      if (e instanceof OfflineNoCacheError) {
        setDoctors(null);
        setFromCache(false);
        setNoCache(true);
      } else {
        setError('Could not load doctors. Tap to retry.');
      }
    } finally {
      setLoading(false);
    }
  }, [matchDoctors, speciality, city, pincode]);

  useEffect(() => {
    void load();
  }, [load]);

  const openDoctor = (id: number) => {
    if (!isOnline) return; // Booking needs a live connection.
    router.push({
      pathname: '/(patient)/doctor/[id]',
      params: { id: String(id), triageSessionUuid: triageSessionUuid ?? '' },
    });
  };

  return (
    <FrostedCanvas style={{ paddingTop: insets.top }}>
      <Greeting style={styles.title}>Find a{'\n'}doctor</Greeting>

      {/* Speciality chips */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipRow} contentContainerStyle={styles.chipRowInner}>
        {chips.map((c) => (
          <FilterChip key={c} label={c} active={speciality === c} onPress={() => setSpeciality(c)} />
        ))}
      </ScrollView>

      {/* City + pincode filters */}
      <View style={styles.filterRow}>
        <Field
          style={styles.input}
          placeholder="City"
          value={city}
          onChangeText={setCity}
          onSubmitEditing={load}
          returnKeyType="search"
          accessibilityLabel="Filter by city"
        />
        <Field
          style={styles.input}
          placeholder="Pincode"
          value={pincode}
          onChangeText={setPincode}
          onSubmitEditing={load}
          keyboardType="number-pad"
          returnKeyType="search"
          accessibilityLabel="Filter by pincode"
        />
      </View>

      {/* Serving cached results because the live fetch failed / device offline. */}
      {fromCache && fetchedAt ? <View style={styles.bannerWrap}><StaleBanner fetchedAt={fetchedAt} /></View> : null}

      {/* Booking is disabled offline — make that clear once we have results. */}
      {!isOnline && !noCache ? (
        <View style={styles.bannerWrap}>
          <SafetyNote>You&apos;re offline — booking a doctor needs an internet connection.</SafetyNote>
        </View>
      ) : null}

      {loading ? (
        <ActivityIndicator style={styles.spinner} size="large" color={colors.ink} />
      ) : error ? (
        <Pressable
          style={styles.center}
          onPress={load}
          accessibilityRole="button"
          accessibilityLabel="Retry loading doctors">
          <SafetyNote>{error}</SafetyNote>
        </Pressable>
      ) : noCache ? (
        <Pressable
          style={styles.center}
          onPress={load}
          accessibilityRole="button"
          accessibilityLabel="Retry loading doctors">
          <SafetyNote>You&apos;re offline and no saved results are available. Tap to retry.</SafetyNote>
        </Pressable>
      ) : doctors && doctors.length === 0 ? (
        <View style={styles.center}>
          <BodyText style={styles.emptyText}>No doctors found for these filters</BodyText>
        </View>
      ) : (
        <ScrollView contentContainerStyle={[styles.listInner, { paddingBottom: sizes.tabBarHeight + space.major }]}>
          <SectionLabel>Doctors</SectionLabel>
          <Glass level="heavy" padding={space.glass}>
            {(doctors ?? []).map((d, i) => (
              <View key={d.id}>
                {i > 0 ? <Hairline soft style={styles.rowRule} /> : null}
                <Pressable
                  style={({ pressed }) => [
                    styles.row,
                    !isOnline && styles.rowDisabled,
                    pressed && isOnline ? styles.rowPressed : null,
                  ]}
                  onPress={() => openDoctor(d.id)}
                  disabled={!isOnline}
                  accessibilityRole="button"
                  accessibilityLabel={`${d.name}, ${d.speciality}`}
                  accessibilityState={{ disabled: !isOnline }}
                >
                  <View style={styles.rowHead}>
                    <CardTitle small style={styles.rowName}>{d.name}</CardTitle>
                    <Meta>Rated {d.rating}</Meta>
                  </View>
                  <Meta style={styles.rowMeta}>{d.speciality}</Meta>
                  <Meta style={styles.rowMeta} numberOfLines={1}>
                    {d.hospitalName} · {d.city}
                  </Meta>
                  <Chip tone={d.nextFreeSlot ? 'ok' : 'mute'} style={styles.rowChip}>
                    {d.nextFreeSlot ? `Next free: ${formatLocal(d.nextFreeSlot.startsAt)}` : 'No slots available'}
                  </Chip>
                  {!isOnline ? <Meta style={styles.rowMeta}>Booking unavailable offline</Meta> : null}
                </Pressable>
              </View>
            ))}
          </Glass>
        </ScrollView>
      )}

      <PortalTabBar items={patientTabs} />
    </FrostedCanvas>
  );
}

const styles = StyleSheet.create({
  title: { marginHorizontal: sizes.screenHPad, marginTop: 10, marginBottom: space.section },

  chipRow: { maxHeight: sizes.hit + 8, flexGrow: 0 },
  chipRowInner: { paddingHorizontal: sizes.screenHPad, gap: 9, alignItems: 'center' },
  filterChip: {
    minHeight: sizes.hit,
    justifyContent: 'center',
    paddingHorizontal: 17,
    borderRadius: radius.pill,
    backgroundColor: 'rgba(255,255,255,0.55)',
    borderWidth: 1,
    borderColor: colors.rimBright,
  },
  filterChipActive: { backgroundColor: colors.ink, borderColor: colors.ink },
  filterChipPressed: { opacity: 0.8 },
  filterChipText: { fontFamily: font.bodyMed, fontSize: 13, color: colors.body },
  filterChipTextActive: { color: '#fff' },

  filterRow: { flexDirection: 'row', gap: 9, paddingHorizontal: sizes.screenHPad, marginTop: space.label },
  input: { flex: 1 },

  bannerWrap: { paddingHorizontal: sizes.screenHPad, marginTop: space.label },
  spinner: { marginTop: space.major },
  // Children stretch so the SafetyNote fills the column width.
  center: { flex: 1, justifyContent: 'center', paddingHorizontal: sizes.screenHPad },
  emptyText: { color: colors.body, textAlign: 'center' },

  listInner: { paddingHorizontal: sizes.screenHPad, paddingTop: space.section },
  row: { paddingVertical: 16 },
  rowRule: { marginHorizontal: -space.glass },
  rowDisabled: { opacity: 0.55 },
  rowPressed: { opacity: 0.75 },
  rowHead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  rowName: { flex: 1 },
  rowMeta: { marginTop: 4 },
  rowChip: { marginTop: 10 },
});
