// "Offline — data from <time>" banner (§14). Shown above a list when the
// screen is serving a cached payload (CachedResult.fromCache === true).
//
// FROSTED CARE: a <SafetyNote> — glass with a 4px alert bar and 12.5px muted
// copy. Never an amber panel.

import React from 'react';
import { StyleSheet, Text } from 'react-native';

import { t, type Lang } from '@/i18n';
import { SafetyNote } from '@/components/frosted';

interface Props {
  fetchedAt: string; // ISO timestamp of when the cached data was fetched
  lang?: Lang;
}

/** Compact relative time: "just now", "5 m ago", "3 h ago", "2 d ago". */
function relativeTime(iso: string): string {
  const then = Date.parse(iso);
  if (Number.isNaN(then)) return iso;
  const secs = Math.max(0, Math.round((Date.now() - then) / 1000));
  if (secs < 45) return 'just now';
  const mins = Math.round(secs / 60);
  if (mins < 60) return `${mins} m ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.round(hours / 24);
  return `${days} d ago`;
}

export function StaleBanner({ fetchedAt, lang = 'en' }: Props) {
  return (
    <SafetyNote style={styles.banner}>
      {/* Nested <Text> inherits the note's type; it only carries the test hook. */}
      <Text testID="stale-banner">{t(lang, 'offline.staleBanner', { time: relativeTime(fetchedAt) })}</Text>
    </SafetyNote>
  );
}

const styles = StyleSheet.create({
  banner: { marginBottom: 12 },
});
