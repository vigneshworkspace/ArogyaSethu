// Patient Home — the reference screen of the Frosted Care design system.
// Ports the design frame "Patient Home - Frosted"; see design.md.
//
// Screen order is fixed by §7: greeting → search → the ONE primary object on
// glass → the service grids, with the assistant pill and the tab bar fixed over
// everything.
//
// Two CONTENT elements sit on glass here (§1 "glass is earned"): the next
// appointment, and the search field, which §1 explicitly allows. Everything else
// is bare on the canvas, separated by space. The bell, the assistant pill and
// the tab bar are fixed chrome, not content.
//
// HONESTY: this screen invents nothing. The "Next" block is the real
// soonest-upcoming row from GET /api/appointments/ and is absent when the
// patient has none. A body/BMI block and a "visit prep" checklist used to sit
// here with hardcoded numbers; `clinical.Patient` carries only
// age/gender/location/phone/email — no height, weight or vitals, and there is no
// visit-prep endpoint at all — so both are gone rather than mocked.
//
// The two service grids are the ONLY navigation into the triage / cough / voice
// / pain / risk / map screens: keep a tile here when adding one of those, or the
// screen is unreachable.
import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

import { useAppointmentsApi } from '@/api/appointments';
import { formatLocal, isWithinJoinWindow, joinOpensAt } from '@/api/time';
import type { AppointmentDto } from '@/api/types';
import { useMe } from '@/api/useMe';
import { PortalTabBar } from '@/components/PortalTabBar';
import { patientTabs } from '@/components/patientTabs';
import { useNotifications } from '@/notifications/NotificationsProvider';
import { colors, font, sizes, space, type } from '@/theme/tokens';
import {
  AssistantPill,
  Avatar,
  ButtonRow,
  CardTitle,
  Chip,
  FrostedCanvas,
  FrostedScrim,
  Glass,
  GhostButton,
  InkButton,
  Meta,
  SafetyNote,
  SectionLabel,
  ServiceGrid,
  ServiceTile,
} from '@/components/frosted';

/* ─── icons (stroke colour is supplied by the caller / tint) ─────────── */

const Ico = ({
  d,
  color,
  size = 22,
  width = 1.8,
}: {
  d: string[];
  color: string;
  size?: number;
  width?: number;
}) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round">
    {d.map((p) => (
      <Path key={p} d={p} />
    ))}
  </Svg>
);

const BellIcon = ({ color = colors.ink }: { color?: string }) => (
  <Ico size={18} color={color} d={['M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9', 'M13.7 21a2 2 0 0 1-3.4 0']} />
);
const SearchIcon = ({ color = colors.muted }: { color?: string }) => (
  <Svg width={17} height={17} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={1.9} strokeLinecap="round">
    <Circle cx={11} cy={11} r={7} />
    <Path d="m20 20-3-3" />
  </Svg>
);
const VideoIcon = ({ color = '#fff' }: { color?: string }) => (
  <Svg width={15} height={15} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
    <Rect x={2} y={6} width={13} height={12} rx={3} />
    <Path d="m15 11 6-3.5v9L15 13" />
  </Svg>
);

// The four service glyphs from the design frame, in its tint order.
const DoctorsGlyph = (c: string) => <Ico color={c} d={['M12 20s-7-4.4-7-9.4A4.1 4.1 0 0 1 12 7a4.1 4.1 0 0 1 7 3.6c0 5-7 9.4-7 9.4z', 'M7.5 12.5h2l1.2-2 1.6 3.4 1.2-1.9h3']} />;
const MedsGlyph = (c: string) => <Ico color={c} d={['M8 7h5a4 4 0 0 1 0 8H9a4 4 0 0 1 0-8', 'M6 17h9']} />;
const RecordsGlyph = (c: string) => (
  <Svg width={22} height={22} viewBox="0 0 24 24" fill="none" stroke={c} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
    <Rect x={4} y={3} width={16} height={18} rx={4} />
    <Path d="M9 8h6M9 12h6M9 16h3" />
  </Svg>
);
const LabsGlyph = (c: string) => <Ico color={c} d={['M9 3v6.5L5 18a2.5 2.5 0 0 0 2.2 3.6h9.6A2.5 2.5 0 0 0 19 18l-4-8.5V3', 'M8 3h8M7.5 14h9']} />;
const ApptGlyph = (c: string) => (
  <Svg width={22} height={22} viewBox="0 0 24 24" fill="none" stroke={c} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
    <Rect x={3} y={4.5} width={18} height={16} rx={4} />
    <Path d="M3 9.5h18M8 2.5v4M16 2.5v4M11 14l1.6 1.6L16 12" />
  </Svg>
);

