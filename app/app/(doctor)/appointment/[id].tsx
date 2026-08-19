// Doctor Appointment detail — Frosted Care (design.md).
//
// The ONE oversized element is the 40px <Greeting> carrying the patient's name.
// The old full-bleed solid-colour triage hero is gone (§8 forbids it): urgency is
// now a <Chip> on a heavy-glass panel, and the "guidance, not diagnosis" line is a
// <SafetyNote> with its 4px alert bar. The transcript lives in ONE soft-glass
// panel rather than a bubble-shaped card per message, so glass stays earned (§1).
//
// The loading and "could not load" states keep the same <ScreenHeader>, so the
// screen never changes shape and a slow load is never a dead end; the failure
// itself is a <SafetyNote>, matching every other failure surface in the app.
import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';

import { useAppointmentsApi } from '@/api/appointments';
import { formatLocal, isWithinJoinWindow } from '@/api/time';
import type { AppointmentDto } from '@/api/types';
import { ScreenHeader } from '@/components/ScreenHeader';
import {
  BodyText,
  ButtonRow,
  Chip,
  FrostedCanvas,
  GhostButton,
  Glass,
  Greeting,
  Hairline,
  InkButton,
  Meta,
  SafetyNote,
  SectionLabel,
  UserBubble,
  type ChipTone,
} from '@/components/frosted';
import { colors, sizes, space } from '@/theme/tokens';

// Urgency never becomes a coloured panel (§8). RED and YELLOW both read `warn`;
// the level text keeps the clinical distinction.
function toneFor(level: string): ChipTone {
  if (level === 'GREEN') return 'ok';
  if (level === 'RED' || level === 'YELLOW') return 'warn';
  return 'mute';
}

export default function DoctorAppointmentDetailScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const apptId = String(id);
  const { getAppointment, cancelAppointment } = useAppointmentsApi();

  const [appt, setAppt] = useState<AppointmentDto | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      setAppt(await getAppointment(apptId));
    } catch {
      setAppt(null);
    } finally {
      setLoading(false);
    }
  }, [getAppointment, apptId]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const onCancel = () => {
    Alert.alert('Cancel appointment?', 'The slot will be released for other patients.', [
      { text: 'Keep', style: 'cancel' },
      {
        text: 'Cancel',
        style: 'destructive',
        onPress: async () => {
          try {
            await cancelAppointment(apptId);
            await load();
          } catch {
            Alert.alert('Could not cancel', 'Please try again.');
          }
        },
      },
    ]);
  };

  // Loading and failure keep the same header as the loaded screen, so the screen
  // never changes shape under you — and is never a dead end.
  if (loading) {
    return (
      <FrostedCanvas style={{ paddingTop: insets.top }}>
        <ScreenHeader title="Appointment" />
        <View style={styles.centerFill}>
          <ActivityIndicator size="large" color={colors.ink} />
        </View>
      </FrostedCanvas>
    );
  }
  if (!appt) {
    return (
      <FrostedCanvas style={{ paddingTop: insets.top }}>
        <ScreenHeader title="Appointment" />
        {/* The app's one failure surface — a <SafetyNote>, as on every other
            screen; never a red card, and never a blank screen. */}
        <View style={styles.errorFill}>
          <SafetyNote>
            This appointment could not be loaded. It may have been cancelled or removed.
          </SafetyNote>
          <GhostButton label="Back" onPress={() => router.back()} style={styles.backBtn} />
        </View>
      </FrostedCanvas>
    );
  }

  const summary = appt.triageSummary;
  const transcript = appt.triageTranscript ?? [];
  const cancelled = appt.status === 'cancelled';
  const joinable = isWithinJoinWindow(appt);

  const whenLabel =
    appt.kind === 'instant_video'
      ? 'Instant video'
      : appt.slot
        ? formatLocal(appt.slot.startsAt)
        : 'Instant video';

  return (
    <FrostedCanvas style={{ paddingTop: insets.top }}>
      <ScreenHeader title="Appointment" />

      <ScrollView
        contentContainerStyle={styles.scrollInner}
        showsVerticalScrollIndicator={false}>
        {/* ── the ONE oversized element ────────────────────────────── */}
        <SectionLabel>Patient</SectionLabel>
        <Greeting>{appt.patientName}</Greeting>
        <Meta style={styles.patientSub}>
          {whenLabel} · {appt.status}
        </Meta>

        {/* ── triage summary, on glass ────────────────────────────── */}
        {summary ? (
          <Glass level="heavy" padding={space.glass} style={styles.summaryCard}>
            <View style={styles.summaryHead}>
              <SectionLabel style={styles.tightLabel}>Triage</SectionLabel>
              <Chip tone={toneFor(summary.level)}>{summary.level}</Chip>
            </View>
            <BodyText style={styles.summaryRationale}>{summary.rationale}</BodyText>
            {summary.specialtyHint ? (
              <>
                <Hairline style={styles.summaryRule} />
                <Meta>Suggested: {summary.specialtyHint}</Meta>
              </>
            ) : null}
          </Glass>
        ) : (
          <View style={styles.noTriage}>
            <Hairline />
            <Meta style={styles.noTriageText}>No triage attached</Meta>
            <Hairline />
          </View>
        )}

        {/* ── transcript: one panel, not a card per message ───────── */}
        <SectionLabel>Triage conversation</SectionLabel>
        {transcript.length === 0 ? (
          <Meta>No triage conversation attached.</Meta>
        ) : (
          <Glass level="soft" padding={space.glass}>
            {transcript.map((m, i) =>
              m.role === 'patient' ? (
                <View key={i} style={styles.bubbleWrap}>
                  <UserBubble>{m.text}</UserBubble>
                </View>
              ) : (
                <View key={i} style={styles.assistantWrap}>
                  <BodyText style={styles.assistantText}>{m.text}</BodyText>
                </View>
              ),
            )}
          </Glass>
        )}

        <SafetyNote style={styles.disclaimer}>
          AI guidance, not diagnosis — consult clinical judgment.
        </SafetyNote>

        {/* ── actions ─────────────────────────────────────────────── */}
        {!cancelled ? (
          <View style={styles.actions}>
            <ButtonRow>
              <InkButton
                label="Video call"
                disabled={!joinable}
                onPress={() =>
                  router.push({
                    pathname: '/call/[channel]',
                    params: {
                      channel: appt.channelName,
                      peerName: appt.patientName,
                      peerSubtitle: 'Patient · Video consult',
                    },
                  })
                }
                style={styles.flex1}
              />
              <GhostButton
                label="Prescribe"
                onPress={() => router.push('/(doctor)/prescribe')}
                style={styles.flex1}
              />
            </ButtonRow>
            <GhostButton label="Cancel appointment" onPress={onCancel} />
          </View>
        ) : (
          <Meta style={styles.cancelledBanner}>This appointment was cancelled.</Meta>
        )}
      </ScrollView>
    </FrostedCanvas>
  );
}

const styles = StyleSheet.create({
  centerFill: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  // Same shape as the admin screens' failure state: note full-width, action
  // left-aligned beneath it.
  errorFill: {
    flex: 1,
    alignItems: 'stretch',
    justifyContent: 'center',
    paddingHorizontal: sizes.screenHPad,
  },
  backBtn: { alignSelf: 'flex-start', minWidth: 140, marginTop: space.label },
  scrollInner: { paddingHorizontal: sizes.screenHPad, paddingTop: 20, paddingBottom: 60 },
  flex1: { flex: 1 },

  patientSub: { marginTop: 10, textTransform: 'capitalize' },

  summaryCard: { marginTop: space.section, marginBottom: space.section },
  summaryHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 14,
  },
  tightLabel: { marginBottom: 0 },
  summaryRationale: { lineHeight: 22 },
  summaryRule: { marginVertical: 16 },

  noTriage: { marginTop: space.section, marginBottom: space.section },
  noTriageText: { paddingVertical: 16 },

  bubbleWrap: { marginBottom: 11 },
  assistantWrap: { marginBottom: 11, paddingRight: 24 },
  assistantText: { lineHeight: 22 },

  disclaimer: { marginTop: space.section },

  actions: { marginTop: space.major, gap: 9 },
  cancelledBanner: { textAlign: 'center', marginTop: space.major, paddingVertical: 16 },
});
