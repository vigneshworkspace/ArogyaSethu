// Settings — Frosted Care (design.md).
//
// The ONE oversized element is the 40px <Greeting> carrying the account name.
// Per the brief this screen gets exactly ONE glass panel for the whole list, not
// a panel per row: preferences and on-device models share it, separated by
// hairlines, each row a 15px/500 title over a 13px `colors.body` description.
//
// This screen is reached by EVERY role (admin dashboard gear, patient profile),
// so the identity in the hero comes from useMe() — the live Django
// /api/auth/me/ user — and nothing here may hardcode a name. It previously
// greeted every account as one demo doctor. Because it fetches, it carries all
// three states: placeholder while loading, a visible <SafetyNote> + Retry on
// failure, never a plausible-looking stand-in identity.
//
// The unsynced-outbox warning is a <SafetyNote> (4px #D98C7F bar) rather than
// the old amber panel, and Sign out is a <GhostButton> — destructive actions are
// never a red fill (§8).
//
// There is deliberately NO notifications toggle: the only notification store in
// the app is the in-memory, patient-group-scoped NotificationsProvider, which
// has no enable/disable concept and is not even mounted around this route. A
// switch here could animate but could not change anything, so it is gone rather
// than fake. Re-add it when a provider exists that can honour it.
import React, { useEffect, useState } from 'react';
import { View, Text, Pressable, ScrollView, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path, Circle } from 'react-native-svg';
import { useClerk } from '@clerk/clerk-expo';
import { useRouter } from 'expo-router';
import * as Device from 'expo-device';
import { useModelStatuses } from '@/models/manager';
import { useMe } from '@/api/useMe';
import { DemoBadge } from '@/components/DemoBadge';
import { ModelSlotRow } from '@/components/ModelSlotRow';
import { ScreenHeader } from '@/components/ScreenHeader';
import { getUnsyncedCount, retryFailed, subscribeOutbox } from '@/sync/outbox';
import { t, LANGS, type Lang } from '@/i18n';
import { ENV } from '@/config/env';
import {
  Avatar,
  FrostedCanvas,
  GhostButton,
  Glass,
  Greeting,
  Hairline,
  InkButton,
  Meta,
  SafetyNote,
  SectionLabel,
} from '@/components/frosted';
import { colors, sizes, space, type } from '@/theme/tokens';

// Native language names for the Language row. No global i18n state exists yet
// (the app hardcodes 'en'), so selection is local to this screen for now.
const LANG_LABELS: Record<Lang, string> = {
  en: 'English', hi: 'हिन्दी', bn: 'বাংলা', te: 'తెలుగు', mr: 'मराठी',
  ta: 'தமிழ்', ur: 'اردو', gu: 'ગુજરાતી', kn: 'ಕನ್ನಡ', or: 'ଓଡ଼ିଆ',
  ml: 'മലയാളം', pa: 'ਪੰਜਾਬੀ', as: 'অসমীয়া',
};