// Care-service glyphs, same 22px / 1.8 stroke as the four above.
const SymptomGlyph = (c: string) => (
  <Svg width={22} height={22} viewBox="0 0 24 24" fill="none" stroke={c} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
    <Rect x={3} y={4} width={18} height={13} rx={4} />
    <Path d="M8.5 17v3.4L12.4 17" />
    <Path d="M7.5 10.5h2L11 8.4l1.7 3.6 1-1.5h2.3" />
  </Svg>
);
const CoughGlyph = (c: string) => (
  <Ico
    color={c}
    d={[
      'M12 4v9',
      'M12 10.2c0-2.6-1.1-3.7-2.5-3.7C7.9 6.5 6 8 6 11.4V15c0 2.8 1.4 4.2 3 4.2 1.5 0 2.6-1.1 2.6-3.2',
      'M12 10.2c0-2.6 1.1-3.7 2.5-3.7C16.1 6.5 18 8 18 11.4V15c0 2.8-1.4 4.2-3 4.2-1.5 0-2.6-1.1-2.6-3.2',
    ]}
  />
);
const VoiceGlyph = (c: string) => (
  <Ico
    color={c}
    d={[
      'M12 3.5a2.8 2.8 0 0 1 2.8 2.8v4.4a2.8 2.8 0 0 1-5.6 0V6.3A2.8 2.8 0 0 1 12 3.5z',
      'M5.8 11a6.2 6.2 0 0 0 12.4 0',
      'M12 17.2v3.3',
      'M8.8 20.5h6.4',
    ]}
  />
);
const PainGlyph = (c: string) => (
  <Ico
    color={c}
    d={['M12 3.4a2 2 0 1 0 0 4 2 2 0 0 0 0-4z', 'M12 7.4v7.4', 'M7.6 9.8h8.8', 'M9.4 20.6 12 14.8l2.6 5.8']}
  />
);
const RiskGlyph = (c: string) => <Ico color={c} d={['M3.8 18a8.2 8.2 0 0 1 16.4 0', 'M12 18l4.4-4.8']} />;
const ExploreGlyph = (c: string) => (
  <Svg width={22} height={22} viewBox="0 0 24 24" fill="none" stroke={c} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
    <Circle cx={12} cy={12} r={8.2} />
    <Path d="m14.9 9.1-1.7 4.1-4.1 1.7 1.7-4.1z" />
  </Svg>
);

/* ─── appointment selection ─────────────────────────────────────────── */

/**
 * Mirrors the "upcoming" predicate in app/(patient)/appointments.tsx — one rule
 * decides what is still ahead of the patient on both screens. (It lives twice
 * because that file is the only other caller and neither owns a shared module.)
 */
const isUpcoming = (a: AppointmentDto) =>
  a.status === 'booked' &&
  (a.kind === 'instant_video' || (a.slot != null && new Date(a.slot.endsAt).getTime() > Date.now()));

/**
 * `/api/appointments/` is ordered `-created_at`, so "next" has to be chosen by
 * start time rather than by list position. An instant-video call is joinable the
 * moment it is booked, so it sorts ahead of every scheduled slot.
 */
const startMs = (a: AppointmentDto) => (a.slot ? new Date(a.slot.startsAt).getTime() : 0);

const nextUpcoming = (list: AppointmentDto[]): AppointmentDto | null =>
  list.filter(isUpcoming).sort((x, y) => startMs(x) - startMs(y))[0] ?? null;

/** Same wording as the appointment rows on app/(patient)/appointments.tsx. */
const whenLabel = (a: AppointmentDto) =>
  a.kind === 'instant_video' ? 'Instant video' : a.slot ? formatLocal(a.slot.startsAt) : 'Instant video';

/** "Dr. Belinda Lehner" → "BL" for the single accent-gradient avatar (§6). */
function initialsOf(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter((p) => p && !/^(dr|prof)\.?$/i.test(p));
  const first = parts[0]?.[0] ?? '';
  const last = parts.length > 1 ? parts[parts.length - 1][0] : '';
  return (first + last).toUpperCase() || 'DR';
}

/* ─── screen data ───────────────────────────────────────────────────── */

// Four lines cross-fading on a 14s loop (§6). "How can I help?" stays first, and
// the rest only promise what the assistant can actually reach.
const PILL_QUESTIONS = [
  'How can I help?',
  'Check my symptoms',
  'Explain my lab results',
  'Find me a doctor',
] as const;

const greetingFor = (hour: number) => (hour < 12 ? 'Morning' : hour < 17 ? 'Afternoon' : 'Evening');

