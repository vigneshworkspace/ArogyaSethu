// Prescriptions — Frosted Care. The patient's own prescribed meds with dosage,
// prescribing doctor, date, a status chip, and a per-item "Request refill"
// action. Demo-only (mock data; a refill request flips the local status).
//
// One big thing (§1 rule 2): the 40px greeting — nothing else exceeds 21px.
// Glass is earned (§1 rule 1): the prescription list is the one primary block;
// the closing note is the only other panel. Rows are separated by hairlines,
// never by a card each.
import React, { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { ScreenHeader } from '@/components/ScreenHeader';
import {
  BodyText,
  CardTitle,
  Chip,
  FrostedCanvas,
  GhostButton,
  Glass,
  Greeting,
  Hairline,
  Meta,
  SectionLabel,
  type ChipTone,
} from '@/components/frosted';
import { colors, sizes, space } from '@/theme/tokens';
import { prescriptions, type Prescription, type PrescriptionStatus } from '@/data/patient-more';

// A pending refill is a `warn` chip, never an amber panel (§8).
const STATUS_TONE: Record<PrescriptionStatus, ChipTone> = { Active: 'ok', Filled: 'mute', Pending: 'warn' };

const RefreshIcon = ({ color }: { color: string }) => (
  <Svg width={15} height={15} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
    <Path d="M21 2v6h-6" />
    <Path d="M3 12a9 9 0 0 1 15-6.7L21 8" />
    <Path d="M3 22v-6h6" />
    <Path d="M21 12a9 9 0 0 1-15 6.7L3 16" />
  </Svg>
);

const CheckIcon = ({ color }: { color: string }) => (
  <Svg width={15} height={15} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
    <Path d="M20 6 9 17l-5-5" />
  </Svg>
);

export default function PrescriptionsScreen() {
  const insets = useSafeAreaInsets();
  // Local, editable copy so a refill request actually flips the rx status.
  const [items, setItems] = useState<Prescription[]>(() => prescriptions.map((p) => ({ ...p })));

  const onRefill = (rx: Prescription) =>
    setItems((prev) => prev.map((p) => (p.id === rx.id ? { ...p, status: 'Pending' } : p)));

  const activeCount = items.filter((p) => p.status === 'Active').length;

  return (
    <FrostedCanvas style={{ paddingTop: insets.top }}>
      <ScreenHeader title="Prescriptions" />

      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <Greeting>Your{'\n'}prescriptions</Greeting>
        <Meta style={styles.lede}>
          {items.length} on record · {activeCount} active
        </Meta>

        <SectionLabel style={styles.sectionLabel}>Prescribed</SectionLabel>
        <Glass level="heavy" padding={space.glass}>
          {items.map((rx, i) => {
            const refillPending = rx.status === 'Pending';
            return (
              <View key={rx.id}>
                {i > 0 ? <Hairline soft style={styles.rowRule} /> : null}
                <View style={styles.row}>
                  <View style={styles.rowHead}>
                    <View style={styles.rowInfo}>
                      <CardTitle small>{rx.med}</CardTitle>
                      <Meta style={styles.rowMeta}>by {rx.doctor}</Meta>
                    </View>
                    <Chip tone={STATUS_TONE[rx.status]}>{rx.status}</Chip>
                  </View>

                  <BodyText style={styles.dosage}>{rx.dosage}</BodyText>

                  <View style={styles.rowFoot}>
                    <Meta>{rx.date}</Meta>
                    <GhostButton
                      label={refillPending ? 'Refill requested' : 'Request refill'}
                      onPress={() => onRefill(rx)}
                      disabled={refillPending}
                      icon={
                        refillPending ? (
                          <CheckIcon color={colors.faint} />
                        ) : (
                          <RefreshIcon color={colors.ink} />
                        )
                      }
                      accessibilityLabel={
                        refillPending ? `Refill requested for ${rx.med}` : `Request refill for ${rx.med}`
                      }
                    />
                  </View>
                </View>
              </View>
            );
          })}
        </Glass>

        <Glass level="soft" padding={space.glass} style={styles.closing}>
          <Meta>Only your care team can change a prescription.</Meta>
        </Glass>
      </ScrollView>
    </FrostedCanvas>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingHorizontal: sizes.screenHPad, paddingTop: 10, paddingBottom: 44 },

  lede: { marginTop: 12 },
  sectionLabel: { marginTop: space.section },

  row: { paddingVertical: 16 },
  rowRule: { marginHorizontal: -space.glass },
  rowHead: { flexDirection: 'row', alignItems: 'flex-start', gap: 14 },
  rowInfo: { flex: 1, minWidth: 0 },
  rowMeta: { marginTop: 4 },
  dosage: { marginTop: 10 },
  rowFoot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginTop: 14 },

  closing: { marginTop: space.section },
});
