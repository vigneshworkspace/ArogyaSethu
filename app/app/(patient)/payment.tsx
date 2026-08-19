// Confirm Payment — ports design frame "07 · Payment": doctor summary, amount,
// payment-method cards and a "Pay Now" button.
//
// This screen is where a SCHEDULED appointment is actually created: the doctor
// and slot ride in as route params from doctor/[id].tsx, and "Pay Now" POSTs
// /api/appointments/ (kind: 'scheduled'), which is what reserves the slot
// server-side. Navigation happens only after that 201 — otherwise the user would
// land on an appointments list that does not contain their booking.
//
// The PAYMENT half is a sanctioned mock (no gateway is wired, see <SafetyNote>);
// the BOOKING half is real. The API exposes no consultation fee on Doctor or
// AvailabilitySlot, so no amount is invented here — ₹0 is what this demo charges.
//
// Frosted Care: the amount is the screen's one oversized element (a 64px
// <MetricBlock>), Pay Now is an <InkButton> paired with a ghost Cancel, and the
// mock-payment notice lives in a <SafetyNote>.
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import Svg, { Path } from 'react-native-svg';

import { useAppointmentsApi } from '@/api/appointments';
import { useDoctorsApi } from '@/api/doctors';
import { formatLocal, formatLocalTime } from '@/api/time';
import { ApiError, type DoctorDto, type SlotDto } from '@/api/types';
import { DemoBadge } from '@/components/DemoBadge';
import { ScreenHeader } from '@/components/ScreenHeader';
import {
  Avatar,
  ButtonRow,
  CardTitle,
  Facts,
  FrostedCanvas,
  GhostButton,
  Glass,
  Hairline,
  InkButton,
  Meta,
  MetricBlock,
  SafetyNote,
  SectionLabel,
} from '@/components/frosted';
import { ENV } from '@/config/env';
import { colors, font, radius, sizes, space } from '@/theme/tokens';
import { paymentMethods, type PaymentMethodKey } from '@/data/patient-more';

/** UTC `YYYY-MM-DD`, `offsetDays` from today — the slot-window bounds. */
function utcDate(offsetDays = 0): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + offsetDays);
  return d.toISOString().slice(0, 10);
}

/** "Dr. Kevin Lee" → "KL" for the single accent-gradient avatar (§6). */
function initialsOf(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter((p) => p && !/^(dr|prof)\.?$/i.test(p));
  const first = parts[0]?.[0] ?? '';
  const last = parts.length > 1 ? parts[parts.length - 1][0] : '';
  return (first + last).toUpperCase() || 'DR';
}

// Third-party brand marks. These keep their own colours on purpose — they are
// payment-network identifiers, not design-system accents.
function MethodGlyph({ method }: { method: PaymentMethodKey }) {
  switch (method) {
    case 'card':
      return (
        <View style={styles.mcWrap}>
          <View style={[styles.mcDot, { backgroundColor: '#EB001B' }]} />
          <View style={[styles.mcDot, { backgroundColor: '#F79E1B', marginLeft: -9 }]} />
        </View>
      );
    case 'paypal':
      return (
        <Svg width={26} height={26} viewBox="0 0 24 24">
          <Path fill="#003087" d="M7 3h6c3 0 5 2 4.5 5-.5 2.5-2.5 4-5.5 4H9l-1 5H5z" />
          <Path fill="#0070E0" d="M9.5 6h5c2.5 0 4 1.5 3.5 4-.5 2-2.5 3.5-5 3.5h-3l-1 5.5H6.5z" opacity={0.85} />
        </Svg>
      );
    case 'apple':
      return (
        <Svg width={22} height={26} viewBox="0 0 24 28" fill="#000">
          <Path d="M17 14.8c0-2.4 2-3.5 2-3.6-1.1-1.6-2.8-1.8-3.4-1.9-1.5-.1-2.8.9-3.6.9-.7 0-1.9-.8-3.1-.8-1.6 0-3.1.9-3.9 2.4-1.7 2.9-.4 7.2 1.2 9.6.8 1.1 1.7 2.4 3 2.4 1.2 0 1.6-.8 3.1-.8 1.4 0 1.8.8 3.1.7 1.3 0 2.1-1.2 2.9-2.3.9-1.3 1.3-2.6 1.3-2.6s-2.5-1-2.6-3.8zM14.6 7.7c.7-.8 1.1-2 1-3.2-1 0-2.2.7-2.9 1.5-.6.7-1.2 1.9-1 3 1.1.1 2.2-.6 2.9-1.3z" />
        </Svg>
      );
    case 'gpay':
      return (
        <Svg width={24} height={24} viewBox="0 0 48 48">
          <Path fill="#4285F4" d="M45 24c0-1.6-.1-2.8-.4-4H24v7.5h12c-.2 2-1.6 5-4.6 7l7 5.4C42.7 42 45 33.8 45 24z" />
          <Path fill="#34A853" d="M24 46c6 0 11-2 14.7-5.4l-7-5.4c-2 1.3-4.5 2.1-7.7 2.1-6 0-11-4-12.8-9.4l-7.2 5.6C7.7 40.9 15.2 46 24 46z" />
          <Path fill="#FBBC05" d="M11.2 27.9c-.5-1.4-.7-2.9-.7-4.4s.3-3 .7-4.4l-7.2-5.6C2.5 16.5 1.5 20.1 1.5 23.5s1 7 2.5 10l7.2-5.6z" />
          <Path fill="#EA4335" d="M24 9.5c3.4 0 6.4 1.2 8.8 3.4l6.5-6.5C35 2.7 30 .5 24 .5 15.2.5 7.7 5.6 4 13.5l7.2 5.6C13 13.5 18 9.5 24 9.5z" />
        </Svg>
      );
  }
}

