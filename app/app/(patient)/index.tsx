// Patient Home — the reference screen of the Frosted Care design system.
// Ports the design frame "Patient Home - Frosted"; see design.md.
//
// Screen order is fixed by §7: greeting → search → the ONE primary object on
// glass → a hairline data section → service grid → a secondary glass block,
// with the assistant pill fixed over everything.
//
// Exactly three elements sit on glass here (§1 "glass is earned"): the next
// appointment, the prep block, and the assistant pill — plus the search field,
// which §1 explicitly allows. Everything else is bare on the canvas, separated
// by hairlines and space.
import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

import { useMe } from '@/api/useMe';
import { useNotifications } from '@/notifications/NotificationsProvider';
import { colors, font, sizes, space, type } from '@/theme/tokens';
import { upcomingAppointment } from '@/data/patient-home';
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
  Hairline,
  InkButton,
  MetricBlock,
  ProgressRing,
  SectionLabel,
  ServiceGrid,
  ServiceTile,
  TodoRow,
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

/* ─── screen data ───────────────────────────────────────────────────── */

// TODO(user): body metrics have no backend field yet. These are placeholders —
// swap them for the real vitals once /patients/me/ carries them.
const BODY = { bmi: '22.4', band: 'Healthy range', pct: 41, age: '32', height: '165 cm', weight: '61 kg' };

// TODO(user): visit-prep has no endpoint yet.
const PREP_TOTAL = 6;
const PREP_DONE = 2;
const PREP_OPEN = [
  { text: 'Confirm your 10-hour fasting window', mark: 'Wed', tone: 'warn' as const },
  { text: 'Log two more blood-pressure readings', mark: '2 left', tone: 'mute' as const },
];

// Four lines cross-fading on a 14s loop (§6). "How can I help?" stays first.
const PILL_QUESTIONS = [
  'How can I help?',
  'Prep me for Thursday',
  'Explain my lab results',
  'Refill my prescription',
] as const;

const greetingFor = (hour: number) => (hour < 12 ? 'Morning' : hour < 17 ? 'Afternoon' : 'Evening');

