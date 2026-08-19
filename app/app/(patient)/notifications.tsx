// Notifications centre — Frosted Care. Lists the in-app notifications held by
// the shared NotificationsProvider (mounted in (patient)/_layout.tsx). Unread
// items show a dot; tapping marks one read; header actions mark all read / clear.
//
// One big thing (§1 rule 2): the 40px unread line. Glass is earned (§1 rule 1):
// the notification list is the one primary block, with hairline row separators
// instead of a card per notification.
import React from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path, Rect } from 'react-native-svg';

import { ScreenHeader } from '@/components/ScreenHeader';
import {
  BodyText,
  CardTitle,
  FrostedCanvas,
  GhostButton,
  Glass,
  Greeting,
  Hairline,
  Meta,
  SectionLabel,
} from '@/components/frosted';
import { colors, font, sizes, space } from '@/theme/tokens';
import { useNotifications, type NotificationKind } from '@/notifications/NotificationsProvider';

const KindIcon = ({ kind }: { kind: NotificationKind }) => {
  const common = {
    width: 20,
    height: 20,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: colors.primary,
    strokeWidth: 1.8,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
  };
  switch (kind) {
    case 'appointment':
      return (
        <Svg {...common}>
          <Rect x={3} y={4} width={18} height={18} rx={3} />
          <Path d="M3 9h18M8 2v4M16 2v4" />
        </Svg>
      );
    case 'prescription':
      return (
        <Svg {...common}>
          <Path d="M10.5 20.5a5 5 0 0 1-7-7l7-7a5 5 0 0 1 7 7z" />
          <Path d="m8.5 8.5 7 7" />
        </Svg>
      );
    case 'report':
      return (
        <Svg {...common}>
          <Path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z" />
          <Path d="M14 3v6h6M8 13h8M8 17h5" />
        </Svg>
      );
    default:
      return (
        <Svg {...common}>
          <Path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
          <Path d="M13.7 21a2 2 0 0 1-3.4 0" />
        </Svg>
      );
  }
};

export default function NotificationsScreen() {
  const insets = useSafeAreaInsets();
  const { notifications, unreadCount, markRead, markAllRead, clear } = useNotifications();

  return (
    <FrostedCanvas style={{ paddingTop: insets.top }}>
      <ScreenHeader
        title="Notifications"
        right={
          unreadCount > 0 ? (
            <Pressable
              onPress={markAllRead}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Mark all read"
              style={styles.headerActionBtn}>
              <Meta style={styles.headerAction}>Mark all</Meta>
            </Pressable>
          ) : null
        }
      />

      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <Greeting>{unreadCount > 0 ? `${unreadCount} unread` : 'All caught up'}</Greeting>
        {notifications.length > 0 ? (
          <GhostButton
            label="Clear"
            onPress={clear}
            style={styles.clear}
            accessibilityLabel="Clear all notifications"
          />
        ) : null}

        {notifications.length === 0 ? (
          <View style={styles.empty}>
            <Svg width={40} height={40} viewBox="0 0 24 24" fill="none" stroke={colors.faint} strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round">
              <Path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
              <Path d="M13.7 21a2 2 0 0 1-3.4 0" />
            </Svg>
            <CardTitle small>No notifications</CardTitle>
            <Meta style={styles.emptyBody}>Appointment, prescription and report updates will appear here.</Meta>
          </View>
        ) : (
          <>
            <SectionLabel style={styles.sectionLabel}>Recent</SectionLabel>
            <Glass level="heavy" padding={space.glass}>
              {notifications.map((n, i) => (
                <View key={n.id}>
                  {i > 0 ? <Hairline soft style={styles.rowRule} /> : null}
                  <Pressable
                    onPress={() => markRead(n.id)}
                    style={({ pressed }) => [styles.row, pressed ? styles.rowPressed : null]}
                    accessibilityRole="button"
                    accessibilityLabel={`${n.title}${n.read ? '' : ', unread'}`}>
                    <View style={styles.rowIcon}>
                      <KindIcon kind={n.kind} />
                    </View>
                    <View style={styles.rowBody}>
                      <View style={styles.rowHead}>
                        <CardTitle small style={[styles.rowTitle, n.read ? styles.rowTitleRead : null]} numberOfLines={1}>
                          {n.title}
                        </CardTitle>
                        {!n.read ? <View style={styles.unreadDot} /> : null}
                      </View>
                      <BodyText style={styles.rowText}>{n.body}</BodyText>
                      <Meta style={styles.rowTime}>{n.time}</Meta>
                    </View>
                  </Pressable>
                </View>
              ))}
            </Glass>

            <Glass level="soft" padding={space.glass} style={styles.closing}>
              <Meta>Appointment, prescription and report updates appear here.</Meta>
            </Glass>
          </>
        )}
      </ScrollView>
    </FrostedCanvas>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingHorizontal: sizes.screenHPad, paddingTop: 10, paddingBottom: 44 },

  headerActionBtn: { minHeight: sizes.hit, alignItems: 'flex-end', justifyContent: 'center' },
  // Same text-link treatment as the home screen's "All 6" (font.bodyMed 13 accent).
  headerAction: { fontFamily: font.bodyMed, fontSize: 13, color: colors.accentInk },

  clear: { alignSelf: 'flex-start', marginTop: space.label },
  sectionLabel: { marginTop: space.section },

  row: { flexDirection: 'row', gap: 14, minHeight: sizes.hit, paddingVertical: 15 },
  rowRule: { marginHorizontal: -space.glass },
  rowPressed: { opacity: 0.75 },
  rowIcon: { paddingTop: 2 },
  rowBody: { flex: 1, minWidth: 0 },
  rowHead: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  rowTitle: { flex: 1 },
  rowTitleRead: { color: colors.body },
  // Same 7px alert dot the home screen puts on the bell, so "unread" reads
  // identically in both places (the accent is a dot/bar only, never a panel).
  unreadDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.alert },
  rowText: { marginTop: 5, lineHeight: 21 },
  rowTime: { fontSize: 12, color: colors.muted, marginTop: 8 },

  closing: { marginTop: space.section },

  empty: { alignItems: 'center', paddingVertical: 80, gap: 12 },
  emptyBody: { textAlign: 'center', paddingHorizontal: 24, lineHeight: 20 },
});
