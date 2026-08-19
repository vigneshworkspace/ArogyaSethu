// Admin Triage Log — Frosted Care (design.md).
//
// The ONE oversized element is the 40px <Greeting>. This is a log, so per §1/§8
// the rows sit bare on the canvas with `colors.lineSoft` separators — no card per
// row, no white-card shadows, so glass is spent on nothing here but restraint.
//
// A red flag is a <SafetyNote> (4px #D98C7F bar), not red text with a 🚩 — §8
// forbids the emoji and the alert colour as anything but that bar. A stubbed
// session is a <Chip tone="warn">, replacing the old amber ⚠ badge.
import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from 'expo-router';

import { AdminTabBar } from '@/components/AdminTabBar';
import { useAdminApi, type TriageSessionRow } from '@/api/admin';
import {
  Chip,
  FrostedCanvas,
  Greeting,
  Hairline,
  InkButton,
  Meta,
  SafetyNote,
  SectionLabel,
  type ChipTone,
} from '@/components/frosted';
import { colors, sizes, space } from '@/theme/tokens';
import { formatLocal } from '@/api/time';
import { t, type Lang } from '@/i18n';

const LANG: Lang = 'en';

// Urgency never becomes a coloured panel (§8). RED and YELLOW both read `warn`;
// the level text keeps the distinction.
function toneFor(level: string): ChipTone {
  if (level === 'GREEN') return 'ok';
  if (level === 'RED' || level === 'YELLOW') return 'warn';
  return 'mute';
}

export default function AdminTriageLog() {
  const insets = useSafeAreaInsets();
  const { listTriageSessions } = useAdminApi();
  const [rows, setRows] = useState<TriageSessionRow[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(false);
    try {
      const data = await listTriageSessions();
      // Sort newest first (don't assume server ordering).
      data.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      setRows(data);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, [listTriageSessions]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const renderRow = ({ item }: { item: TriageSessionRow }) => (
    <View>
      <View style={styles.row}>
        <View style={styles.rowHead}>
          <Chip tone={toneFor(item.level)}>{item.level}</Chip>
          <Chip tone="mute">{item.layerUsed}</Chip>
          {item.usedStub ? <Chip tone="warn">{t(LANG, 'admin.demoBadge')}</Chip> : null}
          <View style={styles.spacer} />
          <Meta>{formatLocal(item.createdAt)}</Meta>
        </View>
        {item.redFlagHit ? (
          <SafetyNote style={styles.redFlag}>{item.redFlagHit}</SafetyNote>
        ) : null}
      </View>
      <Hairline soft />
    </View>
  );

  // The tab bar stays put in both states — the portal chrome must not vanish and
  // strand you here. Both of its layers are absolute, so the centred content is
  // unaffected.
  if (loading) {
    return (
      <FrostedCanvas style={styles.centerScreen}>
        <ActivityIndicator size="large" color={colors.ink} />
        <AdminTabBar />
      </FrostedCanvas>
    );
  }

  if (error) {
    return (
      <FrostedCanvas style={styles.errorScreen}>
        <SafetyNote>{t(LANG, 'admin.errorLoading')}</SafetyNote>
        <InkButton
          label={t(LANG, 'admin.retry')}
          onPress={() => void load()}
          style={styles.retryBtn}
        />
        <AdminTabBar />
      </FrostedCanvas>
    );
  }

  return (
    <FrostedCanvas style={{ paddingTop: insets.top }}>
      <View style={styles.header}>
        <Greeting>{t(LANG, 'admin.triageLogTitle')}</Greeting>
      </View>

      <FlatList
        data={rows ?? []}
        keyExtractor={(r) => r.sessionUuid}
        renderItem={renderRow}
        contentContainerStyle={{
          paddingHorizontal: sizes.screenHPad,
          paddingBottom: insets.bottom + sizes.tabBarHeight + 48,
        }}
        ListHeaderComponent={
          <SectionLabel>
            {(rows ?? []).length} {(rows ?? []).length === 1 ? 'session' : 'sessions'}
          </SectionLabel>
        }
        ListEmptyComponent={<Meta style={styles.empty}>{t(LANG, 'admin.noSessions')}</Meta>}
      />

      <AdminTabBar />
    </FrostedCanvas>
  );
}

const styles = StyleSheet.create({
  centerScreen: { alignItems: 'center', justifyContent: 'center' },
  errorScreen: {
    alignItems: 'stretch',
    justifyContent: 'center',
    paddingHorizontal: sizes.screenHPad,
  },
  retryBtn: { alignSelf: 'flex-start', marginTop: space.label },

  header: { paddingHorizontal: sizes.screenHPad, paddingTop: 20, paddingBottom: 26 },

  row: { paddingVertical: 15, gap: 11 },
  rowHead: { flexDirection: 'row', alignItems: 'center', gap: 7, flexWrap: 'wrap' },
  spacer: { flex: 1 },
  redFlag: { marginTop: 0 },

  empty: { textAlign: 'center', marginTop: 60 },
});
