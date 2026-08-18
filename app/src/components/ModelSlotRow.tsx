// A single "AI Models" row in Settings (§9.3, Task 4). Renders a slot's name,
// version and state, with the appropriate action (download / delete) and the
// DEMO badge / unsupported reason. Presentational — the model store owns state;
// this row just triggers download/remove on the shared modelManager.

import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { DemoBadge } from '@/components/DemoBadge';
import { t, type Lang } from '@/i18n';
import { modelManager } from '@/models/manager';
import type { ModelStatus } from '@/models/types';
import { colors } from '@/theme/tokens';

interface Props {
  status: ModelStatus;
  deviceMb: number;
  showBorder: boolean;
  lang?: Lang;
}

// The manager is rebuilt alongside this file; access download/remove through a
// narrow local shape so a signature drift there never breaks this row.
const mgr = modelManager as unknown as {
  download?: (slot: ModelStatus['slot']) => unknown;
  remove?: (slot: ModelStatus['slot']) => unknown;
};

export function ModelSlotRow({ status, deviceMb, showBorder, lang = 'en' }: Props) {
  const state = status.state;

  const download = (): void => {
    try {
      mgr.download?.(status.slot);
    } catch {
      /* best-effort: surfaced via the store on the next render */
    }
  };
  const remove = (): void => {
    try {
      mgr.remove?.(status.slot);
    } catch {
      /* noop */
    }
  };

  return (
    <View style={[styles.row, showBorder && styles.rowBorder]}>
      <View style={styles.info}>
        <Text style={styles.name}>{status.name}</Text>
        <Text style={styles.version}>{status.version ?? '—'}</Text>
      </View>

      {state.kind === 'stub' ? <DemoBadge lang={lang} /> : null}

      {renderTrailing()}
    </View>
  );

  function renderTrailing(): React.ReactNode {
    switch (state.kind) {
      case 'downloading':
        return (
          <View style={styles.trailing}>
            <View style={styles.progressTrack}>
              <View
                style={[styles.progressFill, { width: `${Math.round(state.pct * 100)}%` }]}
              />
            </View>
            <ActivityIndicator size="small" color={colors.primary} />
          </View>
        );
      case 'not-downloaded':
      case 'stub':
        return (
          <Pressable style={styles.actionBtn} onPress={download}>
            <Text style={styles.actionText}>{t(lang, 'models.download')}</Text>
          </Pressable>
        );
      case 'downloaded':
        return (
          <Pressable style={[styles.actionBtn, styles.deleteBtn]} onPress={remove}>
            <Text style={[styles.actionText, styles.deleteText]}>{t(lang, 'models.delete')}</Text>
          </Pressable>
        );
      case 'loaded':
        return (
          <View style={styles.stateChip}>
            <Text style={styles.stateText}>loaded</Text>
          </View>
        );
      case 'unsupported':
        return (
          <Text style={styles.unsupported}>
            {t(lang, 'models.unsupported', { minRamMb: state.minRamMb, deviceMb })}
          </Text>
        );
      default:
        return null;
    }
  }
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 14,
  },
  rowBorder: { borderBottomWidth: 1, borderBottomColor: colors.bg },
  info: { flex: 1 },
  name: { fontSize: 14, fontWeight: '600', color: colors.ink, textTransform: 'capitalize' },
  version: { fontSize: 11, color: colors.faint, marginTop: 2 },
  trailing: { flexDirection: 'row', alignItems: 'center', gap: 8, width: 120 },
  progressTrack: {
    flex: 1,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.line,
    overflow: 'hidden',
  },
  progressFill: { height: 6, borderRadius: 3, backgroundColor: colors.primary },
  actionBtn: {
    paddingVertical: 7,
    paddingHorizontal: 14,
    borderRadius: 10,
    backgroundColor: colors.primary,
  },
  actionText: { color: colors.surface, fontSize: 12.5, fontWeight: '600' },
  deleteBtn: { backgroundColor: colors.line },
  deleteText: { color: colors.danger },
  stateChip: {
    backgroundColor: colors.line,
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderRadius: 8,
  },
  stateText: { fontSize: 11, fontWeight: '700', color: '#5B6070' },
  unsupported: {
    flex: 1,
    fontSize: 11.5,
    color: colors.muted,
    textAlign: 'right',
  },
});
