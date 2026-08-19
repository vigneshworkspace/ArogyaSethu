// Search — Frosted Care. §7 order: the 40px greeting (the one big thing) → the
// search field → the matching doctors as the one primary list block on glass.
//
// Everything here is the real directory. `GET /api/doctors/match/` takes no
// free-text parameter (clinical/views.py only filters speciality/city/pincode),
// so the whole server-RANKED list is read once through the same cache key
// doctors.tsx uses and then narrowed locally — filtering keeps the server's
// order, which callers must not re-sort. Recent searches are this device's own
// history via src/lib/persist: empty until the user actually searches, never
// seeded with examples. There is no hospital endpoint, so there is no hospital
// section.
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import Svg, { Path, Circle } from 'react-native-svg';

import { canonicalSpeciality, useDoctorsApi } from '@/api/doctors';
import { formatLocal } from '@/api/time';
import type { DoctorMatchDto } from '@/api/types';
import { DemoBadge } from '@/components/DemoBadge';
import { ScreenHeader } from '@/components/ScreenHeader';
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

// This device's own search history — nothing is pre-populated.
const RECENTS_KEY = 'patient.search.recents';
const RECENTS_MAX = 8;

export default function SearchScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { matchDoctors } = useDoctorsApi();

  // Demo mode has no backend but the request layer answers with fixtures, so it
  // counts as "online with data" for the cache read and for opening a doctor.
  const connectivityOnline = useIsOnline();
  const isOnline = ENV.DEMO_BYPASS || connectivityOnline;

  const [query, setQuery] = useState('');
  const [recents, setRecents] = useState<string[]>(() => getJson<string[]>(RECENTS_KEY, []));
  const [all, setAll] = useState<DoctorMatchDto[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [fetchedAt, setFetchedAt] = useState<string | null>(null);
  const [fromCache, setFromCache] = useState(false);
  const [noCache, setNoCache] = useState(false); // offline + nothing cached yet

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    setNoCache(false);
    try {
      // Same key as the unfiltered doctors.tsx fetch — one cached directory.
      const res = await readWithCache<DoctorMatchDto[]>(cacheKeys.doctorsMatch('All', '', ''), () =>
        matchDoctors({}),
      );
      setAll(res.data);
      setFetchedAt(res.fetchedAt);
      setFromCache(res.fromCache);
    } catch (e) {
      if (e instanceof OfflineNoCacheError) {
        setAll(null);
        setFromCache(false);
        setNoCache(true);
      } else {
        setError('Could not load the doctor directory. Tap to retry.');
      }
    } finally {
      setLoading(false);
    }
  }, [matchDoctors]);

  useEffect(() => {
    void load();
  }, [load]);

  const persistRecents = (next: string[]) => {
    setRecents(next);
    setJson<string[]>(RECENTS_KEY, next);
  };

  /** Record a term the user actually searched for (most recent first). */
  const remember = (raw: string) => {
    const term = raw.trim();
    if (!term) return;
    const next = [term, ...recents.filter((r) => r.toLowerCase() !== term.toLowerCase())].slice(0, RECENTS_MAX);
    persistRecents(next);
  };

  const q = query.trim().toLowerCase();

  // Specialities the directory actually holds — the vocabulary the shared
  // canonicaliser is matched against, so typing "General Physician" still finds
  // a "General Practitioner".
  const specialities = useMemo(
    () => Array.from(new Set((all ?? []).map((d) => d.speciality))),
    [all],
  );
  const canonical = useMemo(
    () => (q ? canonicalSpeciality(q, specialities) : null),
    [q, specialities],
  );

  const results = useMemo(() => {
    if (!all) return [];
    if (!q) return all;
    return all.filter(
      (d) =>
        d.name.toLowerCase().includes(q) ||
        d.speciality.toLowerCase().includes(q) ||
        d.hospitalName.toLowerCase().includes(q) ||
        d.city.toLowerCase().includes(q) ||
        (canonical !== null && d.speciality === canonical),
    );
  }, [all, q, canonical]);

  const openDoctor = (d: DoctorMatchDto) => {
    if (!isOnline) return; // Booking needs a live connection.
    remember(query);
    router.push({ pathname: '/(patient)/doctor/[id]', params: { id: String(d.id) } });
  };

  const retry = (
    <Pressable
      style={styles.retryWrap}
      onPress={load}
      accessibilityRole="button"
      accessibilityLabel="Retry loading the doctor directory">
      <SafetyNote>
        {error ?? 'You’re offline and no saved results are available. Tap to retry.'}
      </SafetyNote>
    </Pressable>
  );

  return (
    <FrostedCanvas style={{ paddingTop: insets.top, paddingBottom: insets.bottom }}>
      <ScreenHeader title="" />

      <ScrollView style={styles.content} contentContainerStyle={styles.scrollInner} keyboardShouldPersistTaps="handled">
        {/* The screen's one oversized element (§1 rule 2). */}
        <Greeting style={styles.hero}>Search</Greeting>

        {/* Search field — one of this screen's two glass elements. */}
        <Glass level="light" radius={radius.button} style={styles.searchGlass}>
          <View style={styles.searchRow}>
            <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={colors.muted} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
              <Circle cx={11} cy={11} r={8}/>
              <Path d="m21 21-4.35-4.35"/>
            </Svg>
            <Field
              style={styles.searchInput}
              placeholder="Doctor, speciality or hospital"
              accessibilityLabel="Search by doctor, speciality or hospital"
              value={query}
              onChangeText={setQuery}
              onSubmitEditing={() => remember(query)}
              returnKeyType="search"
              autoFocus
            />
            {query.length > 0 && (
              <Pressable
                onPress={() => setQuery('')}
                accessibilityRole="button"
                accessibilityLabel="Clear search"
                style={styles.iconButton}>
                <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke={colors.muted} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                  <Path d="M18 6L6 18M6 6l12 12"/>
                </Svg>
              </Pressable>
            )}
          </View>
        </Glass>

        {fromCache && fetchedAt ? <StaleBanner fetchedAt={fetchedAt} /> : null}
        {!isOnline && !noCache ? (
          <SafetyNote>You&apos;re offline — booking a doctor needs an internet connection.</SafetyNote>
        ) : null}
        {ENV.DEMO_BYPASS ? <DemoBadge /> : null}

        {/* Recent searches — this device's history, so absent until it exists. */}
        {recents.length > 0 && (
          <>
            <View style={styles.sectionHeader}>
              <SectionLabel style={styles.sectionTitle}>Recent searches</SectionLabel>
              <Pressable
                onPress={() => persistRecents([])}
                accessibilityRole="button"
                accessibilityLabel="Clear all recent searches"
                style={styles.linkButton}>
                <Text style={styles.sectionLink}>Clear All</Text>
              </Pressable>
            </View>
            <View style={styles.recentChips}>
              {recents.map((s) => (
                <View key={s} style={styles.chip}>
                  <Pressable
                    onPress={() => setQuery(s)}
                    accessibilityRole="button"
                    accessibilityLabel={`Search ${s}`}
                    style={styles.chipMain}>
                    <Meta style={styles.chipText}>{s}</Meta>
                  </Pressable>
                  <Pressable
                    onPress={() => persistRecents(recents.filter((x) => x !== s))}
                    accessibilityRole="button"
                    accessibilityLabel={`Remove ${s} from recent searches`}
                    style={styles.chipClose}>
                    <Svg width={12} height={12} viewBox="0 0 24 24" fill="none" stroke={colors.muted} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                      <Path d="M18 6L6 18M6 6l12 12"/>
                    </Svg>
                  </Pressable>
                </View>
              ))}
            </View>
          </>
        )}

        {loading ? (
          <ActivityIndicator style={styles.spinner} size="large" color={colors.ink} />
        ) : error || noCache ? (
          retry
        ) : results.length === 0 ? (
          <View style={styles.center}>
            <BodyText style={styles.emptyText}>
              {q ? `No doctors match “${query.trim()}”` : 'No doctors in the directory yet'}
            </BodyText>
          </View>
        ) : (
          <>
            <SectionLabel style={styles.resultsLabel}>{q ? 'Results' : 'All doctors'}</SectionLabel>
            <Glass level="heavy" padding={space.glass}>
              {results.map((d, i) => (
                <View key={d.id}>
                  {i > 0 ? <Hairline soft style={styles.rowRule} /> : null}
                  <Pressable
                    style={({ pressed }) => [
                      styles.row,
                      !isOnline && styles.rowDisabled,
                      pressed && isOnline ? styles.rowPressed : null,
                    ]}
                    onPress={() => openDoctor(d)}
                    disabled={!isOnline}
                    accessibilityRole="button"
                    accessibilityLabel={`${d.name}, ${d.speciality}`}
                    accessibilityState={{ disabled: !isOnline }}>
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
                  </Pressable>
                </View>
              ))}
            </Glass>
          </>
        )}
      </ScrollView>
    </FrostedCanvas>
  );
}

