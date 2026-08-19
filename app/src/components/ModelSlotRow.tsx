// A single "AI Models" row in Settings (§9.3, Task 4). Renders a slot's name,
// version and state, with the appropriate action (download / delete) and the
// DEMO badge / unsupported reason. Presentational — the model store owns state;
// this row just triggers download/remove on the shared modelManager.
//
// download/remove are ASYNC, so a try/catch around the CALL cannot see a
// rejection — it has to be attached to the returned promise. Both are also
// fire-and-forget from here (the row never awaits), which is exactly how a
// failure becomes invisible. `runAction` therefore handles both a synchronous
// throw and a rejected promise, and puts the failure on screen as a
// <SafetyNote>. The manager happens to swallow its own errors today (it reverts
// the slot state instead of rejecting), but the narrow `unknown`-returning shape
// below deliberately does not rely on that.

import React, { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { DemoBadge } from '@/components/DemoBadge';
import { SafetyNote } from '@/components/frosted';
import { t, type Lang } from '@/i18n';
import { modelManager } from '@/models/manager';
import type { ModelStatus } from '@/models/types';
import { colors, space } from '@/theme/tokens';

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

// Untranslated: src/i18n has no key for an action failure, and that file belongs
// to the i18n lane. Add `models.downloadFailed` / `models.removeFailed` there and
// swap these for `t(lang, …)`.
const DOWNLOAD_FAILED = 'Download failed. Check your connection and tap Download again.';
const REMOVE_FAILED = 'Could not remove this model from the device.';

export function ModelSlotRow({ status, deviceMb, showBorder, lang = 'en' }: Props) {
  const state = status.state;
  const [failure, setFailure] = useState<string | null>(null);

  // One path for both actions: a sync throw lands in the catch, a rejected
  // promise in the .catch. Either way the user sees why nothing happened.
  const runAction = (
    fn: ((slot: ModelStatus['slot']) => unknown) | undefined,
    message: string,
  ): void => {
    setFailure(null);
    try {
      // Promise.resolve() is a no-op for a non-promise return (or a missing
      // method), so this stays correct whichever shape the manager exposes.
      void Promise.resolve(fn?.(status.slot)).catch(() => setFailure(message));
    } catch {
      setFailure(message);
    }
  };

  const download = (): void => runAction(mgr.download, DOWNLOAD_FAILED);
  const remove = (): void => runAction(mgr.remove, REMOVE_FAILED);

  return (
    <View style={showBorder ? styles.rowBorder : undefined}>
      <View style={styles.row}>
        <View style={styles.info}>
          <Text style={styles.name}>{status.name}</Text>
          <Text style={styles.version}>{status.version ?? '—'}</Text>
        </View>

        {state.kind === 'stub' ? <DemoBadge lang={lang} /> : null}

        {renderTrailing()}
      </View>

      {failure ? <SafetyNote style={styles.failure}>{failure}</SafetyNote> : null}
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
  // The failure note sits inside the row's block, above its closing rule.
  failure: { marginBottom: space.row },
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
