// Settings — Frosted Care (design.md).
//
// The ONE oversized element is the 40px <Greeting> carrying the account name.
// Per the brief this screen gets exactly ONE glass panel for the whole list, not
// a panel per row: preferences and on-device models share it, separated by
// hairlines, each row a 15px/500 title over a 13px `colors.body` description.
//
// The notifications toggle is INK when on (never green). The unsynced-outbox
// warning is a <SafetyNote> (4px #D98C7F bar) rather than the old amber panel,
// and Sign out is a <GhostButton> — destructive actions are never a red fill (§8).
import React, { useEffect, useState } from 'react';
import { View, Text, Pressable, ScrollView, StyleSheet, Alert } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path, Circle } from 'react-native-svg';
import { useClerk } from '@clerk/clerk-expo';
import { useRouter } from 'expo-router';
import * as Device from 'expo-device';
import { useModelStatuses } from '@/models/manager';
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
import { colors, radius, sizes, space, type } from '@/theme/tokens';

// Native language names for the Language row. No global i18n state exists yet
// (the app hardcodes 'en'), so selection is local to this screen for now.
const LANG_LABELS: Record<Lang, string> = {
  en: 'English', hi: 'हिन्दी', bn: 'বাংলা', te: 'తెలుగు', mr: 'मराठी',
  ta: 'தமிழ்', ur: 'اردو', gu: 'ગુજરાતી', kn: 'ಕನ್ನಡ', or: 'ଓଡ଼ିଆ',
  ml: 'മലയാളം', pa: 'ਪੰਜਾਬੀ', as: 'অসমীয়া',
};

const PROFILE_NAME = 'Dr. Alexander Bennett';
const PROFILE_EMAIL = 'bennett@arogyasethu.health';

export default function SettingsScreen() {
  const insets = useSafeAreaInsets();
  const { signOut } = ENV.DEMO_BYPASS ? { signOut: async () => {} } : useClerk();
  const router = useRouter();
  const modelStatuses = useModelStatuses();
  const deviceMb = Math.round((Device.totalMemory ?? 0) / (1024 * 1024));
  const [unsynced, setUnsynced] = useState(0);
  const [lang, setLang] = useState<Lang>('en');
  const [notificationsOn, setNotificationsOn] = useState(true);

  const cycleLanguage = () =>
    setLang((prev) => LANGS[(LANGS.indexOf(prev) + 1) % LANGS.length]);

  const openProfile = () =>
    Alert.alert('Account', `${PROFILE_NAME}\n${PROFILE_EMAIL}`);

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
        {/* ── the ONE oversized element ────────────────────────────── */}
        <Pressable
          style={styles.profileRow}
          accessibilityRole="button"
          accessibilityLabel={`Account: ${PROFILE_NAME}, ${PROFILE_EMAIL}`}
          onPress={openProfile}>
          <View style={styles.profileText}>
            <SectionLabel>Account</SectionLabel>
            <Greeting>{PROFILE_NAME}</Greeting>
            <Meta style={styles.profileEmail}>{PROFILE_EMAIL}</Meta>
          </View>
          <Avatar initials="AB" size={46} />
        </Pressable>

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

          <View style={styles.row}>
            <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={colors.ink} strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round">
              <Path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
              <Path d="M13.7 21a2 2 0 0 1-3.4 0" />
            </Svg>
            <View style={styles.rowText}>
              <Text style={styles.rowTitle}>Notifications</Text>
              <Text style={styles.rowDesc}>Appointment reminders and results</Text>
            </View>
            <Pressable
              accessibilityRole="switch"
              accessibilityLabel="Notifications"
              accessibilityState={{ checked: notificationsOn }}
              onPress={() => setNotificationsOn((v) => !v)}
              style={styles.toggleHit}>
              <View style={[styles.toggle, notificationsOn ? styles.toggleOn : styles.toggleOff]}>
                <View style={styles.toggleKnob} />
              </View>
            </Pressable>
          </View>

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

  row: { flexDirection: 'row', alignItems: 'center', gap: 13, paddingVertical: 14, minHeight: sizes.hit },
  rowText: { flex: 1, minWidth: 0 },
  rowTitle: { ...type.bodyMedText },
  rowDesc: { ...type.meta, fontSize: 13, marginTop: 3 },
  rowValue: { ...type.meta, fontSize: 13 },

  groupLabel: { marginTop: space.major },

  toggleHit: { width: sizes.hit, height: sizes.hit, alignItems: 'flex-end', justifyContent: 'center' },
  toggle: { width: 46, height: 27, borderRadius: radius.pill, padding: 3, justifyContent: 'center' },
  toggleOn: { backgroundColor: colors.ink, alignItems: 'flex-end' },
  toggleOff: { backgroundColor: 'rgba(29,26,40,0.14)', alignItems: 'flex-start' },
  toggleKnob: { width: 21, height: 21, borderRadius: 10.5, backgroundColor: '#FFFFFF' },

  unsyncedWrap: { marginTop: space.section },
  retryBtn: { alignSelf: 'flex-start', marginTop: space.label },

  signOutBtn: { marginTop: space.major },
});
