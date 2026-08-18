// Pharmacy Prescription Queue — Frosted Care (design.md).
//
// The ONE oversized element is the 64px <MetricBlock> numeral counting what is
// waiting (§1 rule 2); the old "Vihaa Pharmacy" caption and the ink count badge
// are demoted into its <Facts> row. Glass is earned by exactly one block: the
// next script to fill. The remaining queue is bare on the canvas with hairline
// row separators — never a card per row (§8).
//
// Priority reads as a <Chip>, never a coloured panel. Fill is the <InkButton>;
// Reserve is a <GhostButton> — a pharmacy cannot reject a doctor's prescription.
import React, { useState } from 'react';
import { View, ScrollView, StyleSheet, Alert } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { prescriptionQueue } from '../../src/data/provider-mock-screens';
import { OfflineBanner } from '@/components/OfflineBanner';
import { PortalTabBar, type TabItem } from '@/components/PortalTabBar';
import {
  ButtonRow,
  CardTitle,
  Chip,
  FrostedCanvas,
  GhostButton,
  Glass,
  Hairline,
  InkButton,
  MetricBlock,
  Meta,
  SectionLabel,
  type ChipTone,
} from '@/components/frosted';
import { colors, sizes, space } from '@/theme/tokens';

// Shared pharmacy tab set (Queue + Inventory). Line-style SVG glyphs; the
// floating chrome comes from the shared <PortalTabBar>.
const PHARMACY_TABS: TabItem[] = [
  {
    key: 'queue',
    label: 'Queue',
    route: '/(pharmacy)',
    icon: (color) => (
      <Svg width={19} height={19} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round">
        <Path d="M10.5 20.5a5 5 0 0 1-7-7l7-7a5 5 0 0 1 7 7z" />
        <Path d="m8.5 8.5 7 7" />
      </Svg>
    ),
  },
  {
    key: 'inventory',
    label: 'Inventory',
    route: '/(pharmacy)/inventory',
    icon: (color) => (
      <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
        <Path d="M3 9l1-5h16l1 5M4 9h16v11H4zM9 13h6" />
      </Svg>
    ),
  },
];

// Urgency never becomes a coloured panel (§8). RED and YELLOW both read `warn`;
// the level text keeps the distinction.
function toneFor(level: string): ChipTone {
  if (level === 'GREEN') return 'ok';
  if (level === 'RED' || level === 'YELLOW') return 'warn';
  return 'mute';
}

const PillGlyph = ({ color, size = 20 }: { color: string; size?: number }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round">
    <Path d="M10.5 20.5a5 5 0 0 1-7-7l7-7a5 5 0 0 1 7 7z" />
    <Path d="m8.5 8.5 7 7" />
  </Svg>
);

