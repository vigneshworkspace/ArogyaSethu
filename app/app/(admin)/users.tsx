// Admin Users — Frosted Care (design.md).
//
// The ONE oversized element is the 40px <Greeting>. This is a user list, so per
// §1/§8 the rows sit bare on the canvas with `colors.lineSoft` separators — no
// card per row, no white-card shadows. Glass is earned by the search field and
// by the role-editor sheet.
//
// "No Clerk account" is a <Chip tone="warn"> and the own-row guard is a
// <SafetyNote>; neither is an amber panel. Save is the <InkButton>, Cancel the
// <GhostButton>. Every role/permission guard below is unchanged.
import React, { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from 'expo-router';
import { useUser } from '@clerk/clerk-expo';
import Svg, { Circle, Path } from 'react-native-svg';

import { AdminTabBar } from '@/components/AdminTabBar';
import { useAdminApi, type AdminUser } from '@/api/admin';
import { ApiError } from '@/api/types';
import {
  Avatar,
  ButtonRow,
  CardTitle,
  Chip,
  Field,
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
import { colors, font, radius, sizes, space } from '@/theme/tokens';
import { t, type Lang } from '@/i18n';
import { ENV } from '@/config/env';

const LANG: Lang = 'en';
const ROLES = ['patient', 'doctor', 'pharmacy', 'admin'] as const;
type Role = (typeof ROLES)[number];

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const first = parts[0]?.[0] ?? '';
  const last = parts.length > 1 ? parts[parts.length - 1][0] : '';
  return (first + last).toUpperCase() || '?';
}

export default function AdminUsers() {
  const insets = useSafeAreaInsets();
  const { user: clerkUser } = ENV.DEMO_BYPASS ? { user: null } : useUser();
  const { listUsers, setUserRole } = useAdminApi();

  const [users, setUsers] = useState<AdminUser[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState<AdminUser | null>(null);
  const [pendingRole, setPendingRole] = useState<Role>('patient');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(false);
    try {
      setUsers(await listUsers());
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, [listUsers]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q || !users) return users ?? [];
    return users.filter(
      (u) => u.name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q),
    );
  }, [users, query]);

  const openEditor = (u: AdminUser) => {
    setEditing(u);
    setPendingRole((u.role as Role) ?? 'patient');
  };

  const closeEditor = () => setEditing(null);

  const isOwnRow = (u: AdminUser) =>
    clerkUser?.id != null && u.clerkId === clerkUser.id;

  const confirmSave = () => {
    if (!editing) return;
    Alert.alert(
      t(LANG, 'admin.changeRole'),
      t(LANG, 'admin.confirmRoleChange', { name: editing.name, role: pendingRole }),
      [
        { text: t(LANG, 'admin.cancel'), style: 'cancel' },
        { text: t(LANG, 'admin.save'), onPress: () => void doSave() },
      ],
    );
  };

  const doSave = async () => {
    if (!editing || saving) return;
    setSaving(true);
    try {
      const updated = await setUserRole(editing.id, pendingRole);
      // Success: mirror the server's row into local state (no optimistic update).
      setUsers((prev) =>
        (prev ?? []).map((u) => (u.id === updated.id ? updated : u)),
      );
      setEditing(null);
      Alert.alert(t(LANG, 'admin.roleUpdated'), `${updated.name} → ${updated.role}`);
    } catch (err) {
      // Surface the server detail verbatim (e.g. the Clerk-502 message). The
      // row is left UNCHANGED — a Clerk failure means nothing changed anywhere.
      const detail = err instanceof ApiError ? err.detail : String(err);
      Alert.alert(t(LANG, 'admin.roleUpdateFailed'), detail);
    } finally {
      setSaving(false);
    }
  };

  const renderRow = ({ item }: { item: AdminUser }) => {
    const noClerk = item.clerkId === null;
    return (
      <View>
        <Pressable
          style={styles.row}
          disabled={noClerk}
          onPress={() => openEditor(item)}
          accessibilityRole="button"
          accessibilityLabel={`${item.name || item.email}, role ${item.role}`}
          accessibilityState={{ disabled: noClerk }}
        >
          <Avatar initials={initialsOf(item.name || item.email)} size={42} />
          <View style={styles.rowInfo}>
            <CardTitle small numberOfLines={1}>
              {item.name || item.email}
            </CardTitle>
            <Meta numberOfLines={1} style={styles.email}>
              {item.email}
            </Meta>
            {noClerk ? (
              <View style={styles.noClerkRow}>
                <Chip tone="warn">{t(LANG, 'admin.noClerkAccount')}</Chip>
              </View>
            ) : null}
          </View>
          <Chip tone="mute">{item.role}</Chip>
        </Pressable>
        <Hairline soft />
      </View>
    );
  };

  if (loading) {
    return (
      // The tab bar stays put while loading — the portal chrome must not vanish
      // and strand you here. Both of its layers are absolute, so the centred
      // spinner is unaffected.
      <FrostedCanvas style={styles.centerScreen}>
        <ActivityIndicator size="large" color={colors.ink} />
        <AdminTabBar />
      </FrostedCanvas>
    );
  }

  return (
    <FrostedCanvas style={{ paddingTop: insets.top }}>
      <View style={styles.header}>
        <Greeting>{t(LANG, 'admin.usersTitle')}</Greeting>
      </View>

      <View style={styles.searchRow}>
        <Glass level="light" radius={radius.pill}>
          <View style={styles.searchInner}>
            <Svg width={17} height={17} viewBox="0 0 24 24" fill="none" stroke={colors.muted} strokeWidth={1.9} strokeLinecap="round">
              <Circle cx={11} cy={11} r={7} />
              <Path d="m20 20-3-3" />
            </Svg>
            <Field
              style={styles.searchInput}
              placeholder={t(LANG, 'admin.usersSearch')}
              accessibilityLabel={t(LANG, 'admin.usersSearch')}
              value={query}
              onChangeText={setQuery}
              autoCapitalize="none"
            />
          </View>
        </Glass>
      </View>

      {error ? (
        <View style={styles.errorWrap}>
          <SafetyNote>{t(LANG, 'admin.errorLoading')}</SafetyNote>
          <InkButton
            label={t(LANG, 'admin.retry')}
            onPress={() => void load()}
            style={styles.retryBtn}
          />
        </View>
      ) : null}

      <FlatList
        data={filtered}
        keyExtractor={(u) => String(u.id)}
        renderItem={renderRow}
        contentContainerStyle={{
          paddingHorizontal: sizes.screenHPad,
          paddingBottom: insets.bottom + sizes.tabBarHeight + 48,
        }}
        // Same count header as the triage log, and the reason this list needs no
        // separate empty state: a search that matches nothing reads "0 users"
        // rather than going silently blank.
        ListHeaderComponent={
          <SectionLabel>
            {filtered.length} {filtered.length === 1 ? 'user' : 'users'}
          </SectionLabel>
        }
      />

      <Modal visible={editing !== null} transparent animationType="slide" onRequestClose={closeEditor}>
        <View style={styles.modalBackdrop}>
          <Glass
            level="heavy"
            radii={{ topLeft: radius.glass, topRight: radius.glass, bottomLeft: 0, bottomRight: 0 }}>
            <View style={styles.modalCard}>
              <View style={styles.modalHeader}>
                <CardTitle numberOfLines={1} style={styles.modalTitle}>
                  {editing?.name || editing?.email}
                </CardTitle>
                <Pressable
                  style={styles.modalClose}
                  onPress={closeEditor}
                  hitSlop={10}
                  accessibilityRole="button"
                  accessibilityLabel={t(LANG, 'admin.cancel')}
                >
                  <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke={colors.muted} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
                    <Path d="M6 6l12 12M18 6 6 18" />
                  </Svg>
                </Pressable>
              </View>

              {editing && isOwnRow(editing) ? (
                <SafetyNote style={styles.ownRoleHint}>
                  {t(LANG, 'admin.cannotChangeOwnRole')}
                </SafetyNote>
              ) : null}

              <SectionLabel>{t(LANG, 'admin.changeRole')}</SectionLabel>
              {ROLES.map((role) => {
                // On your own row, non-admin options are disabled (server also
                // enforces this via a 403; the UI guard is convenience only).
                const disabled = editing != null && isOwnRow(editing) && role !== 'admin';
                const selected = pendingRole === role;
                return (
                  <View key={role}>
                    <Pressable
                      style={[styles.radioRow, disabled && styles.radioDisabled]}
                      disabled={disabled}
                      onPress={() => setPendingRole(role)}
                      accessibilityRole="radio"
                      accessibilityLabel={role}
                      accessibilityState={{ selected, disabled }}
                    >
                      <View style={[styles.radio, selected && styles.radioOn]} />
                      <Text style={styles.radioLabel}>{role}</Text>
                    </Pressable>
                    <Hairline soft />
                  </View>
                );
              })}

              <ButtonRow style={styles.modalActions}>
                <GhostButton
                  label={t(LANG, 'admin.cancel')}
                  onPress={closeEditor}
                  style={styles.flex1}
                />
                <InkButton
                  label={t(LANG, 'admin.save')}
                  disabled={saving}
                  onPress={confirmSave}
                  style={styles.flex1}
                />
              </ButtonRow>
            </View>
          </Glass>
        </View>
      </Modal>

      <AdminTabBar />
    </FrostedCanvas>
  );
}