export default function PatientHome() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { me } = useMe();
  const { unreadCount } = useNotifications();
  const { listAppointments } = useAppointmentsApi();

  const [next, setNext] = useState<AppointmentDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  // A ticking clock so the Join button flips live as the window opens/closes.
  const [, setTick] = useState(0);

  const load = useCallback(async () => {
    setFailed(false);
    try {
      const data = await listAppointments();
      setNext(nextUpcoming(data.results));
    } catch {
      // A failed fetch is never rendered as "nothing booked".
      setNext(null);
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }, [listAppointments]);

  useFocusEffect(
    useCallback(() => {
      void load();
      const id = setInterval(() => setTick((t) => t + 1), 30_000);
      return () => clearInterval(id);
    }, [load]),
  );

  const retry = useCallback(() => {
    setLoading(true);
    void load();
  }, [load]);

  const firstName = me?.name?.split(' ')[0] ?? 'there';
  const now = new Date();
  const dateLine = now.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'long' });
  const greeting = greetingFor(now.getHours());

  // The tab bar owns the bottom edge, so the pill floats directly above it —
  // computed from the same inset maths <PortalTabBar> uses so they never collide.
  const tabBottom = Math.max(18, insets.bottom + 4);
  const pillBottom = tabBottom + sizes.tabBarHeight + 14;

  // Takes the appointment as an argument rather than closing over state, so the
  // card can never be rendered for a null appointment.
  const renderNextCard = (a: AppointmentDto) => {
    const joinable = isWithinJoinWindow(a);
    const opens = joinOpensAt(a);
    return (
      <Glass level="heavy" padding={space.glass} style={styles.apptCard}>
        <View style={styles.apptRow}>
          <Avatar initials={initialsOf(a.doctor.name)} size={46} />
          <View style={styles.apptInfo}>
            <CardTitle numberOfLines={1}>{a.doctor.name}</CardTitle>
            <Meta style={styles.apptMeta} numberOfLines={2}>
              {a.doctor.speciality} · {whenLabel(a)}
            </Meta>
          </View>
          {joinable ? (
            <Chip tone="ok" style={styles.apptChip}>
              Join now
            </Chip>
          ) : null}
        </View>
        <ButtonRow>
          <InkButton
            label="Join video"
            icon={<VideoIcon />}
            disabled={!joinable}
            onPress={() =>
              router.push({
                pathname: '/call/[channel]',
                params: {
                  channel: a.channelName,
                  peerName: a.doctor.name,
                  peerSubtitle: a.doctor.speciality,
                },
              })
            }
            accessibilityLabel={`Join call with ${a.doctor.name}`}
            style={styles.flex1}
          />
          {/* Cancelling lives on the appointments screen; there is no
              reschedule endpoint, so this does not claim one. */}
          <GhostButton
            label="Manage"
            onPress={() => router.push('/(patient)/appointments')}
            accessibilityLabel="Manage your appointments"
            style={styles.flex1}
          />
        </ButtonRow>
        {!joinable && opens ? <Meta style={styles.opensHint}>Opens {opens}</Meta> : null}
      </Glass>
    );
  };

  return (
    <FrostedCanvas style={{ paddingTop: insets.top }}>
      <ScrollView
        contentContainerStyle={[styles.scroll, { paddingBottom: pillBottom + sizes.pillHeight + 40 }]}
        showsVerticalScrollIndicator={false}>

        {/* ── greeting ─────────────────────────────────────────────── */}
        <View style={styles.headerRow}>
          <View style={styles.headerText}>
            <Text style={styles.dateLine}>{dateLine}</Text>
            <Text style={[type.greeting, styles.greeting]}>
              {greeting},{'\n'}
              {firstName}
            </Text>
          </View>
          <View style={styles.headerBtns}>
            <Pressable
              onPress={() => router.push('/(patient)/notifications')}
              accessibilityRole="button"
              accessibilityLabel={unreadCount > 0 ? `Notifications, ${unreadCount} unread` : 'Notifications'}>
              <Glass level="light" radius={22} style={styles.bell}>
                <View style={styles.bellInner}>
                  <BellIcon />
                </View>
              </Glass>
              {unreadCount > 0 ? <View style={styles.bellDot} /> : null}
            </Pressable>
            <Pressable
              onPress={() => router.push('/(patient)/my-profile')}
              accessibilityRole="button"
              accessibilityLabel="My profile">
              <Avatar initials={me?.initials ?? 'ME'} size={44} />
            </Pressable>
          </View>
        </View>

        {/* ── search (glass, §1 allows it) ─────────────────────────────
             Goes to the doctor directory, which is the only search backed
             by a real query (speciality / city / pincode against
             /api/doctors/match/). The placeholder promises exactly that
             and no more. */}
        <Pressable
          onPress={() => router.push('/(patient)/doctors')}
          accessibilityRole="search"
          accessibilityLabel="Find a doctor">
          <Glass level="light" radius={999} style={styles.search}>
            <View style={styles.searchInner}>
              <SearchIcon />
              <Text style={styles.searchPlaceholder}>Find a doctor by speciality or city</Text>
            </View>
          </Glass>
        </Pressable>

        {/* ── the ONE primary object, on heavy glass ───────────────────
             Real data only: loading, failure and "nothing booked" each say
             so rather than being papered over with a filled-in card. */}
        <SectionLabel style={styles.labelWide}>Next</SectionLabel>
        {loading ? (
          <ActivityIndicator style={styles.section} color={colors.ink} />
        ) : failed ? (
          <Pressable
            onPress={retry}
            accessibilityRole="button"
            accessibilityLabel="Retry loading your next appointment"
            style={styles.section}>
            <SafetyNote>Could not load your next appointment. Tap to retry.</SafetyNote>
          </Pressable>
        ) : next == null ? (
          <Meta style={styles.section}>No upcoming appointments.</Meta>
        ) : (
          renderNextCard(next)
        )}

        {/* ── care services ───────────────────────────────────────────
             Symptom check is the flagship, so it takes the full-width
             first cell; the other checks follow two-up. Four service tints
             plus the untinted `plain` — §8 caps *tints* at four, not tiles,
             and both grids reuse the same four. */}
        <SectionLabel style={styles.labelWide}>Check a symptom</SectionLabel>
        <ServiceGrid style={styles.section}>
          <ServiceTile tint="doctors" label="Symptom check" icon={SymptomGlyph} onPress={() => router.push('/(patient)/triage')} style={styles.tileWide} />
          <ServiceTile tint="labs" label="Cough check" icon={CoughGlyph} onPress={() => router.push('/(patient)/cough')} />
          <ServiceTile tint="records" label="Voice check" icon={VoiceGlyph} onPress={() => router.push('/(patient)/voice')} />
          <ServiceTile tint="meds" label="Pain area" icon={PainGlyph} onPress={() => router.push('/(patient)/triage-pain')} />
          <ServiceTile tint="plain" label="Risk screener" icon={RiskGlyph} onPress={() => router.push('/(patient)/risk')} />
        </ServiceGrid>

        {/* ── the rest of the portal ─────────────────────────────────── */}
        <SectionLabel style={styles.labelWide}>Go to</SectionLabel>
        <ServiceGrid>
          <ServiceTile tint="doctors" label="Doctors" icon={DoctorsGlyph} onPress={() => router.push('/(patient)/doctors')} />
          <ServiceTile tint="plain" label="Appointments" icon={ApptGlyph} onPress={() => router.push('/(patient)/appointments')} />
          <ServiceTile tint="records" label="Records" icon={RecordsGlyph} onPress={() => router.push('/(patient)/health-records')} />
          <ServiceTile tint="meds" label="Meds" icon={MedsGlyph} onPress={() => router.push('/(patient)/prescriptions')} />
          <ServiceTile tint="labs" label="Labs" icon={LabsGlyph} onPress={() => router.push('/(patient)/reports')} />
          <ServiceTile tint="plain" label="Explore" icon={ExploreGlyph} onPress={() => router.push('/(patient)/map')} />
        </ServiceGrid>
      </ScrollView>

      {/* ── fixed chrome (§6) ─────────────────────────────────────────
           The scrim spans the tab bar AND the pill above it, and the pill
           renders after the bar so the bar's own scrim cannot wash over it. */}
      <FrostedScrim height={pillBottom + sizes.pillHeight + 40} />
      <PortalTabBar items={patientTabs} />
      <AssistantPill
        questions={PILL_QUESTIONS}
        bottom={pillBottom}
        onPress={() => router.push('/(patient)/medchat')}
      />
    </FrostedCanvas>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingHorizontal: sizes.screenHPad, paddingTop: 20 },

  headerRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 16, marginBottom: 26 },
  headerText: { flex: 1 },
  dateLine: { ...type.label, marginBottom: 10 },
  greeting: { color: colors.ink },
  headerBtns: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  bell: { width: 44, height: 44 },
  bellInner: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  bellDot: { position: 'absolute', top: 9, right: 10, width: 7, height: 7, borderRadius: 4, backgroundColor: colors.alert },

  search: { marginBottom: 26 },
  searchInner: { height: 50, flexDirection: 'row', alignItems: 'center', gap: 11, paddingHorizontal: 20 },
  searchPlaceholder: { fontFamily: font.body, fontSize: 15, color: colors.muted },

  apptCard: { marginBottom: space.section },
  apptRow: { flexDirection: 'row', alignItems: 'center', gap: 13, marginBottom: 18 },
  apptInfo: { flex: 1, minWidth: 0 },
  apptMeta: { marginTop: 5 },
  // <Chip> defaults to flex-start; centre it against the 46px avatar row.
  apptChip: { alignSelf: 'center' },
  opensHint: { marginTop: 10 },
  flex1: { flex: 1 },

  section: { marginBottom: space.section },
  labelWide: { marginBottom: space.labelWide },
  // The flagship service spans the grid instead of sharing a row.
  tileWide: { flexBasis: '100%' },
});