export default function PharmacyQueueScreen() {
  const insets = useSafeAreaInsets();
  const [queue, setQueue] = useState(prescriptionQueue);
  // A pharmacy cannot reject a doctor's prescription — it can only reserve the
  // stock (and the patient is notified) or fill it. Reserve keeps it in the
  // queue with a "Reserved" badge; fill dispenses it out of the queue.
  const [reserved, setReserved] = useState<Set<(typeof prescriptionQueue)[number]>>(new Set());

  const reserve = (item: (typeof prescriptionQueue)[number]) => {
    setReserved((prev) => new Set(prev).add(item));
    Alert.alert('Reserved', `${item.med} reserved for ${item.patient}. Patient notified to collect.`);
  };
  const fill = (item: (typeof prescriptionQueue)[number]) => {
    setQueue((prev) => prev.filter((q) => q !== item));
    Alert.alert('Filled', `${item.med} dispensed for ${item.patient}.`);
  };

  // The head of the queue is the screen's one primary object and the only thing
  // that earns glass; the rest stay bare on the canvas.
  const next = queue[0];
  const rest = queue.slice(1);

  const renderActions = (q: (typeof prescriptionQueue)[number]) => (
    <ButtonRow style={styles.actions}>
      {reserved.has(q) ? (
        <View style={styles.reservedSlot}>
          <Chip tone="ok">Reserved</Chip>
        </View>
      ) : (
        <GhostButton
          label="Reserve"
          onPress={() => reserve(q)}
          accessibilityLabel={`Reserve ${q.med} for ${q.patient}`}
          style={styles.flex1}
        />
      )}
      <InkButton
        label="Fill"
        onPress={() => fill(q)}
        accessibilityLabel={`Fill ${q.med} for ${q.patient}`}
        style={styles.flex1}
      />
    </ButtonRow>
  );

  return (
    <FrostedCanvas style={{ paddingTop: insets.top }}>
      <OfflineBanner />

      <ScrollView
        style={styles.list}
        contentContainerStyle={[
          styles.listInner,
          { paddingBottom: insets.bottom + sizes.tabBarHeight + 48 },
        ]}
        showsVerticalScrollIndicator={false}>
        {/* ── the ONE oversized element ────────────────────────────── */}
        <MetricBlock
          label="Prescription queue"
          value={String(queue.length)}
          captionTop="Waiting"
          captionBottom={queue.length === 1 ? 'script' : 'scripts'}
          captionBottomColor={colors.body}
          facts={[
            { k: 'Pharmacy', v: 'Vihaa Pharmacy' },
            { k: 'Reserved', v: String(queue.filter((q) => reserved.has(q)).length) },
          ]}
          style={styles.metric}
        />

        {queue.length === 0 ? (
          <Meta style={styles.emptyText}>Queue cleared — no prescriptions waiting.</Meta>
        ) : null}

        {/* ── the one primary object, on glass ───────────────────── */}
        {next ? (
          <Glass level="heavy" padding={space.glass} style={styles.nextCard}>
            <View style={styles.nextHead}>
              <SectionLabel style={styles.tightLabel}>Next to fill</SectionLabel>
              <Chip tone={toneFor(next.prio)}>{next.prio}</Chip>
            </View>
            <View style={styles.nextRow}>
              <PillGlyph color={colors.accentInk} size={22} />
              <View style={styles.medInfo}>
                <CardTitle numberOfLines={2}>{next.med}</CardTitle>
                <Meta style={styles.medMeta}>
                  {next.qty} · {next.patient} · {next.doctor}
                </Meta>
              </View>
            </View>
            <Meta style={styles.nextTime}>Received {next.time}</Meta>
            {renderActions(next)}
          </Glass>
        ) : null}

        {/* ── the rest of the queue: bare, hairline rows ─────────── */}
        {rest.length > 0 ? <SectionLabel>In queue</SectionLabel> : null}
        {rest.map((q, i) => (
          <View key={i}>
            <View style={styles.queueRow}>
              <PillGlyph color={colors.muted} />
              <View style={styles.medInfo}>
                <CardTitle small numberOfLines={1}>
                  {q.med}
                </CardTitle>
                <Meta numberOfLines={1} style={styles.medMeta}>
                  {q.qty} · {q.patient} · {q.doctor} · {q.time}
                </Meta>
              </View>
              <Chip tone={toneFor(q.prio)}>{q.prio}</Chip>
            </View>
            {renderActions(q)}
            <Hairline soft style={styles.rowRule} />
          </View>
        ))}
      </ScrollView>

      <PortalTabBar items={PHARMACY_TABS} />
    </FrostedCanvas>
  );
}

const styles = StyleSheet.create({
  list: { flex: 1 },
  listInner: { paddingHorizontal: sizes.screenHPad, paddingTop: 20 },
  flex1: { flex: 1 },

  metric: { marginBottom: space.section },
  emptyText: { textAlign: 'center', paddingVertical: 24 },

  nextCard: { marginBottom: space.major },
  nextHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 15,
  },
  tightLabel: { marginBottom: 0 },
  nextRow: { flexDirection: 'row', alignItems: 'center', gap: 13 },
  medInfo: { flex: 1, minWidth: 0 },
  medMeta: { marginTop: 5 },
  nextTime: { marginTop: 14 },

  actions: { marginTop: 15 },
  reservedSlot: { flex: 1, height: sizes.buttonHeight, justifyContent: 'center' },

  queueRow: { flexDirection: 'row', alignItems: 'center', gap: 13, paddingVertical: 15, minHeight: sizes.hit },
  rowRule: { marginTop: 18 },
});
