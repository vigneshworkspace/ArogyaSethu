// Doctor Today — Frosted Care (design.md).
//
// The ONE oversized element is the 40px <Greeting> carrying the doctor's name
// (§1 rule 2), so nothing else on this screen is scaled up. Glass is earned by
// exactly one block: the next appointment (§1 rule 1). The rest of the roster is
// bare on the canvas, separated by hairlines — never a card per row (§8).
//
// Off duty is a <SafetyNote> (4px alert bar), never an amber banner, and triage
// levels are <Chip>s rather than coloured panels.
//
// The duty toggle is LOCAL-ONLY: nothing in Django reads it. `Doctor.status`
// exists but no endpoint tells this app which Doctor row is the caller's, and
// booking (clinical.AppointmentViewSet.create) never consults that field — so
// the copy states plainly that patients can still book, rather than promising a
// block the backend does not enforce.
import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';
import Svg, { Path, Rect } from 'react-native-svg';

import { useAppointmentsApi } from '@/api/appointments';
import { formatLocal, isWithinJoinWindow } from '@/api/time';
import type { AppointmentDto } from '@/api/types';
import { useMe } from '@/api/useMe';
import { OfflineBanner } from '@/components/OfflineBanner';
import { DoctorTabBar } from '@/components/DoctorTabBar';
import {
  Avatar,
  CardTitle,
  Chip,
  FrostedCanvas,
  Glass,
  Greeting,
  Hairline,
  InkButton,
  Meta,
  SafetyNote,
  SectionLabel,
  type ChipTone,
} from '@/components/frosted';
import { colors, sizes, space, type } from '@/theme/tokens';

function apptDate(a: AppointmentDto): Date {
  return new Date(a.slot ? a.slot.startsAt : a.createdAt);
}

function isToday(d: Date): boolean {
  const now = new Date();
  return d.toDateString() === now.toDateString();
}

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const first = parts[0]?.[0] ?? '';
  const last = parts.length > 1 ? parts[parts.length - 1][0] : '';
  return (first + last).toUpperCase() || '?';
}

