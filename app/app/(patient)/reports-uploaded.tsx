// "Uploaded" confirmation for the Check-my-Report flow. Frosted Care: the pearl
// canvas replaces the old full-bleed blue + white sheet, and "Uploaded" is the
// screen's one oversized element (§1 rule 2).
import React from 'react';
import { View, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import Svg, { Path } from 'react-native-svg';
import { uploadedDocs } from '../../src/data/patient-mock-screens';
import { ScreenHeader } from '@/components/ScreenHeader';
import {
  BodyText,
  CardTitle,
  FrostedCanvas,
  Glass,
  Greeting,
  InkButton,
} from '@/components/frosted';
import { colors, radius, sizes, space } from '@/theme/tokens';

export default function ReportsUploadedScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();

  return (
    <FrostedCanvas style={{ paddingTop: insets.top, paddingBottom: insets.bottom }}>
      <ScreenHeader title="" />

      <View style={styles.content}>
        <View style={styles.successBadge}>
          <Svg width={30} height={30} viewBox="0 0 24 24" fill="none" stroke={colors.okInk} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round">
            <Path d="m20 6-11 11-5-5"/>
          </Svg>
        </View>

        <Greeting style={styles.title}>Uploaded</Greeting>
        <BodyText style={styles.caption}>Your documents were successfully uploaded</BodyText>

        <View style={styles.docsRow}>
          {uploadedDocs.map((doc, i) => (
            <Glass key={i} level="light" padding={12} style={styles.docCard}>
              <View style={styles.docImagePlaceholder} />
              <View style={styles.docFooter}>
                <CardTitle small style={styles.docLabel}>{doc.label}</CardTitle>
                <View style={styles.docAction}>
                  <Svg width={13} height={13} viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
                    <Path d="M7 17 17 7M9 7h8v8"/>
                  </Svg>
                </View>
              </View>
            </Glass>
          ))}
        </View>

        <InkButton
          label="Confirm"
          onPress={() => router.back()}
          accessibilityLabel="Confirm"
          style={styles.confirmButton}
        />
      </View>
    </FrostedCanvas>
  );
}

const styles = StyleSheet.create({
  content: {
    flex: 1,
    paddingHorizontal: sizes.screenHPad,
    paddingTop: space.major,
    paddingBottom: space.section,
  },

  successBadge: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.okFill,
    borderWidth: 1,
    borderColor: colors.rim,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    marginBottom: space.section,
  },
  title: { textAlign: 'center' },
  caption: { textAlign: 'center', color: colors.body, marginTop: space.label },

  docsRow: { flexDirection: 'row', gap: 12, marginTop: space.major },
  docCard: { flex: 1 },
  docImagePlaceholder: {
    height: 140,
    backgroundColor: 'rgba(255,255,255,0.5)',
    borderWidth: 1,
    borderColor: colors.rim,
    borderRadius: radius.button,
    marginBottom: 13,
  },
  docFooter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  docLabel: { flex: 1 },
  docAction: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: colors.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },

  confirmButton: { marginTop: 'auto' },
});
