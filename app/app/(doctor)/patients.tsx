// Doctor Patients — Frosted Care (design.md).
//
// Live data: `GET /api/patients/` via usePatientsApi(). The queryset is
// RBAC-scoped server-side (a doctor sees only patients they share a consultation
// with), so nothing is re-filtered by role here and an empty array is a
// legitimate empty state rather than a failure. `PatientDto` carries no visit
// history, so this screen shows no "last visit" column — inventing one would be
// a clinical lie.
//
// This screen is the only producer of the `patientId` param that
// app/(doctor)/xray.tsx and app/(doctor)/prescribe.tsx consume. There is no
// patient-detail route, so a row opens the two real per-patient actions instead
// of navigating somewhere that does not exist.
//
// The ONE oversized element is the 40px <Greeting>. The roster sits BARE on the
// canvas with `colors.lineSoft` row separators — no card per row, no
// drop-shadowed white tiles (§1/§8). Glass is earned by the search field and the
// action sheet, which §1 explicitly allows.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

import { usePatientsApi } from '@/api/patients';
import { ApiError, type PatientDto } from '@/api/types';
import { DemoBadge } from '@/components/DemoBadge';
import { DoctorTabBar } from '@/components/DoctorTabBar';
import {
  Avatar,
  CardTitle,
  FrostedCanvas,
  GhostButton,
  Glass,
  Greeting,
  Hairline,
  InkButton,
  Meta,
  SafetyNote,
  SectionLabel,
} from '@/components/frosted';
import { ENV } from '@/config/env';
import { colors, font, radius, sizes, space } from '@/theme/tokens';

// DRF PAGE_SIZE (config/settings.py). The client unwraps `.results`, so a larger
// caseload is silently truncated — say so rather than presenting one page as the
// whole roster.
const PAGE_SIZE = 50;

/**
 * Server-supplied `detail` verbatim where there is one; an offline transport
 * error says so explicitly instead of reading as a server refusal.
 */
function describe(err: unknown, fallback: string): string {
  if (err instanceof ApiError) {
    if (err.offline) return `${fallback} You appear to be offline.`;
    return err.detail || fallback;
  }
  return fallback;
}

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const first = parts[0]?.[0] ?? '';
  const last = parts.length > 1 ? parts[parts.length - 1][0] : '';
  return (first + last).toUpperCase() || '?';
}

/** Only fields the record actually carries — blanks are dropped, never faked. */
function detailsOf(p: PatientDto): string {
  return [p.mrn, p.age > 0 ? `${p.age} yrs` : '', p.gender, p.location]
    .filter(Boolean)
    .join(' · ');
}

const Chevron = () => (
  <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke={colors.faint} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
    <Path d="m9 18 6-6-6-6" />
  </Svg>
);