export default function PaymentScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { doctorId, slotId, triageSessionUuid } = useLocalSearchParams<{
    doctorId?: string;
    slotId?: string;
    triageSessionUuid?: string;
  }>();

  const docId = doctorId ? String(doctorId) : '';
  const wantedSlotId = Number(slotId);
  const uuid = triageSessionUuid ? String(triageSessionUuid) : undefined;
  const paramsOk = docId !== '' && Number.isFinite(wantedSlotId);

  const { getDoctor, getSlots } = useDoctorsApi();
  const { bookAppointment } = useAppointmentsApi();

  const [method, setMethod] = useState<PaymentMethodKey>('card');
  const [doctor, setDoctor] = useState<DoctorDto | null>(null);
  const [slot, setSlot] = useState<SlotDto | null>(null);
  const [loading, setLoading] = useState(paramsOk);
  const [error, setError] = useState<string | null>(null);
  const [booking, setBooking] = useState(false);

  const load = useCallback(async () => {
    if (!paramsOk) return;
    setLoading(true);
    setError(null);
    try {
      // Same 14-day window doctor/[id].tsx offers, so any slot the user could
      // have picked is in range. `getSlots` returns FREE slots only — a slot
      // that is missing here was taken while the user was on this screen.
      const [doc, slots] = await Promise.all([
        getDoctor(docId),
        getSlots(docId, utcDate(0), utcDate(13)),
      ]);
      setDoctor(doc);
      setSlot(slots.find((s) => s.id === wantedSlotId) ?? null);
    } catch (e) {
      setError(e instanceof ApiError ? e.detail : 'Could not load this booking.');
    } finally {
      setLoading(false);
    }
  }, [paramsOk, getDoctor, getSlots, docId, wantedSlotId]);

  useEffect(() => {
    void load();
  }, [load]);

  const facts = useMemo(
    () =>
      slot
        ? [
            // formatLocal already renders "Wed, 15 Jul, 09:00" in device time —
            // never split its output, the parts are locale-ordered.
            { k: 'When', v: formatLocal(slot.startsAt) },
            { k: 'Ends', v: formatLocalTime(slot.endsAt) },
          ]
        : [],
    [slot],
  );

  // The payment step is mocked; the booking is not. Only a 201 from
  // /api/appointments/ reserves the slot, so nothing navigates before it lands.
  const onPayNow = async () => {
    if (!doctor || !slot || booking) return;
    setBooking(true);
    try {
      await bookAppointment({
        doctorId: doctor.id,
        slotId: slot.id,
        kind: 'scheduled',
        triageSessionUuid: uuid,
      });
      router.replace('/(patient)/appointments');
    } catch (e) {
      const detail = e instanceof ApiError ? e.detail : 'Please try again.';
      // 409 = the slot went while the user was deciding; re-read so the screen
      // stops offering a time that no longer exists.
      if (e instanceof ApiError && e.status === 409) void load();
      Alert.alert('Booking failed', detail);
    } finally {
      setBooking(false);
    }
  };

  const onCancel = () => (router.canGoBack() ? router.back() : router.replace('/'));

  const centered = (note: string, retry: boolean) => (
    <FrostedCanvas style={{ paddingTop: insets.top }}>
      <ScreenHeader title="Payment" />
      <View style={styles.centerScreen}>
        <SafetyNote style={styles.centerNote}>{note}</SafetyNote>
        {retry ? <GhostButton label="Retry" onPress={load} accessibilityLabel="Retry loading this booking" /> : null}
        <GhostButton label="Choose another time" onPress={onCancel} accessibilityLabel="Choose another time" />
      </View>
    </FrostedCanvas>
  );

  if (!paramsOk) {
    return centered('This booking is missing its doctor or time — start again from the doctor’s page.', false);
  }
  if (loading) {
    return (
      <FrostedCanvas style={{ paddingTop: insets.top }}>
        <ScreenHeader title="Payment" />
        <View style={styles.centerScreen}>
          <ActivityIndicator size="large" color={colors.ink} />
        </View>
      </FrostedCanvas>
    );
  }
  if (error) return centered(error, true);
  if (!doctor) return centered('Could not load this doctor.', true);
  if (!slot) return centered('That time has just been taken. Pick another slot to continue.', true);

  return (
    <FrostedCanvas style={{ paddingTop: insets.top }}>
      <ScreenHeader title="Payment" />

      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {/* Doctor + slot summary — the real appointment being confirmed. */}
        <Glass level="heavy" style={styles.summaryGlass}>
          <View style={styles.summaryPad}>
            <View style={styles.summaryTop}>
              <Avatar initials={initialsOf(doctor.name)} size={48} />
              <View style={styles.summaryInfo}>
                <CardTitle small numberOfLines={1}>{doctor.name}</CardTitle>
                <View style={styles.summarySpecRow}>
                  <Meta>{doctor.speciality}</Meta>
                  <Meta>Rated {doctor.rating}</Meta>
                </View>
              </View>
            </View>

            <Hairline soft style={styles.summaryRule} />

            <Facts items={facts} />
            <Meta style={styles.summaryPlace} numberOfLines={1}>
              {doctor.hospitalName} · {doctor.city}
            </Meta>
          </View>
        </Glass>

        {ENV.DEMO_BYPASS ? <View style={styles.demoWrap}><DemoBadge /></View> : null}

        {/* The amount — the screen's one oversized element (§1 rule 2). There is
            no fee field on the API, so this states what is charged: nothing. */}
        <MetricBlock
          label="Amount due"
          value="₹0"
          captionTop="This provider publishes no consultation fee"
          captionBottom="Demo — nothing is charged"
          captionBottomColor={colors.muted}
          style={styles.metric}
        />

        {/* Payment method — selected is an ink fill with white text (§1 rule 3). */}
        <SectionLabel>Payment Method</SectionLabel>
        <View style={styles.methodRow}>
          {paymentMethods.map((m) => {
            const active = m.key === method;
            return (
              <Pressable
                key={m.key}
                onPress={() => setMethod(m.key)}
                accessibilityRole="button"
                accessibilityLabel={m.label}
                accessibilityState={{ selected: active }}
                style={[styles.methodCard, active && styles.methodCardActive]}>
                <MethodGlyph method={m.key} />
                <Text style={[styles.methodLabel, active && styles.methodLabelActive]} numberOfLines={1}>
                  {m.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
        <Meta style={styles.methodNote}>No card or wallet is contacted — the method above is not used.</Meta>
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: Math.max(20, insets.bottom) }]}>
        <SafetyNote style={styles.payNote}>
          Demo only — no real payment is processed and no card is charged. Confirming still books the
          appointment and holds this slot.
        </SafetyNote>
        <ButtonRow>
          <GhostButton label="Cancel" onPress={onCancel} style={styles.rowItem} disabled={booking} />
          <InkButton
            label={booking ? 'Booking…' : 'Confirm booking'}
            onPress={onPayNow}
            disabled={booking}
            style={styles.rowItem}
            accessibilityLabel="Confirm booking"
          />
        </ButtonRow>
      </View>
    </FrostedCanvas>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingHorizontal: sizes.screenHPad, paddingTop: 8, paddingBottom: space.section },

  centerScreen: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.label,
    paddingHorizontal: sizes.screenHPad,
  },
  centerNote: { alignSelf: 'stretch' },

  summaryGlass: { marginBottom: space.major },
  summaryPad: { padding: space.glass },
  summaryTop: { flexDirection: 'row', alignItems: 'center', gap: 13 },
  summaryInfo: { flex: 1, minWidth: 0 },
  summarySpecRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 3 },
  summaryRule: { marginVertical: space.label },
  summaryPlace: { marginTop: space.label },

  demoWrap: { marginBottom: space.major },
  metric: { marginBottom: space.major },

  methodRow: { flexDirection: 'row', gap: 9 },
  methodCard: {
    flex: 1,
    minHeight: 74,
    borderRadius: radius.tile,
    borderWidth: 1,
    borderColor: colors.rim,
    backgroundColor: 'rgba(255,255,255,0.5)',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingHorizontal: 6,
  },
  methodCardActive: { backgroundColor: colors.ink, borderColor: colors.ink },
  methodLabel: { fontFamily: font.bodyMed, fontSize: 11.5, color: colors.muted },
  methodLabelActive: { color: '#fff' },
  methodNote: { marginTop: space.label },
  mcWrap: { flexDirection: 'row', alignItems: 'center' },
  mcDot: { width: 20, height: 20, borderRadius: 10 },

  footer: { paddingHorizontal: sizes.screenHPad, paddingTop: space.label, gap: space.label },
  payNote: { marginBottom: 0 },
  rowItem: { flex: 1 },
});