const styles = StyleSheet.create({
  content: { flex: 1 },
  scrollInner: { paddingHorizontal: sizes.screenHPad, paddingTop: 4, paddingBottom: 48 },

  hero: { marginBottom: space.section },

  searchGlass: { marginBottom: space.major },
  searchRow: { flexDirection: 'row', alignItems: 'center', minHeight: 54, paddingHorizontal: 15 },
  searchInput: { flex: 1, marginLeft: 10, borderWidth: 0, backgroundColor: 'transparent', fontSize: 15 },
  iconButton: {
    width: sizes.hit,
    height: sizes.hit,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: -10,
  },

  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  sectionTitle: { flex: 1, marginBottom: 0 },
  linkButton: { minHeight: sizes.hit, justifyContent: 'center', paddingLeft: 12 },
  sectionLink: { fontFamily: font.bodyMed, fontSize: 13, color: colors.accentInk },

  recentChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 9, marginTop: space.label, marginBottom: space.major },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: sizes.hit,
    borderWidth: 1,
    borderColor: colors.rim,
    backgroundColor: 'rgba(255,255,255,0.5)',
    borderRadius: radius.pill,
    paddingLeft: 15,
  },
  chipMain: { minHeight: sizes.hit, justifyContent: 'center' },
  chipText: { color: colors.ink },
  chipClose: { width: sizes.hit, height: sizes.hit, alignItems: 'center', justifyContent: 'center' },

  spinner: { marginTop: space.major },
  // The note stretches to the column width; the empty line is centred text.
  retryWrap: { paddingTop: space.major },
  center: { paddingTop: space.major },
  emptyText: { color: colors.body, textAlign: 'center' },

  resultsLabel: { marginTop: space.label },
  row: { paddingVertical: 16 },
  rowRule: { marginHorizontal: -space.glass },
  rowDisabled: { opacity: 0.55 },
  rowPressed: { opacity: 0.75 },
  rowHead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  rowName: { flex: 1 },
  rowMeta: { marginTop: 4 },
  rowChip: { marginTop: 10 },
});
