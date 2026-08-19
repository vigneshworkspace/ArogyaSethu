// Book Appointment — Frosted Care. §7 order: the doctor (the 40px greeting is
// the one big thing) → the booking panel, which is this screen's single primary
// object on glass → the action bar as the closing glass block.
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as Network from 'expo-network';

import { useAppointmentsApi } from '@/api/appointments';
import { useDoctorsApi } from '@/api/doctors';
import { formatLocalTime } from '@/api/time';
import { ApiError, type DoctorDto, type SlotDto } from '@/api/types';
import { ScreenHeader } from '@/components/ScreenHeader';
import {
  Avatar,
  BodyText,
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

function utcDate(offsetDays = 0): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + offsetDays);
  return d.toISOString().slice(0, 10);
}

/** Local calendar day key for a UTC instant (groups slots by device date). */
function localDayKey(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
}

/** "Dr. Belinda Lehner" → "BL" for the single accent-gradient avatar (§6). */
function initialsOf(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter((p) => p && !/^(dr|prof)\.?$/i.test(p));
  const first = parts[0]?.[0] ?? '';
  const last = parts.length > 1 ? parts[parts.length - 1][0] : '';
  return (first + last).toUpperCase() || 'DR';
}

export default function DoctorDetailScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { id, triageSessionUuid } = useLocalSearchParams<{ id: string; triageSessionUuid?: string }>();
  const docId = String(id);
  const uuid = triageSessionUuid ? String(triageSessionUuid) : undefined;

  const { getDoctor, getSlots } = useDoctorsApi();
  const { bookAppointment } = useAppointmentsApi();

  const [doctor, setDoctor] = useState<DoctorDto | null>(null);
  const [slots, setSlots] = useState<SlotDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const [selectedSlot, setSelectedSlot] = useState<number | null>(null);
  const [booking, setBooking] = useState(false);
  const [offline, setOffline] = useState(false);

  const refreshSlots = useCallback(async () => {
    const data = await getSlots(docId, utcDate(0), utcDate(13));
    setSlots(data);
    return data;
  }, [getSlots, docId]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const net = await Network.getNetworkStateAsync();
      setOffline(net.isConnected === false);
      const [doc] = await Promise.all([getDoctor(docId), refreshSlots()]);
      setDoctor(doc);
    } catch {
      // leave doctor null → error state
    } finally {
      setLoading(false);
    }
  }, [getDoctor, refreshSlots, docId]);

  useEffect(() => {
    void load();
  }, [load]);

  // Group slots by local day.
  const byDay = useMemo(() => {
    const map = new Map<string, SlotDto[]>();
    for (const s of slots) {
      const key = localDayKey(s.startsAt);
      const arr = map.get(key) ?? [];
      arr.push(s);
      map.set(key, arr);
    }
    return map;
  }, [slots]);

  const days = useMemo(() => Array.from(byDay.keys()), [byDay]);
  const activeDay = selectedDay && byDay.has(selectedDay) ? selectedDay : days[0] ?? null;
  const daySlots = activeDay ? byDay.get(activeDay) ?? [] : [];

  // Booking flows through the payment screen first (booking -> payment), which
  // is where POST /api/appointments/ (kind: 'scheduled') runs and the slot is
  // reserved — nothing is booked here. Doctor, slot and the triage session ride
  // along as params so payment can re-read them and keep the triage linkage.
  // "Video call now" skips payment and books instantly.
  const onBook = () => {
    if (selectedSlot == null || !doctor) return;
    router.push({
      pathname: '/(patient)/payment',
      params: {
        doctorId: String(doctor.id),
        slotId: String(selectedSlot),
        triageSessionUuid: uuid ?? '',
      },
    });
  };

  const onVideoNow = async () => {
    if (!doctor) return;
    setBooking(true);
    try {
      const appt = await bookAppointment({
        doctorId: doctor.id,
        kind: 'instant_video',
        triageSessionUuid: uuid,
      });
      router.push({
        pathname: '/call/[channel]',
        params: {
          channel: appt.channelName,
          peerName: doctor.name,
          peerSubtitle: `${doctor.speciality} · Video consult`,
        },
      });
    } catch (err) {
      Alert.alert('Could not start call', err instanceof ApiError ? err.detail : 'Please try again.');
    } finally {
      setBooking(false);
    }
  };

  if (loading) {
    return (
      <FrostedCanvas style={{ paddingTop: insets.top }}>
        <ScreenHeader title="Book Appointment" />
        <View style={styles.centerScreen}>
          <ActivityIndicator size="large" color={colors.ink} />
        </View>
      </FrostedCanvas>
    );
  }
  if (!doctor) {
    return (
      <FrostedCanvas style={{ paddingTop: insets.top }}>
        <ScreenHeader title="Book Appointment" />
        <View style={styles.centerScreen}>
          <SafetyNote style={styles.centerNote}>Could not load this doctor.</SafetyNote>
          <GhostButton label="Retry" onPress={load} accessibilityLabel="Retry loading this doctor" />
        </View>
      </FrostedCanvas>
    );
  }

  return (
    <FrostedCanvas style={{ paddingTop: insets.top }}>
      <ScreenHeader title="Book Appointment" />

      <ScrollView contentContainerStyle={styles.scrollInner}>
        <Avatar initials={initialsOf(doctor.name)} size={46} style={styles.avatar} />
        <Greeting>{doctor.name}</Greeting>
        <Meta style={styles.lede}>{doctor.speciality}</Meta>
        <Meta style={styles.metaLine}>{doctor.hospitalName} · {doctor.city}</Meta>
        <Meta style={styles.metaLine}>Rated {doctor.rating}</Meta>

        {/* The one primary object: choose a day, then a time. */}
        <Glass level="heavy" padding={space.glass} style={styles.panel}>
          {days.length === 0 ? (
            <>
              <SectionLabel>Availability</SectionLabel>
              <BodyText>No available slots — try Video call now.</BodyText>
            </>
          ) : (
            <>
              <SectionLabel>Select day</SectionLabel>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={styles.dayScroll}
                contentContainerStyle={styles.dayRow}>
                {days.map((d) => {
                  const active = activeDay === d;
                  return (
                    <Pressable
                      key={d}
                      onPress={() => { setSelectedDay(d); setSelectedSlot(null); }}
                      accessibilityRole="button"
                      accessibilityLabel={d}
                      accessibilityState={{ selected: active }}
                      style={({ pressed }) => [
                        styles.choice,
                        active ? styles.choiceActive : null,
                        pressed && !active ? styles.choicePressed : null,
                      ]}>
                      <Text style={[styles.choiceText, active ? styles.choiceTextActive : null]}>{d}</Text>
                    </Pressable>
                  );
                })}
              </ScrollView>

              <Hairline soft style={styles.panelRule} />

              <SectionLabel>Select time</SectionLabel>
              <View style={styles.timeGrid}>
                {daySlots.map((s) => {
                  const active = selectedSlot === s.id;
                  const label = formatLocalTime(s.startsAt);
                  return (
                    <Pressable
                      key={s.id}
                      onPress={() => setSelectedSlot(s.id)}
                      accessibilityRole="button"
                      accessibilityLabel={label}
                      accessibilityState={{ selected: active }}
                      style={({ pressed }) => [
                        styles.choice,
                        styles.timeCell,
                        active ? styles.choiceActive : null,
                        pressed && !active ? styles.choicePressed : null,
                      ]}>
                      <Text style={[styles.choiceText, active ? styles.choiceTextActive : null]}>{label}</Text>
                    </Pressable>
                  );
                })}
              </View>
            </>
          )}
        </Glass>
      </ScrollView>

      {/* Closing glass block: the actions, over the scrolling content. */}
      <Glass
        level="soft"
        radii={{ topLeft: radius.glass, topRight: radius.glass, bottomLeft: 0, bottomRight: 0 }}>
        <View style={[styles.bottomSection, { paddingBottom: Math.max(space.glass, insets.bottom) }]}>
          {/* `booking` belongs to the instant-video call, not to this button —
              this one only navigates, so it never shows a booking spinner. */}
          <InkButton
            label="Book appointment"
            disabled={selectedSlot == null || offline || booking}
            onPress={onBook}
            accessibilityLabel="Book appointment"
          />
          <GhostButton
            label={booking ? 'Starting…' : 'Video call now'}
            disabled={offline || booking}
            onPress={onVideoNow}
            accessibilityLabel="Start a video call now"
          />
          {offline ? <Meta style={styles.offlineHint}>Booking needs an internet connection.</Meta> : null}
        </View>
      </Glass>
    </FrostedCanvas>
  );
}