const styles = StyleSheet.create({
  centerScreen: { alignItems: 'center', justifyContent: 'center' },
  flex1: { flex: 1 },

  header: { paddingHorizontal: sizes.screenHPad, paddingTop: 20, paddingBottom: 22 },

  searchRow: { paddingHorizontal: sizes.screenHPad, paddingBottom: space.section },
  searchInner: { flexDirection: 'row', alignItems: 'center', gap: 11, paddingHorizontal: 18 },
  searchInput: {
    flex: 1,
    borderWidth: 0,
    backgroundColor: 'transparent',
    paddingHorizontal: 0,
    fontSize: 15,
  },

  errorWrap: { paddingHorizontal: sizes.screenHPad, marginBottom: space.section },
  retryBtn: { alignSelf: 'flex-start', marginTop: space.label },

  row: { flexDirection: 'row', alignItems: 'center', gap: 13, paddingVertical: 15, minHeight: sizes.hit },
  rowInfo: { flex: 1, minWidth: 0 },
  email: { marginTop: 3 },
  noClerkRow: { marginTop: 7 },

  modalBackdrop: { flex: 1, backgroundColor: 'rgba(29,26,40,0.35)', justifyContent: 'flex-end' },
  modalCard: { paddingHorizontal: space.glass, paddingTop: space.glass, paddingBottom: 28 },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    marginBottom: space.section,
  },
  modalTitle: { flex: 1, minWidth: 0 },
  modalClose: { width: sizes.hit, height: sizes.hit, alignItems: 'flex-end', justifyContent: 'center' },
  ownRoleHint: { marginBottom: space.section },

  radioRow: { flexDirection: 'row', alignItems: 'center', gap: 13, paddingVertical: 13, minHeight: sizes.hit },
  radioDisabled: { opacity: 0.4 },
  radio: { width: 20, height: 20, borderRadius: 10, borderWidth: 1.5, borderColor: colors.faint },
  radioOn: { borderWidth: 0, backgroundColor: colors.ink },
  radioLabel: { fontFamily: font.bodyMed, fontSize: 15, color: colors.ink, textTransform: 'capitalize' },

  modalActions: { marginTop: space.section },
});
