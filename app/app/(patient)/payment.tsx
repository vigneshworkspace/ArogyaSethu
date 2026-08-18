// Confirm Payment — ports design frame "07 · Payment": doctor summary, amount,
// payment-method cards, a saved-card block, and a "Pay Now" button. Demo-only:
// no real gateway — Pay Now shows a success alert and returns to appointments.
//
// Frosted Care: the amount is the screen's one oversized element (a 64px
// <MetricBlock>), Pay Now is an <InkButton> paired with a ghost Cancel, and the
// mock-payment notice lives in a <SafetyNote>. The old full-bleed blue card
// gradient is replaced by glass. No payment logic was touched.
import React, { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import Svg, { Path } from 'react-native-svg';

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
import { colors, font, radius, sizes, space } from '@/theme/tokens';
import {
  paymentMethods,
  paymentSummary,
  savedCard,
  type PaymentMethodKey,
} from '@/data/patient-more';

const Star = ({ size = 11 }: { size?: number }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill={colors.warn}>
    <Path d="M12 2l2.9 6.3 6.9.6-5.2 4.5 1.6 6.7L12 17l-6.2 3.6 1.6-6.7L2.2 8.9l6.9-.6z" />
  </Svg>
);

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
  const [method, setMethod] = useState<PaymentMethodKey>('card');

  const onPayNow = () => {
    Alert.alert('Payment successful', `Your $${paymentSummary.fee} consultation fee has been paid.`, [
      {
        text: 'Done',
        onPress: () => router.replace('/(patient)/appointments'),
      },
    ]);
  };

  const onCancel = () => (router.canGoBack() ? router.back() : router.replace('/'));

  return (
    <FrostedCanvas style={{ paddingTop: insets.top }}>
      <ScreenHeader title="Payment" />

      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {/* Doctor summary */}
        <Glass level="heavy" style={styles.summaryGlass}>
          <View style={styles.summaryPad}>
            <View style={styles.summaryTop}>
              <Avatar initials={paymentSummary.initials} size={48} />
              <View style={styles.summaryInfo}>
                <CardTitle small numberOfLines={1}>{paymentSummary.doctor}</CardTitle>
                <View style={styles.summarySpecRow}>
                  <Meta>{paymentSummary.spec}</Meta>
                  <View style={styles.ratingRow}>
                    <Star />
                    <Text style={styles.ratingText}>{paymentSummary.rating}</Text>
                  </View>
                </View>
              </View>
            </View>

            <Hairline soft style={styles.summaryRule} />

            <Facts
              items={[
                { k: 'Date', v: paymentSummary.date },
                { k: 'Time', v: paymentSummary.time },
              ]}
            />
          </View>
        </Glass>

        {/* The amount — the screen's one oversized element (§1 rule 2). */}
        <MetricBlock
          label="Confirm payment"
          value={`$${paymentSummary.fee}`}
          captionTop="Consultation fee"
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

        {/* Saved card */}
        <Glass level="heavy" style={styles.cardGlass}>
          <View style={styles.cardPad}>
            <View style={styles.cardTopRow}>
              <Meta>{savedCard.kind}</Meta>
              <View style={styles.mcWrap}>
                <View style={[styles.mcDotLg, { backgroundColor: '#EB001B' }]} />
                <View style={[styles.mcDotLg, { backgroundColor: '#F79E1B', marginLeft: -10 }]} />
              </View>
            </View>
            <Text style={styles.cardNumber}>{savedCard.number}</Text>
            <View style={styles.cardMetaRow}>
              <Meta>{savedCard.holder}</Meta>
              <Meta>{savedCard.expiry}</Meta>
            </View>
          </View>
        </Glass>

        <GhostButton
          label="Add Credit Card"
          onPress={() => Alert.alert('Add card', 'Adding a new card is not available in this demo.')}
          accessibilityLabel="Add Credit Card"
          icon={
            <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke={colors.ink} strokeWidth={2.2} strokeLinecap="round">
              <Path d="M12 5v14M5 12h14" />
            </Svg>
          }
        />
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: Math.max(20, insets.bottom) }]}>
        <SafetyNote style={styles.payNote}>
          Demo only — no real payment is processed and no card is charged.
        </SafetyNote>
        <ButtonRow>
          <GhostButton label="Cancel" onPress={onCancel} style={styles.rowItem} />
          <InkButton label="Pay Now" onPress={onPayNow} style={styles.rowItem} />
        </ButtonRow>
      </View>
    </FrostedCanvas>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingHorizontal: sizes.screenHPad, paddingTop: 8, paddingBottom: space.section },

  summaryGlass: { marginBottom: space.major },
  summaryPad: { padding: space.glass },
  summaryTop: { flexDirection: 'row', alignItems: 'center', gap: 13 },
  summaryInfo: { flex: 1, minWidth: 0 },
  summarySpecRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 3 },
  ratingRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  ratingText: { fontFamily: font.bodySemi, fontSize: 11.5, color: colors.warnInk },
  summaryRule: { marginVertical: space.label },

  metric: { marginBottom: space.major },

  methodRow: { flexDirection: 'row', gap: 9, marginBottom: space.major },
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
  mcWrap: { flexDirection: 'row', alignItems: 'center' },
  mcDot: { width: 20, height: 20, borderRadius: 10 },
  mcDotLg: { width: 26, height: 26, borderRadius: 13 },

  cardGlass: { marginBottom: space.section },
  cardPad: { padding: space.glass, gap: space.label },
  cardTopRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' },
  cardNumber: { fontFamily: font.bodySemi, fontSize: 17, letterSpacing: 2, color: colors.ink },
  cardMetaRow: { flexDirection: 'row', justifyContent: 'space-between' },

  footer: { paddingHorizontal: sizes.screenHPad, paddingTop: space.label, gap: space.label },
  payNote: { marginBottom: 0 },
  rowItem: { flex: 1 },
});