const styles = StyleSheet.create({
  centerScreen: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.label, paddingHorizontal: sizes.screenHPad },
  centerNote: { alignSelf: 'stretch' },

  scrollInner: { paddingHorizontal: sizes.screenHPad, paddingTop: 10, paddingBottom: space.major },
  avatar: { marginBottom: space.label },
  lede: { marginTop: 10 },
  metaLine: { marginTop: 4 },

  panel: { marginTop: space.section },
  panelRule: { marginHorizontal: -space.glass, marginVertical: space.glass },
  dayScroll: { flexGrow: 0 },
  dayRow: { gap: 9, paddingRight: 4 },

  choice: {
    minHeight: sizes.hit,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 15,
    borderRadius: radius.button,
    backgroundColor: 'rgba(255,255,255,0.55)',
    borderWidth: 1,
    borderColor: colors.rimBright,
  },
  choiceActive: { backgroundColor: colors.ink, borderColor: colors.ink },
  choicePressed: { opacity: 0.8 },
  choiceText: { fontFamily: font.bodyMed, fontSize: 13, color: colors.body },
  choiceTextActive: { color: '#fff' },
  timeCell: { flexGrow: 1, flexBasis: '29%' },
  timeGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 9 },

  bottomSection: { paddingHorizontal: space.glass, paddingTop: space.glass, gap: 9 },
  offlineHint: { textAlign: 'center' },
});