export default function SettingsScreen() {
  const insets = useSafeAreaInsets();
  const { signOut } = ENV.DEMO_BYPASS ? { signOut: async () => {} } : useClerk();
  const router = useRouter();
  const modelStatuses = useModelStatuses();
  const { me, loading: meLoading, error: meError, retry: retryMe } = useMe();
  const deviceMb = Math.round((Device.totalMemory ?? 0) / (1024 * 1024));
  const [unsynced, setUnsynced] = useState(0);
  const [lang, setLang] = useState<Lang>('en');

  const cycleLanguage = () =>
    setLang((prev) => LANGS[(LANGS.indexOf(prev) + 1) % LANGS.length]);

  useEffect(() => {
    const refresh = () => {
      void getUnsyncedCount().then(setUnsynced);
    };
    refresh();
    return subscribeOutbox(refresh);
  }, []);

  const handleSignOut = async () => {
    await signOut();
    router.replace('/(auth)/sign-in');
  };

  return (
    <FrostedCanvas style={{ paddingTop: insets.top }}>
      <ScreenHeader title="Settings" />

      <ScrollView
        style={styles.content}
        contentContainerStyle={[styles.scrollInner, { paddingBottom: insets.bottom + 48 }]}
        showsVerticalScrollIndicator={false}>
        {/* ── the ONE oversized element: the live account ──────────── */}
        <View style={styles.profileRow}>
          <View style={styles.profileText}>
            <SectionLabel>Account</SectionLabel>
            {/* Placeholders name their own state — never a stand-in person. */}
            <Greeting numberOfLines={2}>
              {me ? me.name : meLoading ? 'Loading…' : 'Your account'}
            </Greeting>
            <Meta style={styles.profileEmail} numberOfLines={1}>
              {me ? me.email : meLoading ? 'Fetching your details' : 'Email unavailable'}
            </Meta>
          </View>
          <Avatar initials={me?.initials ?? '—'} size={46} />
        </View>

        {/* Load failure is visible and retryable; `detail` is rendered verbatim
            because it is the server's own reason (offline, 401, 5xx). */}
        {meError ? (
          <View style={styles.accountError}>
            <SafetyNote>{`Could not load your account — ${meError.detail}`}</SafetyNote>
            <GhostButton label="Retry" onPress={retryMe} style={styles.retryBtn} />
          </View>
        ) : null}

        {/* DEMO_BYPASS synthesises the identity above locally (useMe never calls
            Django), so it must be labelled as demo like every other stub. */}
        {ENV.DEMO_BYPASS ? (
          <View style={styles.accountError}>
            <DemoBadge />
          </View>
        ) : null}

        {/* ── one glass panel for the whole list ──────────────────── */}
        <Glass level="soft" padding={space.glass}>
          <SectionLabel>Preferences</SectionLabel>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Language, ${LANG_LABELS[lang]}`}
            onPress={cycleLanguage}
            style={styles.row}>
            <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={colors.ink} strokeWidth={1.7} strokeLinecap="round">
              <Circle cx={12} cy={12} r={10} />
              <Path d="M2 12h20M12 2a15 15 0 0 1 0 20 15 15 0 0 1 0-20" />
            </Svg>
            <View style={styles.rowText}>
              <Text style={styles.rowTitle}>Language</Text>
              <Text style={styles.rowDesc}>Tap to cycle the interface language</Text>
            </View>
            <Text style={styles.rowValue}>{LANG_LABELS[lang]}</Text>
            <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke={colors.faint} strokeWidth={2} strokeLinecap="round">
              <Path d="m9 18 6-6-6-6" />
            </Svg>
          </Pressable>

          <Hairline soft />

          <SectionLabel style={styles.groupLabel}>AI models · on device</SectionLabel>
          {modelStatuses.map((m, i) => (
            <ModelSlotRow
              key={m.slot}
              status={m}
              deviceMb={deviceMb}
              showBorder={i < modelStatuses.length - 1}
            />
          ))}
        </Glass>

        {/* Unsynced outbox: the sanctioned 4px alert bar, never an amber panel. */}
        {unsynced > 0 ? (
          <View style={styles.unsyncedWrap}>
            <SafetyNote>{t('en', 'models.unsynced', { n: unsynced })}</SafetyNote>
            <InkButton
              label={t('en', 'models.retry')}
              onPress={() => void retryFailed()}
              style={styles.retryBtn}
            />
          </View>
        ) : null}

        <GhostButton
          label="Sign out"
          onPress={() => void handleSignOut()}
          style={styles.signOutBtn}
        />
      </ScrollView>
    </FrostedCanvas>
  );
}

const styles = StyleSheet.create({
  content: { flex: 1 },
  scrollInner: { paddingHorizontal: sizes.screenHPad, paddingTop: 20 },

  profileRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 16,
    marginBottom: space.section,
    minHeight: sizes.hit,
  },
  profileText: { flex: 1, minWidth: 0 },
  profileEmail: { marginTop: 8 },
  accountError: { marginTop: -space.label, marginBottom: space.section },

  row: { flexDirection: 'row', alignItems: 'center', gap: 13, paddingVertical: 14, minHeight: sizes.hit },
  rowText: { flex: 1, minWidth: 0 },
  rowTitle: { ...type.bodyMedText },
  rowDesc: { ...type.meta, fontSize: 13, marginTop: 3 },
  rowValue: { ...type.meta, fontSize: 13 },

  groupLabel: { marginTop: space.major },

  unsyncedWrap: { marginTop: space.section },
  retryBtn: { alignSelf: 'flex-start', marginTop: space.label },

  signOutBtn: { marginTop: space.major },
});