/** One action in the per-patient sheet: hairline row, glyph + title + subtitle. */
function ActionRow({
  title,
  subtitle,
  icon,
  onPress,
}: {
  title: string;
  subtitle: string;
  icon: React.ReactNode;
  onPress: () => void;
}) {
  return (
    <Pressable
      style={({ pressed }) => [styles.actionRow, pressed && styles.rowPressed]}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${subtitle}`}>
      {icon}
      <View style={styles.actionInfo}>
        <CardTitle small numberOfLines={1}>
          {title}
        </CardTitle>
        <Meta style={styles.actionSub}>{subtitle}</Meta>
      </View>
      <Chevron />
    </Pressable>
  );
}

export default function DoctorPatientsScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { listPatients } = usePatientsApi();

  const [query, setQuery] = useState('');
  const [rows, setRows] = useState<PatientDto[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sheetFor, setSheetFor] = useState<PatientDto | null>(null);
  // Monotonic request id: a slow earlier search must never overwrite a newer one.
  const seq = useRef(0);

  const load = useCallback(
    async (search: string, isRefresh = false) => {
      const mine = ++seq.current;
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setError(null);
      try {
        const data = await listPatients(search || undefined);
        if (mine !== seq.current) return;
        setRows(data);
      } catch (e) {
        if (mine !== seq.current) return;
        setRows(null);
        setError(describe(e, 'Could not load your patients.'));
      } finally {
        if (mine === seq.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [listPatients],
  );

  // Server-side search (matches name/MRN/location), debounced so typing does not
  // fire a request per keystroke. Also runs the initial load.
  useEffect(() => {
    const q = query.trim();
    const id = setTimeout(() => {
      void load(q);
    }, 300);
    return () => clearTimeout(id);
  }, [query, load]);

  const q = query.trim().toLowerCase();
  // DEMO_BYPASS strips query params, so the same match has to hold client-side
  // or a demo search would appear to return everyone.
  const visible = useMemo(() => {
    const all = rows ?? [];
    if (!q) return all;
    return all.filter((p) => `${p.name} ${p.mrn} ${p.location}`.toLowerCase().includes(q));
  }, [rows, q]);

  const openPrescribe = (p: PatientDto) => {
    setSheetFor(null);
    router.push({ pathname: '/(doctor)/prescribe', params: { patientId: String(p.id) } });
  };
  const openXray = (p: PatientDto) => {
    setSheetFor(null);
    router.push({ pathname: '/(doctor)/xray', params: { patientId: String(p.id) } });
  };

  return (
    <FrostedCanvas style={{ paddingTop: insets.top }}>
      <View style={styles.header}>
        <SectionLabel>Caseload</SectionLabel>
        <Greeting>My patients</Greeting>
      </View>

      {/* The one glass element on the canvas (§1). */}
      <View style={styles.searchRow}>
        <Glass level="light" radius={radius.pill}>
          <View style={styles.searchInner}>
            <Svg width={17} height={17} viewBox="0 0 24 24" fill="none" stroke={colors.muted} strokeWidth={1.9} strokeLinecap="round">
              <Circle cx={11} cy={11} r={7} />
              <Path d="m20 20-3-3" />
            </Svg>
            <TextInput
              style={styles.searchInput}
              placeholder="Search name, MRN or location"
              placeholderTextColor={colors.muted}
              value={query}
              onChangeText={setQuery}
              autoCorrect={false}
              autoCapitalize="none"
              returnKeyType="search"
              accessibilityLabel="Search patients"
            />
          </View>
        </Glass>
      </View>

      <ScrollView
        style={styles.list}
        contentContainerStyle={[styles.listInner, { paddingBottom: insets.bottom + sizes.tabBarHeight + 48 }]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void load(query.trim(), true)} />}>
        {/* Demo fixtures are not a real caseload — never let them read as one. */}
        {ENV.DEMO_BYPASS ? <View style={styles.demoWrap}><DemoBadge /></View> : null}

        {/* Spinner only on a cold load — a re-search keeps the current rows on
            screen for the ~300ms round trip instead of flashing empty. */}
        {loading && rows === null ? (
          <ActivityIndicator style={styles.spinner} size="large" color={colors.ink} />
        ) : error ? (
          <View>
            <SafetyNote>{error}</SafetyNote>
            <InkButton label="Try again" onPress={() => void load(query.trim())} style={styles.retryBtn} />
          </View>
        ) : (
          <>
            <SectionLabel>
              {q ? `${visible.length} matching` : `${visible.length} in your care`}
            </SectionLabel>

            {(rows ?? []).length >= PAGE_SIZE ? (
              <Meta style={styles.pageNote}>
                Showing the first {PAGE_SIZE} patients — search to narrow the list.
              </Meta>
            ) : null}

            {visible.length === 0 ? (
              <Meta style={styles.emptyText}>
                {q
                  ? `No patients match “${query.trim()}”.`
                  : 'No patients yet. A patient appears here once you share a consultation.'}
              </Meta>
            ) : null}

            {visible.map((p) => (
              <View key={p.id}>
                <Pressable
                  style={({ pressed }) => [styles.patientRow, pressed && styles.rowPressed]}
                  onPress={() => setSheetFor(p)}
                  accessibilityRole="button"
                  accessibilityLabel={`${p.name}. ${detailsOf(p)}. Open actions`}>
                  <Avatar initials={initialsOf(p.name)} size={46} />
                  <View style={styles.patientInfo}>
                    <CardTitle small numberOfLines={1}>
                      {p.name}
                    </CardTitle>
                    <Meta numberOfLines={1} style={styles.patientNote}>
                      {detailsOf(p) || 'No details recorded'}
                    </Meta>
                  </View>
                  <Chevron />
                </Pressable>
                <Hairline soft />
              </View>
            ))}
          </>
        )}
      </ScrollView>

      <DoctorTabBar />

      {/* Per-patient actions. Both destinations read `patientId` from the route,
          and this sheet is the only place that supplies it. */}
      <Modal
        visible={sheetFor !== null}
        transparent
        animationType="slide"
        onRequestClose={() => setSheetFor(null)}>
        <Pressable
          style={styles.modalBackdrop}
          accessibilityRole="button"
          accessibilityLabel="Close patient actions"
          onPress={() => setSheetFor(null)}>
          <Pressable style={styles.modalSheetWrap} onPress={() => {}}>
            <Glass
              level="heavy"
              radii={{ topLeft: radius.glass, topRight: radius.glass, bottomLeft: 0, bottomRight: 0 }}>
              <View style={[styles.modalSheet, { paddingBottom: Math.max(28, insets.bottom + 12) }]}>
                <View style={styles.sheetHandle} />
                <SectionLabel>Patient</SectionLabel>
                <CardTitle numberOfLines={1}>{sheetFor?.name ?? ''}</CardTitle>
                <Meta style={styles.sheetMeta} numberOfLines={2}>
                  {sheetFor ? detailsOf(sheetFor) || 'No details recorded' : ''}
                </Meta>

                <Hairline soft style={styles.sheetRule} />

                <ActionRow
                  title="Prescribe medicines"
                  subtitle="File a script into the pharmacy queue"
                  onPress={() => sheetFor && openPrescribe(sheetFor)}
                  icon={
                    <Svg width={19} height={19} viewBox="0 0 24 24" fill="none" stroke={colors.accentInk} strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round">
                      <Path d="M10.5 20.5a5 5 0 0 1-7-7l7-7a5 5 0 0 1 7 7z" />
                      <Path d="m8.5 8.5 7 7" />
                    </Svg>
                  }
                />
                <Hairline soft />
                <ActionRow
                  title="Chest X-ray screening"
                  subtitle="Runs on this device; saves the result to this patient"
                  onPress={() => sheetFor && openXray(sheetFor)}
                  icon={
                    <Svg width={19} height={19} viewBox="0 0 24 24" fill="none" stroke={colors.accentInk} strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round">
                      <Rect x={4} y={3} width={16} height={18} rx={2} />
                      <Path d="M9 3v18M15 3v18M4 9h16M4 15h16" />
                    </Svg>
                  }
                />

                <GhostButton label="Close" onPress={() => setSheetFor(null)} style={styles.sheetClose} />
              </View>
            </Glass>
          </Pressable>
        </Pressable>
      </Modal>
    </FrostedCanvas>
  );
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: sizes.screenHPad, paddingTop: 20, paddingBottom: 22 },

  searchRow: { paddingHorizontal: sizes.screenHPad, paddingBottom: space.section },
  searchInner: { height: 50, flexDirection: 'row', alignItems: 'center', gap: 11, paddingHorizontal: 20 },
  searchInput: { flex: 1, fontFamily: font.body, fontSize: 15, color: colors.ink, padding: 0 },

  list: { flex: 1 },
  listInner: { paddingHorizontal: sizes.screenHPad },
  demoWrap: { marginBottom: space.label },
  spinner: { marginTop: 40 },
  retryBtn: { marginTop: space.label },
  pageNote: { marginTop: -6, marginBottom: space.label },
  emptyText: { textAlign: 'center', paddingVertical: 24 },

  patientRow: { flexDirection: 'row', alignItems: 'center', gap: 13, paddingVertical: 16, minHeight: sizes.hit },
  rowPressed: { opacity: 0.7 },
  patientInfo: { flex: 1, minWidth: 0 },
  patientNote: { marginTop: 4 },

  // Action sheet.
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(29,26,40,0.35)', justifyContent: 'flex-end' },
  modalSheetWrap: { maxHeight: '82%' },
  modalSheet: { paddingHorizontal: space.glass, paddingTop: 12 },
  sheetHandle: {
    alignSelf: 'center',
    width: 44,
    height: 5,
    borderRadius: 3,
    backgroundColor: 'rgba(29,26,40,0.14)',
    marginBottom: 16,
  },
  sheetMeta: { marginTop: 6 },
  sheetRule: { marginTop: space.label },
  sheetClose: { marginTop: space.label },

  actionRow: { flexDirection: 'row', alignItems: 'center', gap: 13, paddingVertical: 15, minHeight: sizes.hit },
  actionInfo: { flex: 1, minWidth: 0 },
  actionSub: { marginTop: 3 },
});
