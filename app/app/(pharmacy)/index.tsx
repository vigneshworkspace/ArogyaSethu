// Pharmacy Prescription Queue — Frosted Care (design.md).
//
// Live data: `GET /api/prescriptions/?status=pending` (FIFO, server-ordered —
// never re-sorted here) with `POST {id}/fill/` and `POST {id}/reject/` as the
// two actions. There is no "reserve" concept in the backend and nothing notifies
// a patient, so neither is offered: an action reports success only after a 2xx,
// and a failure is a visible <SafetyNote>, never a swallowed error.
//
// Filling marks the queue row dispensed; it does NOT decrement stock (only
// billing a sale does, `POST /api/sales/`, which no screen exposes yet) — the
// closing note says so rather than implying inventory moved.
//
// The queryset is also NOT pharmacy-scoped server-side (PrescriptionViewSet
// queries every row), so nothing here may call this "your pharmacy's" queue.
//
// The ONE oversized element is the 64px <MetricBlock> numeral counting what is
// waiting (§1 rule 2). Glass is earned by exactly one block: the next script to
// fill. The remaining queue is bare on the canvas with hairline row separators —
// never a card per row (§8). Actions are ink; reject is a <GhostButton>, never a
// red fill.
import React, { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';
import Svg, { Path } from 'react-native-svg';

import { usePrescriptionsApi } from '@/api/prescriptions';
import { formatLocal } from '@/api/time';
import { ApiError, type PrescriptionDto } from '@/api/types';
import { DemoBadge } from '@/components/DemoBadge';
import { OfflineBanner } from '@/components/OfflineBanner';
import { PortalTabBar, type TabItem } from '@/components/PortalTabBar';
import {
  ButtonRow,
  CardTitle,
  FrostedCanvas,
  GhostButton,
  Glass,
  Hairline,
  InkButton,
  MetricBlock,
  Meta,
  SafetyNote,
  SectionLabel,
} from '@/components/frosted';
import { ENV } from '@/config/env';
import { colors, radius, sizes, space } from '@/theme/tokens';

// DRF PAGE_SIZE (config/settings.py). The client unwraps `.results`, so a
// fuller queue than one page is silently truncated — say so instead of
// presenting a page count as the whole queue.
const PAGE_SIZE = 50;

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

const PillGlyph = ({ color, size = 20 }: { color: string; size?: number }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round">
    <Path d="M10.5 20.5a5 5 0 0 1-7-7l7-7a5 5 0 0 1 7 7z" />
    <Path d="m8.5 8.5 7 7" />
  </Svg>
);

/**
 * Server-supplied `detail` verbatim where there is one (a 403 "no pharmacy
 * linked to this account" is an actionable setup problem, not a transient
 * blip); an offline transport error says so explicitly.
 */
function describe(err: unknown, fallback: string): string {
  if (err instanceof ApiError) {
    if (err.offline) return `${fallback} You appear to be offline.`;
    return err.detail || fallback;
  }
  return fallback;
}

export default function PharmacyQueueScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { listPrescriptions, fillPrescription, rejectPrescription } = usePrescriptionsApi();

  const [queue, setQueue] = useState<PrescriptionDto[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // An action failure is reported separately from a load failure, so a rejected
  // fill never blanks out a queue that is still on screen.
  const [actionError, setActionError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const inFlight = useRef(false);

  const load = useCallback(
    async (isRefresh = false) => {
      if (inFlight.current) return; // ignore overlapping loads
      inFlight.current = true;
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setError(null);
      try {
        const rows = await listPrescriptions({ status: 'pending' });
        // DEMO_BYPASS strips query params, so the pending filter has to hold
        // client-side too. filter() keeps the server's FIFO order intact.
        setQueue(rows.filter((p) => p.status === 'pending'));
      } catch (e) {
        setQueue(null);
        setError(describe(e, 'Could not load the prescription queue.'));
      } finally {
        inFlight.current = false;
        setLoading(false);
        setRefreshing(false);
      }
    },
    [listPrescriptions],
  );

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  // Success is whatever the server confirms: the row leaves the queue only
  // because the refreshed list no longer contains it.
  const runAction = async (p: PrescriptionDto, kind: 'fill' | 'reject') => {
    setBusyId(p.id);
    setActionError(null);
    try {
      if (kind === 'fill') await fillPrescription(p.id);
      else await rejectPrescription(p.id);
      await load(true);
    } catch (e) {
      setActionError(
        describe(
          e,
          kind === 'fill'
            ? `${p.medication} was not marked filled.`
            : `${p.medication} was not rejected.`,
        ),
      );
    } finally {
      setBusyId(null);
    }
  };

  const confirmReject = (p: PrescriptionDto) =>
    Alert.alert(
      'Reject this prescription?',
      `${p.medication} for ${p.patientName} will be marked rejected in the queue. Nobody is notified automatically — tell the prescriber yourself.`,
      [
        { text: 'Keep in queue', style: 'cancel' },
        { text: 'Reject', style: 'destructive', onPress: () => void runAction(p, 'reject') },
      ],
    );

  const rows = queue ?? [];
  // The head of the queue is the screen's one primary object and the only thing
  // that earns glass; the rest stay bare on the canvas.
  const next = rows[0];
  const rest = rows.slice(1);

  const prescriber = (p: PrescriptionDto) => p.doctorName || 'Prescriber not recorded';

  const renderActions = (p: PrescriptionDto) => (
    <ButtonRow style={styles.actions}>
      <GhostButton
        label="Reject"
        onPress={() => confirmReject(p)}
        disabled={busyId != null}
        accessibilityLabel={`Reject ${p.medication} for ${p.patientName}`}
        style={styles.flex1}
      />
      <InkButton
        label={busyId === p.id ? 'Working…' : 'Mark filled'}
        onPress={() => void runAction(p, 'fill')}
        disabled={busyId != null}
        accessibilityLabel={`Mark ${p.medication} for ${p.patientName} filled`}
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
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void load(true)} />}>
        <View style={styles.headerRow}>
          <SectionLabel style={styles.tightLabel}>Pharmacy</SectionLabel>
          <Pressable
            onPress={() => router.push('/settings')}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Settings">
            <Glass level="light" radius={radius.pill} style={styles.gearBtn}>
              <View style={styles.gearInner}>
                <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={colors.ink} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                  <Path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6" />
                </Svg>
              </View>
            </Glass>
          </Pressable>
        </View>

        {/* Demo fixtures are not a real queue — never let them read as one. */}
        {ENV.DEMO_BYPASS ? <View style={styles.demoWrap}><DemoBadge /></View> : null}

        {loading ? (
          <View style={styles.center}>
            <ActivityIndicator size="large" color={colors.ink} />
          </View>
        ) : error ? (
          <View>
            <SafetyNote>{error}</SafetyNote>
            <InkButton label="Try again" onPress={() => void load()} style={styles.retryBtn} />
          </View>
        ) : (
          <>
            {/* ── the ONE oversized element ────────────────────────── */}
            <MetricBlock
              label="Prescription queue"
              value={String(rows.length)}
              captionTop="Waiting"
              captionBottom={rows.length === 1 ? 'script' : 'scripts'}
              captionBottomColor={colors.body}
              facts={next ? [{ k: 'Oldest', v: formatLocal(next.createdAt) }] : undefined}
              style={styles.metric}
            />

            {rows.length >= PAGE_SIZE ? (
              <Meta style={styles.pageNote}>
                Showing the first {PAGE_SIZE} pending scripts — there may be more.
              </Meta>
            ) : null}

            {actionError ? <SafetyNote style={styles.actionError}>{actionError}</SafetyNote> : null}

            {rows.length === 0 ? (
              <Meta style={styles.emptyText}>No prescriptions waiting.</Meta>
            ) : null}

            {/* ── the one primary object, on glass ───────────────────── */}
            {next ? (
              <Glass level="heavy" padding={space.glass} style={styles.nextCard}>
                <SectionLabel style={styles.tightLabel}>Next to fill</SectionLabel>
                <View style={styles.nextRow}>
                  <PillGlyph color={colors.accentInk} size={22} />
                  <View style={styles.medInfo}>
                    <CardTitle numberOfLines={2}>{next.medication}</CardTitle>
                    <Meta style={styles.medMeta}>
                      {next.dosage ? `${next.dosage} · ` : ''}Qty {next.quantity} · {next.patientName}
                    </Meta>
                    <Meta style={styles.medMeta}>{prescriber(next)}</Meta>
                  </View>
                </View>
                {next.instructions ? <Meta style={styles.instructions}>{next.instructions}</Meta> : null}
                <Meta style={styles.nextTime}>Received {formatLocal(next.createdAt)}</Meta>
                {renderActions(next)}
              </Glass>
            ) : null}

            {/* ── the rest of the queue: bare, hairline rows ─────────── */}
            {rest.length > 0 ? <SectionLabel>In queue</SectionLabel> : null}
            {rest.map((p) => (
              <View key={p.id}>
                <View style={styles.queueRow}>
                  <PillGlyph color={colors.muted} />
                  <View style={styles.medInfo}>
                    <CardTitle small numberOfLines={1}>
                      {p.medication}
                    </CardTitle>
                    <Meta numberOfLines={1} style={styles.medMeta}>
                      Qty {p.quantity} · {p.patientName} · {prescriber(p)}
                    </Meta>
                    <Meta style={styles.medMeta}>Received {formatLocal(p.createdAt)}</Meta>
                  </View>
                </View>
                {renderActions(p)}
                <Hairline soft style={styles.rowRule} />
              </View>
            ))}

            {rows.length > 0 ? (
              <SafetyNote style={styles.closing}>
                Marking a script filled records it in the queue only — it does not
                change stock levels. Inventory moves when the sale is billed. This
                queue is shared: it is not scoped to one pharmacy branch.
              </SafetyNote>
            ) : null}
          </>
        )}
      </ScrollView>

      <PortalTabBar items={PHARMACY_TABS} />
    </FrostedCanvas>
  );
}

