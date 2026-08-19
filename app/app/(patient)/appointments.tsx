// My appointments — Frosted Care. Upcoming appointments are the one primary
// list block (on glass, hairline-separated rows); past appointments are bare on
// the canvas. One big thing (§1 rule 2): the 40px greeting.
import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';

import { useAppointmentsApi } from '@/api/appointments';
import { formatLocal, isWithinJoinWindow, joinOpensAt } from '@/api/time';
import type { AppointmentDto } from '@/api/types';
import { PortalTabBar } from '@/components/PortalTabBar';
import { patientTabs } from '@/components/patientTabs';
import {
  BodyText,
  ButtonRow,
  CardTitle,
  Chip,
  FrostedCanvas,
  GhostButton,
  Glass,
  Greeting,
  Hairline,
  InkButton,
  Meta,
  SectionLabel,
  type ChipTone,
} from '@/components/frosted';
import { colors, sizes, space } from '@/theme/tokens';

// A cancelled appointment gets a `warn` chip — never a red fill (§8).
const STATUS_TONE: Record<AppointmentDto['status'], ChipTone> = {
  booked: 'ok',
  completed: 'mute',
  cancelled: 'warn',
};

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export default function AppointmentsScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { listAppointments, cancelAppointment } = useAppointmentsApi();

  const [appts, setAppts] = useState<AppointmentDto[] | null>(null);
  const [loading, setLoading] = useState(true);
  // A ticking clock so the Join button flips live as the window opens/closes.
  const [, setTick] = useState(0);

  const load = useCallback(async () => {
    try {
      const data = await listAppointments();
      setAppts(data.results);
    } catch {
      setAppts([]);
    } finally {
      setLoading(false);
    }
  }, [listAppointments]);

  useFocusEffect(
    useCallback(() => {
      void load();
      const id = setInterval(() => setTick((t) => t + 1), 30_000);
      return () => clearInterval(id);
    }, [load]),
  );

  const onCancel = (appt: AppointmentDto) => {
    Alert.alert(
      'Cancel appointment?',
      'The slot will be released for other patients.',
      [
        { text: 'Keep', style: 'cancel' },
        {
          text: 'Cancel appointment',
          style: 'destructive',
          onPress: async () => {
            try {
              await cancelAppointment(appt.id);
              await load();
            } catch {
              Alert.alert('Could not cancel', 'Please try again.');
            }
          },
        },
      ],
    );
  };

  const isUpcoming = (a: AppointmentDto) =>
    a.status === 'booked' && (a.kind === 'instant_video' || (a.slot != null && new Date(a.slot.endsAt).getTime() > Date.now()));

  const upcoming = (appts ?? []).filter(isUpcoming);
  const past = (appts ?? []).filter((a) => !isUpcoming(a));

  const renderRow = (a: AppointmentDto, upcomingRow: boolean, first: boolean) => {
    const joinable = isWithinJoinWindow(a);
    const opens = joinOpensAt(a);
    return (
      <View key={a.id}>
        {first ? null : <Hairline soft style={upcomingRow ? styles.rowRule : undefined} />}
        <View style={styles.row}>
          <View style={styles.rowHead}>
            <View style={styles.rowInfo}>
              <CardTitle small>{a.doctor.name}</CardTitle>
              <Meta style={styles.rowMeta}>{a.doctor.speciality}</Meta>
            </View>
            <Chip tone={STATUS_TONE[a.status]}>{cap(a.status)}</Chip>
          </View>

          <BodyText style={styles.time}>
            {a.kind === 'instant_video' ? 'Instant video' : a.slot ? formatLocal(a.slot.startsAt) : 'Instant video'}
          </BodyText>

          {upcomingRow ? (
            <ButtonRow style={styles.actions}>
              <InkButton
                label="Join call"
                style={styles.action}
                disabled={!joinable}
                onPress={() => router.push({ pathname: '/call/[channel]', params: { channel: a.channelName } })}
                accessibilityLabel={`Join call with ${a.doctor.name}`}
              />
              <GhostButton
                label="Cancel"
                style={styles.action}
                onPress={() => onCancel(a)}
                accessibilityLabel={`Cancel appointment with ${a.doctor.name}`}
              />
            </ButtonRow>
          ) : null}
          {upcomingRow && !joinable && opens ? <Meta style={styles.opensHint}>Opens {opens}</Meta> : null}
        </View>
      </View>
    );
  };

  // The loading frame keeps the greeting and the tab bar, so the screen does not
  // change shape between loading and loaded (it is a tab root, not a modal).
  if (loading) {
    return (
      <FrostedCanvas style={{ paddingTop: insets.top }}>
        <Greeting style={styles.title}>My{'\n'}appointments</Greeting>
        <ActivityIndicator style={styles.spinner} size="large" color={colors.ink} />
        <PortalTabBar items={patientTabs} />
      </FrostedCanvas>
    );
  }

  return (
    <FrostedCanvas style={{ paddingTop: insets.top }}>
      <Greeting style={styles.title}>My{'\n'}appointments</Greeting>

      <ScrollView contentContainerStyle={[styles.listInner, { paddingBottom: sizes.tabBarHeight + space.major }]}>
        {upcoming.length === 0 && past.length === 0 ? (
          <View style={styles.empty}>
            <BodyText style={styles.emptyText}>No appointments yet</BodyText>
            <GhostButton
              label="Find a doctor"
              onPress={() => router.push('/(patient)/doctors')}
              accessibilityLabel="Find a doctor"
            />
          </View>
        ) : null}

        {upcoming.length > 0 ? (
          <>
            <SectionLabel>Upcoming</SectionLabel>
            <Glass level="heavy" padding={space.glass}>
              {upcoming.map((a, i) => renderRow(a, true, i === 0))}
            </Glass>
          </>
        ) : null}

        {past.length > 0 ? (
          <>
            <SectionLabel style={upcoming.length > 0 ? styles.sectionLabel : undefined}>Past</SectionLabel>
            <View>
              {past.map((a, i) => renderRow(a, false, i === 0))}
              <Hairline />
            </View>
          </>
        ) : null}

        {upcoming.length + past.length > 0 ? (
          <Glass level="soft" padding={space.glass} style={styles.closing}>
            <Meta>Join opens shortly before your appointment. Cancelling releases the slot for other patients.</Meta>
          </Glass>
        ) : null}
      </ScrollView>

      <PortalTabBar items={patientTabs} />
    </FrostedCanvas>
  );
}

const styles = StyleSheet.create({
  title: { marginHorizontal: sizes.screenHPad, marginTop: 10, marginBottom: space.section },
  spinner: { marginTop: space.major },
  listInner: { paddingHorizontal: sizes.screenHPad },

  sectionLabel: { marginTop: space.section },

  row: { paddingVertical: 16 },
  rowRule: { marginHorizontal: -space.glass },
  rowHead: { flexDirection: 'row', alignItems: 'flex-start', gap: 14 },
  rowInfo: { flex: 1, minWidth: 0 },
  rowMeta: { marginTop: 4 },
  time: { marginTop: 10 },
  actions: { marginTop: 16 },
  action: { flex: 1 },
  opensHint: { marginTop: 10 },

  empty: { alignItems: 'center', gap: 16, paddingVertical: 60 },
  emptyText: { color: colors.body },

  closing: { marginTop: space.section },
});
