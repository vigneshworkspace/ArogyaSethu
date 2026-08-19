// Admin dashboard — Frosted Care (design.md).
//
// The three big-number stat tiles were three competing heroes; §1 rule 2 allows
// one. Bookings is promoted to the single 64px <MetricBlock> numeral and red
// flags + fill rate are demoted into its <Facts> row, closed by a hairline.
//
// The four-colour urgency donut is gone: §8 forbids multi-colour palettes, so
// both distributions now use the same single meter language — a 3px
// rgba(29,26,40,.1) track with a `colors.accent` fill. A failed load is a
// <SafetyNote>, never a red card.
import React, { useCallback, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';
import Svg, { Path } from 'react-native-svg';

import { OfflineBanner } from '@/components/OfflineBanner';
import { AdminTabBar } from '@/components/AdminTabBar';
import { useAdminApi, type AdminStats, type UrgencyLevel } from '@/api/admin';
import {
  FrostedCanvas,
  Glass,
  Hairline,
  InkButton,
  MetricBlock,
  Meta,
  SafetyNote,
  SectionLabel,
} from '@/components/frosted';
import { colors, font, radius, sizes, space } from '@/theme/tokens';
import { t, type Lang } from '@/i18n';

const LANG: Lang = 'en';
const LEVELS: UrgencyLevel[] = ['RED', 'YELLOW', 'GREEN', 'BLUE'];
const LAYERS = ['L1', 'L2', 'L3', 'fallback'] as const;

/** One distribution row: label, a 3px accent meter, and the raw count (§8 — a
 * single accent, never a palette). `max` is guarded by the caller so the width
 * never divides by zero. */
function MeterRow({ label, value, max }: { label: string; value: number; max: number }) {
  const pct = max > 0 ? Math.max(0, Math.min(100, (value / max) * 100)) : 0;
  return (
    <View style={styles.meterRow}>
      <Text style={styles.meterLabel}>{label}</Text>
      <View style={styles.meterTrack}>
        <View style={[styles.meterFill, { width: `${pct}%` }]} />
      </View>
      <Text style={styles.meterValue}>{value}</Text>
    </View>
  );
}

export default function AdminHome() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { getAdminStats } = useAdminApi();
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const inFlight = useRef(false);

  const load = useCallback(
    async (isRefresh = false) => {
      if (inFlight.current) return; // ignore duplicate/overlapping loads
      inFlight.current = true;
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setError(false);
      try {
        setStats(await getAdminStats());
      } catch {
        setError(true);
      } finally {
        inFlight.current = false;
        setLoading(false);
        setRefreshing(false);
      }
    },
    [getAdminStats],
  );

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const totalLevels = stats
    ? LEVELS.reduce((sum, l) => sum + stats.triageLevels[l], 0)
    : 0;
  const maxLayer = stats
    ? Math.max(1, ...LAYERS.map((l) => stats.layerUsage[l]))
    : 1;
  const maxLevel = stats ? Math.max(1, ...LEVELS.map((l) => stats.triageLevels[l])) : 1;

  // Same inset handling as the other portal roots: the canvas clears the status
  // bar, so the offline banner sits below it rather than under it.
  return (
    <FrostedCanvas style={{ paddingTop: insets.top }}>
      <OfflineBanner />
      <ScrollView
        contentContainerStyle={[
          styles.inner,
          { paddingTop: 20, paddingBottom: insets.bottom + sizes.tabBarHeight + 48 },
        ]}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => load(true)} />}
      >
        <View style={styles.headerRow}>
          <SectionLabel style={styles.tightLabel}>{t(LANG, 'admin.statsTitle')}</SectionLabel>
          <Pressable
            onPress={() => router.push('/settings')}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Settings"
          >
            <Glass level="light" radius={radius.pill} style={styles.gearBtn}>
              <View style={styles.gearInner}>
                <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={colors.ink} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                  <Path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6" />
                </Svg>
              </View>
            </Glass>
          </Pressable>
        </View>

        {loading ? (
          <View style={styles.center}>
            <ActivityIndicator size="large" color={colors.ink} />
          </View>
        ) : error || !stats ? (
          <View>
            <SafetyNote>{t(LANG, 'admin.errorLoading')}</SafetyNote>
            <InkButton
              label={t(LANG, 'admin.retry')}
              onPress={() => load()}
              style={styles.retryBtn}
            />
          </View>
        ) : (
          <>
            {/* ── the ONE oversized element ────────────────────────── */}
            <MetricBlock
              label={t(LANG, 'admin.bookings')}
              value={String(stats.bookings.total)}
              captionTop="Total"
              captionBottom="all time"
              captionBottomColor={colors.body}
              trackPct={stats.fillRate === null ? undefined : stats.fillRate * 100}
              facts={[
                { k: t(LANG, 'admin.redFlags'), v: String(stats.redFlagCount) },
                {
                  k: t(LANG, 'admin.fillRate'),
                  v: stats.fillRate === null ? '—' : `${Math.round(stats.fillRate * 100)}%`,
                },
              ]}
              style={styles.metric}
            />
            {stats.fillRate === null ? (
              <Meta style={styles.metricNote}>{t(LANG, 'admin.noPrescriptions')}</Meta>
            ) : null}

            {/* ── triage distribution, on glass ────────────────────── */}
            <SectionLabel>Triage levels</SectionLabel>
            <Glass level="soft" padding={space.glass} style={styles.block}>
              {totalLevels === 0 ? (
                <Meta style={styles.empty}>{t(LANG, 'admin.noTriageData')}</Meta>
              ) : (
                LEVELS.map((level) => (
                  <MeterRow
                    key={level}
                    label={level}
                    value={stats.triageLevels[level]}
                    max={maxLevel}
                  />
                ))
              )}
            </Glass>

            {/* ── layer usage: bare on the canvas ──────────────────── */}
            <SectionLabel>{t(LANG, 'admin.layerUsage')}</SectionLabel>
            {LAYERS.map((layer) => (
              <MeterRow key={layer} label={layer} value={stats.layerUsage[layer]} max={maxLayer} />
            ))}
            <Hairline style={styles.closingRule} />
          </>
        )}
      </ScrollView>

      <AdminTabBar />
    </FrostedCanvas>
  );
}

const styles = StyleSheet.create({
  inner: { paddingHorizontal: sizes.screenHPad },

  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    marginBottom: space.section,
  },
  tightLabel: { marginBottom: 0 },
  gearBtn: { width: sizes.hit, height: sizes.hit },
  gearInner: { width: sizes.hit, height: sizes.hit, alignItems: 'center', justifyContent: 'center' },

  center: { paddingVertical: 60, alignItems: 'center' },
  retryBtn: { alignSelf: 'flex-start', marginTop: space.label },

  metric: { marginBottom: space.section },
  metricNote: { marginTop: -space.label, marginBottom: space.section },

  block: { marginBottom: space.major },
  empty: { textAlign: 'center', paddingVertical: 32 },

  meterRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 34 },
  meterLabel: { width: 62, fontFamily: font.body, fontSize: 12, color: colors.muted },
  meterTrack: { flex: 1, height: 3, borderRadius: 999, backgroundColor: 'rgba(29,26,40,0.1)' },
  meterFill: { height: 3, borderRadius: 999, backgroundColor: colors.accent },
  meterValue: {
    minWidth: 30,
    textAlign: 'right',
    fontFamily: font.bodyMed,
    fontSize: 13,
    color: colors.ink,
  },

  closingRule: { marginTop: space.label },
});