const styles = StyleSheet.create({
  list: { flex: 1 },
  listInner: { paddingHorizontal: sizes.screenHPad, paddingTop: 20 },
  flex1: { flex: 1 },

  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    marginBottom: space.label,
  },
  tightLabel: { marginBottom: 0 },
  gearBtn: { width: sizes.hit, height: sizes.hit },
  gearInner: { width: sizes.hit, height: sizes.hit, alignItems: 'center', justifyContent: 'center' },

  demoWrap: { marginBottom: space.label },
  center: { paddingVertical: 60, alignItems: 'center' },
  retryBtn: { alignSelf: 'flex-start', marginTop: space.label },

  metric: { marginBottom: space.section },
  pageNote: { marginBottom: space.section },
  actionError: { marginBottom: space.section },
  emptyText: { textAlign: 'center', paddingVertical: 24 },

  nextCard: { marginBottom: space.major },
  nextRow: { flexDirection: 'row', alignItems: 'center', gap: 13, marginTop: 15 },
  medInfo: { flex: 1, minWidth: 0 },
  medMeta: { marginTop: 5 },
  instructions: { marginTop: 14 },
  nextTime: { marginTop: 14 },

  actions: { marginTop: 15 },

  queueRow: { flexDirection: 'row', alignItems: 'center', gap: 13, paddingVertical: 15, minHeight: sizes.hit },
  rowRule: { marginTop: 18 },

  closing: { marginTop: space.section },
});