export default function PatientHome() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { me } = useMe();
  const { unreadCount } = useNotifications();

  const firstName = me?.name?.split(' ')[0] ?? 'there';
  const now = new Date();
  const dateLine = now.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'long' });
  const greeting = greetingFor(now.getHours());

  const appt = upcomingAppointment;
  // No bottom tab bar on this screen — the "Go to" grid is the navigation and
  // the pill is the only fixed chrome, so it sits at the design's 32 (§6).
  const pillBottom = insets.bottom + 32;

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

        {/* ── search (glass, §1 allows it) ─────────────────────────── */}
        <Pressable
          onPress={() => router.push('/(patient)/doctors')}
          accessibilityRole="search"
          accessibilityLabel="Search doctors, meds and results">
          <Glass level="light" radius={999} style={styles.search}>
            <View style={styles.searchInner}>
              <SearchIcon />
              <Text style={styles.searchPlaceholder}>Doctors, meds, results…</Text>
            </View>
          </Glass>
        </Pressable>

        {/* ── the ONE primary object, on heavy glass ───────────────── */}
        <Glass level="heavy" padding={space.glass} style={styles.apptCard}>
          <View style={styles.apptHead}>
            <SectionLabel style={styles.apptLabel}>Next</SectionLabel>
            <Chip tone="ok">In 2 days</Chip>
          </View>
          <View style={styles.apptRow}>
            <Avatar initials={appt.initials} size={46} />
            <View style={styles.apptInfo}>
              <CardTitle>{appt.doctor}</CardTitle>
              <Text style={styles.apptMeta}>
                {appt.spec} · {appt.date}, {appt.time}
              </Text>
            </View>
          </View>
          <ButtonRow>
            <InkButton
              label="Join video"
              icon={<VideoIcon />}
              onPress={() => router.push(`/(patient)/doctor/${appt.doctorId}`)}
              style={styles.flex1}
            />
            <GhostButton
              label="Reschedule"
              onPress={() => router.push('/(patient)/appointments')}
              style={styles.flex1}
            />
          </ButtonRow>
        </Glass>

        {/* ── hairline data section: the ONE oversized numeral ─────── */}
        <MetricBlock
          label="Body"
          value={BODY.bmi}
          captionTop="BMI"
          captionBottom={BODY.band}
          trackPct={BODY.pct}
          facts={[
            { k: 'Age', v: BODY.age },
            { k: 'Height', v: BODY.height },
            { k: 'Weight', v: BODY.weight },
          ]}
          style={styles.section}
        />

        {/* ── service grid — this IS the navigation for this screen ──
             It covers every destination the old bottom tab bar carried
             (Doctors / Appointments / Reports) plus Meds and Records.
             Four service tints, and the fifth tile takes the untinted
             `plain` treatment — §8 caps *tints* at four, not tiles. */}
        <SectionLabel style={styles.labelWide}>Go to</SectionLabel>
        <ServiceGrid style={styles.section}>
          <ServiceTile tint="doctors" label="Doctors" icon={DoctorsGlyph} onPress={() => router.push('/(patient)/doctors')} />
          <ServiceTile tint="meds" label="Meds" icon={MedsGlyph} onPress={() => router.push('/(patient)/prescriptions')} />
          <ServiceTile tint="records" label="Records" icon={RecordsGlyph} onPress={() => router.push('/(patient)/health-records')} />
          <ServiceTile tint="labs" label="Labs" icon={LabsGlyph} onPress={() => router.push('/(patient)/reports')} />
          <ServiceTile tint="plain" label="Appointments" icon={ApptGlyph} onPress={() => router.push('/(patient)/appointments')} />
        </ServiceGrid>

        {/* ── secondary glass block ────────────────────────────────── */}
        <View style={styles.prepHead}>
          <SectionLabel style={styles.apptLabel}>Prep for Thursday</SectionLabel>
          <Pressable
            onPress={() => router.push('/(patient)/health-records')}
            accessibilityRole="button"
            accessibilityLabel={`See all ${PREP_TOTAL} preparation steps`}
            hitSlop={12}>
            <Text style={styles.prepAll}>All {PREP_TOTAL}</Text>
          </Pressable>
        </View>
        <Glass level="soft" padding={space.glass}>
          <View style={styles.prepTop}>
            <ProgressRing done={PREP_DONE} total={PREP_TOTAL} />
            <View style={styles.prepSummary}>
              <Text style={styles.prepTitle}>Two steps done</Text>
              <Text style={styles.prepSub}>Finish the rest before your cardiology visit.</Text>
            </View>
          </View>
          <Hairline style={styles.prepRule} />
          <View style={styles.prepList}>
            {PREP_OPEN.map((item) => (
              <TodoRow key={item.text} text={item.text} mark={item.mark} markTone={item.tone} />
            ))}
          </View>
        </Glass>
      </ScrollView>

      {/* ── fixed assistant pill (§6) ────────────────────────────────── */}
      <FrostedScrim height={pillBottom + sizes.pillHeight + 40} />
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
  apptHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 15 },
  apptLabel: { marginBottom: 0 },
  apptRow: { flexDirection: 'row', alignItems: 'center', gap: 13, marginBottom: 18 },
  apptInfo: { flex: 1, minWidth: 0 },
  apptMeta: { ...type.meta, marginTop: 5 },
  flex1: { flex: 1 },

  section: { marginBottom: space.section },
  labelWide: { marginBottom: space.labelWide },

  prepHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: space.label },
  prepAll: { fontFamily: font.bodyMed, fontSize: 13, color: colors.accentInk },
  prepTop: { flexDirection: 'row', alignItems: 'center', gap: 15 },
  prepSummary: { flex: 1, minWidth: 0 },
  prepTitle: { fontFamily: font.bodyMed, fontSize: 15, color: colors.ink },
  prepSub: { ...type.meta, marginTop: 4, lineHeight: 19 },
  prepRule: { marginVertical: 18 },
  prepList: { gap: space.row },
});