function greetingFor(hour: number): string {
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

// Urgency never becomes a red or amber panel (§8). RED and YELLOW both read as
// `warn`; the level text itself keeps the distinction.
function toneFor(level: string): ChipTone {
  if (level === 'GREEN') return 'ok';
  if (level === 'RED' || level === 'YELLOW') return 'warn';
  return 'mute';
}

const VideoIcon = ({ color = '#fff' }: { color?: string }) => (
  <Svg width={15} height={15} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
    <Rect x={2} y={6} width={13} height={12} rx={3} />
    <Path d="m15 11 6-3.5v9L15 13" />
  </Svg>
);

const whenLabel = (a: AppointmentDto): string =>
  a.kind === 'instant_video' ? 'Instant video' : a.slot ? formatLocal(a.slot.startsAt) : '—';

export default function DoctorTodayScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { listAppointments } = useAppointmentsApi();
  const { me } = useMe();

  const [appts, setAppts] = useState<AppointmentDto[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [onDuty, setOnDuty] = useState(true);
  const [, setTick] = useState(0);

  const load = useCallback(async () => {
    try {
      const data = await listAppointments();
      setAppts(data.results);
    } catch {
      setAppts([]);
    } finally {
      setLoading(false);
    }
  }, [listAppointments]);

  useFocusEffect(
    useCallback(() => {
      void load();
      // Poll so instant_video bookings surface without push infra (§6 Q6).
      const id = setInterval(() => {
        void load();
        setTick((t) => t + 1);
      }, 30_000);
      return () => clearInterval(id);
    }, [load]),
  );

  const booked = (appts ?? []).filter((a) => a.status === 'booked');
  const today = booked.filter((a) => isToday(apptDate(a)));
  const later = booked.filter((a) => !isToday(apptDate(a)));

  // The first of today's appointments is the screen's one primary object and is
  // the only thing that earns glass; the remainder stay bare on the canvas.
  const next = today[0];
  const restToday = today.slice(1);

  const openDetail = (a: AppointmentDto) =>
    router.push({ pathname: '/(doctor)/appointment/[id]', params: { id: String(a.id) } });
  const openCall = (a: AppointmentDto) =>
    router.push({
      pathname: '/call/[channel]',
      params: {
        channel: a.channelName,
        peerName: a.patientName,
        peerSubtitle: 'Patient · Video consult',
      },
    });

  const renderRow = (a: AppointmentDto) => {
    const level = a.triageSummary?.level ?? 'No triage';
    const joinable = isWithinJoinWindow(a);
    return (
      <View key={a.id}>
        <Pressable
          style={styles.row}
          onPress={() => openDetail(a)}
          accessibilityRole="button"
          accessibilityLabel={`Open appointment for ${a.patientName}`}>
          <Avatar initials={initialsOf(a.patientName)} size={42} />
          <View style={styles.rowInfo}>
            <CardTitle small numberOfLines={1}>
              {a.patientName}
            </CardTitle>
            <Meta numberOfLines={1} style={styles.rowMeta}>
              {whenLabel(a)}
              {a.triageSummary?.rationale ? ` · ${a.triageSummary.rationale}` : ''}
            </Meta>
          </View>
          <View style={styles.rowRight}>
            <Chip tone={toneFor(level)}>{level}</Chip>
            {a.kind === 'instant_video' ? <Chip tone="mute">Video</Chip> : null}
          </View>
        </Pressable>
        {joinable ? (
          <InkButton
            label="Join video"
            icon={<VideoIcon />}
            onPress={() => openCall(a)}
            accessibilityLabel={`Join video call with ${a.patientName}`}
            style={styles.rowJoin}
          />
        ) : null}
        <Hairline soft style={styles.rowRule} />
      </View>
    );
  };

  return (
    <FrostedCanvas style={{ paddingTop: insets.top }}>
      <OfflineBanner />

      {loading ? (
        <ActivityIndicator style={styles.spinner} size="large" color={colors.ink} />
      ) : (
        <ScrollView
          contentContainerStyle={[
            styles.scroll,
            { paddingBottom: insets.bottom + sizes.tabBarHeight + 48 },
          ]}
          showsVerticalScrollIndicator={false}>
          {/* ── the ONE oversized element ──────────────────────────── */}
          <View style={styles.headerRow}>
            <View style={styles.headerText}>
              <SectionLabel>{greetingFor(new Date().getHours())}</SectionLabel>
              <Greeting>{me?.name ?? 'Doctor'}</Greeting>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Open profile"
              style={styles.avatarHit}
              onPress={() => router.push('/(doctor)/profile')}>
              <Avatar initials={me?.initials ?? 'DR'} size={44} />
            </Pressable>
          </View>

          {/* ── on duty: a hairline row, not a tinted card ─────────── */}
          <Hairline />
          <View style={styles.dutyRow}>
            <View style={styles.dutyText}>
              <Text style={styles.dutyTitle}>{onDuty ? 'On duty' : 'Off duty'}</Text>
              <Meta style={styles.dutySub}>
                {onDuty ? 'Working through today’s list' : 'Marked off duty on this device'}
              </Meta>
            </View>
            <Switch
              value={onDuty}
              onValueChange={setOnDuty}
              trackColor={{ true: colors.ink, false: 'rgba(29,26,40,0.14)' }}
              thumbColor="#FFFFFF"
              accessibilityLabel="Toggle on-duty status"
            />
          </View>
          <Hairline />

          {!onDuty ? (
            <SafetyNote style={styles.dutyNote}>
              Off duty is stored on this device only. Patients can still book you and still reach
              you — nothing on the server changes.
            </SafetyNote>
          ) : null}

          {/* ── the one primary object, on glass ───────────────────── */}
          {next ? (
            <Glass level="heavy" padding={space.glass} style={styles.apptCard}>
              <View style={styles.apptHead}>
                <SectionLabel style={styles.tightLabel}>Next</SectionLabel>
                <View style={styles.rowRight}>
                  {next.kind === 'instant_video' ? <Chip tone="mute">Video</Chip> : null}
                  <Chip tone={toneFor(next.triageSummary?.level ?? 'No triage')}>
                    {next.triageSummary?.level ?? 'No triage'}
                  </Chip>
                </View>
              </View>
              <Pressable
                onPress={() => openDetail(next)}
                accessibilityRole="button"
                accessibilityLabel={`Open appointment for ${next.patientName}`}>
                <View style={styles.apptRow}>
                  <Avatar initials={initialsOf(next.patientName)} size={46} />
                  <View style={styles.apptInfo}>
                    <CardTitle numberOfLines={1}>{next.patientName}</CardTitle>
                    <Meta style={styles.apptMeta}>{whenLabel(next)}</Meta>
                  </View>
                </View>
                <Meta style={styles.apptRationale} numberOfLines={2}>
                  {next.triageSummary?.rationale ?? 'No triage summary'}
                </Meta>
              </Pressable>
              {isWithinJoinWindow(next) ? (
                <InkButton
                  label="Join video"
                  icon={<VideoIcon />}
                  onPress={() => openCall(next)}
                  accessibilityLabel={`Join video call with ${next.patientName}`}
                />
              ) : null}
            </Glass>
          ) : null}

          {/* ── tools: the only route into the X-ray screener ──────── */}
          <SectionLabel style={styles.toolsLabel}>Tools</SectionLabel>
          <Hairline soft />
          <Pressable
            style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
            onPress={() => router.push('/(doctor)/xray')}
            accessibilityRole="button"
            accessibilityLabel="Chest X-ray screening">
            <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={colors.accentInk} strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round">
              <Rect x={4} y={3} width={16} height={18} rx={2} />
              <Path d="M9 3v18M15 3v18M4 9h16M4 15h16" />
            </Svg>
            <View style={styles.rowInfo}>
              <CardTitle small numberOfLines={1}>
                Chest X-ray screening
              </CardTitle>
              <Meta style={styles.rowMeta} numberOfLines={2}>
                Runs on this device — the image is never uploaded. Open a patient from Patients to
                attach the result to their record.
              </Meta>
            </View>
            <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke={colors.faint} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
              <Path d="m9 18 6-6-6-6" />
            </Svg>
          </Pressable>
          <Hairline soft style={styles.rowRule} />

          {/* ── roster: bare on the canvas, hairline rows ──────────── */}
          <View style={[styles.sectionHead, styles.rosterHead]}>
            <SectionLabel style={styles.tightLabel}>Today&apos;s appointments</SectionLabel>
            <Chip tone="ok">Live</Chip>
          </View>

          {today.length === 0 ? <Meta>No appointments today.</Meta> : null}
          {restToday.map(renderRow)}

          {later.length > 0 ? (
            <>
              <SectionLabel style={styles.laterLabel}>Later this week</SectionLabel>
              {later.map(renderRow)}
            </>
          ) : null}
        </ScrollView>
      )}

      <DoctorTabBar />
    </FrostedCanvas>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingHorizontal: sizes.screenHPad, paddingTop: 20 },
  spinner: { marginTop: 40 },

  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 16,
    marginBottom: 26,
  },
  headerText: { flex: 1, minWidth: 0 },
  avatarHit: { width: sizes.hit, height: sizes.hit, alignItems: 'center', justifyContent: 'center' },

  dutyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 14,
    paddingVertical: 15,
    minHeight: sizes.hit,
  },
  dutyText: { flex: 1, minWidth: 0 },
  dutyTitle: { ...type.bodyMedText },
  dutySub: { marginTop: 3 },
  dutyNote: { marginTop: space.label },

  apptCard: { marginTop: space.section, marginBottom: space.section },
  apptHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 15,
  },
  tightLabel: { marginBottom: 0 },
  apptRow: { flexDirection: 'row', alignItems: 'center', gap: 13 },
  apptInfo: { flex: 1, minWidth: 0 },
  apptMeta: { marginTop: 5 },
  apptRationale: { marginTop: 14, marginBottom: 18, lineHeight: 19 },

  sectionHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: space.label,
  },

  toolsLabel: { marginTop: space.label },
  rosterHead: { marginTop: space.major },

  row: { flexDirection: 'row', alignItems: 'center', gap: 13, paddingVertical: 15, minHeight: sizes.hit },
  rowPressed: { opacity: 0.7 },
  rowInfo: { flex: 1, minWidth: 0 },
  rowMeta: { marginTop: 4 },
  rowRight: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  rowJoin: { alignSelf: 'flex-start', marginBottom: 15 },
  rowRule: { marginBottom: 0 },

  laterLabel: { marginTop: space.major, marginBottom: space.label },
});
