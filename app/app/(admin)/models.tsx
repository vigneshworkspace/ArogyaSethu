// Admin Models — Frosted Care (design.md).
//
// The ONE oversized element is the 64px <MetricBlock> numeral counting slots that
// are ready on this device, with the share on its 3px accent track and the stub
// count demoted into the <Facts> row (§1 rule 2, §6).
//
// A FAILED LOAD IS NEVER A RED OR AMBER PANEL: an unreachable gateway is a
// <SafetyNote> (4px #D98C7F bar) with an <InkButton> retry, and a stub slot is a
// <Chip tone="warn"> — the old ⚠ amber badge is gone (no emoji, §8). Rows are
// hairline-separated inside one glass panel, never a panel per section.
import React, { useCallback, useEffect, useState } from 'react';
import {
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AdminTabBar } from '@/components/AdminTabBar';
import { useModelStatuses } from '@/models/manager';
import type { ModelStatus } from '@/models/types';
import { getGatewayHealth, type GatewayHealth } from '@/api/gateway';
import {
  CardTitle,
  Chip,
  FrostedCanvas,
  Glass,
  Hairline,
  InkButton,
  MetricBlock,
  Meta,
  SafetyNote,
  SectionLabel,
} from '@/components/frosted';
import { colors, sizes, space } from '@/theme/tokens';
import { t, type Lang } from '@/i18n';

const LANG: Lang = 'en';

/** Human label + DEMO flag for a device slot's state (§9.3). */
function deviceStateLabel(status: ModelStatus): { label: string; demo: boolean } {
  const s = status.state;
  switch (s.kind) {
    case 'downloading':
      return { label: `downloading ${Math.round(s.pct * 100)}%`, demo: false };
    case 'unsupported':
      return { label: `unsupported (needs ${s.minRamMb} MB)`, demo: false };
    case 'stub':
      return { label: 'stub', demo: true };
    default:
      return { label: s.kind, demo: false };
  }
}

export default function AdminModels() {
  const insets = useSafeAreaInsets();
  const deviceSlots = useModelStatuses();

  const [health, setHealth] = useState<GatewayHealth | null>(null);
  const [gatewayError, setGatewayError] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const loadGateway = useCallback(async () => {
    setGatewayError(false);
    try {
      setHealth(await getGatewayHealth());
    } catch {
      setHealth(null);
      setGatewayError(true);
    }
  }, []);

  useEffect(() => {
    void loadGateway();
  }, [loadGateway]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await loadGateway(); // device section is live via the store; nothing to fetch
    setRefreshing(false);
  }, [loadGateway]);

  // Display-only tallies for the headline metric. No slot state is derived from
  // these and nothing downstream reads them.
  const readyCount = deviceSlots.filter(
    (s) => s.state.kind === 'loaded' || s.state.kind === 'downloaded',
  ).length;
  const stubCount = deviceSlots.filter((s) => s.state.kind === 'stub').length;

  // Same inset handling as the other admin roots: the canvas clears the status bar.
  return (
    <FrostedCanvas style={{ paddingTop: insets.top }}>
      <ScrollView
        contentContainerStyle={[
          styles.inner,
          { paddingTop: 20, paddingBottom: insets.bottom + sizes.tabBarHeight + 48 },
        ]}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
      >
        {/* ── the ONE oversized element ────────────────────────────── */}
        <MetricBlock
          label={t(LANG, 'admin.modelsTitle')}
          value={String(readyCount)}
          captionTop="Ready"
          captionBottom={`of ${deviceSlots.length} slots`}
          captionBottomColor={colors.body}
          trackPct={deviceSlots.length === 0 ? undefined : (readyCount / deviceSlots.length) * 100}
          facts={[
            { k: 'Stubbed', v: String(stubCount) },
            { k: 'Gateway', v: gatewayError ? 'Unreachable' : health ? 'Online' : '…' },
          ]}
          style={styles.metric}
        />

        {/* This device — always renders from local manager state (offline-capable). */}
        <SectionLabel>{t(LANG, 'admin.deviceSection')}</SectionLabel>
        <Glass level="soft" padding={space.glass} style={styles.block}>
          {deviceSlots.map((slot, i) => {
            const { label, demo } = deviceStateLabel(slot);
            return (
              <View key={slot.slot}>
                {i > 0 ? <Hairline soft /> : null}
                <View style={styles.row}>
                  <View style={styles.rowInfo}>
                    <CardTitle small numberOfLines={1} style={styles.slotName}>
                      {slot.name}
                    </CardTitle>
                    <Meta style={styles.slotVer}>{slot.version ?? '—'}</Meta>
                  </View>
                  {demo ? <Chip tone="warn">{t(LANG, 'admin.demoBadge')}</Chip> : null}
                  <Chip tone="mute">{label}</Chip>
                </View>
              </View>
            );
          })}
        </Glass>

        {/* AI Gateway — independent failure surface; never fails the whole screen. */}
        <SectionLabel>{t(LANG, 'admin.gatewaySection')}</SectionLabel>
        {gatewayError ? (
          <View>
            <SafetyNote>{t(LANG, 'admin.gatewayUnreachable')}</SafetyNote>
            <InkButton
              label={t(LANG, 'admin.retry')}
              onPress={() => void loadGateway()}
              style={styles.retryBtn}
            />
          </View>
        ) : health ? (
          <>
            {Object.keys(health.slots).map((key, i) => {
              const value = health.slots[key];
              const demo = key === 'tree' && value === 'stub';
              return (
                <View key={key}>
                  {i > 0 ? <Hairline soft /> : null}
                  <View style={styles.row}>
                    <CardTitle small numberOfLines={1} style={styles.gatewayName}>
                      {key}
                    </CardTitle>
                    {demo ? <Chip tone="warn">{t(LANG, 'admin.demoBadge')}</Chip> : null}
                    <Chip tone="mute">{value}</Chip>
                  </View>
                </View>
              );
            })}
            <Hairline />
          </>
        ) : (
          <Meta>…</Meta>
        )}
      </ScrollView>

      <AdminTabBar />
    </FrostedCanvas>
  );
}

const styles = StyleSheet.create({
  inner: { paddingHorizontal: sizes.screenHPad },

  metric: { marginBottom: space.section },
  block: { marginBottom: space.major },

  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 15, minHeight: sizes.hit },
  rowInfo: { flex: 1, minWidth: 0 },
  slotName: { textTransform: 'capitalize' },
  gatewayName: { flex: 1, minWidth: 0, textTransform: 'capitalize' },
  slotVer: { marginTop: 3 },

  retryBtn: { alignSelf: 'flex-start', marginTop: space.label },
});
