// Report Analysis result — the real destination of "Check my Report → Analyse".
// Runs the demo analysis engine (src/data/report-analysis.ts) on the selected
// file name and renders an urgency-graded result: the headline is the screen's
// ONE oversized element, followed by per-finding rows, plain-language summary,
// recommendation, AI disclaimer + demo badge, and a "Consult a doctor" CTA that
// carries the specialty hint into the directory.
//
// A RED report is NEVER a red panel (design.md §8): the old solid urgency banner
// is gone. Severity now reads as words plus a <Chip tone="warn"> and small amber
// finding dots — no red fill, numeral or icon anywhere on this screen.
import React, { useMemo } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import Svg, { Path } from 'react-native-svg';

import { ScreenHeader } from '@/components/ScreenHeader';
import { AiDisclaimer } from '@/components/AiDisclaimer';
import { DemoBadge } from '@/components/DemoBadge';
import {
  BodyText,
  CardTitle,
  Chip,
  FrostedCanvas,
  Glass,
  Greeting,
  Hairline,
  InkButton,
  Meta,
  SectionLabel,
} from '@/components/frosted';
import { colors, space, sizes } from '@/theme/tokens';
import { analyzeReport } from '@/data/report-analysis';

export default function ReportAnalysisScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { name } = useLocalSearchParams<{ name?: string }>();
  const reportName = name ?? 'Report';

  const result = useMemo(() => analyzeReport(reportName), [reportName]);

  return (
    <FrostedCanvas style={{ paddingTop: insets.top }}>
      <ScreenHeader title="Report Analysis" />

      <ScrollView
        contentContainerStyle={[styles.scroll, { paddingBottom: insets.bottom + 40 }]}
        showsVerticalScrollIndicator={false}>
        <SectionLabel>{result.kind}</SectionLabel>

        {/* The verdict itself is the one oversized element (§1 rule 2). */}
        <Greeting>{result.headline}</Greeting>

        <Meta style={styles.fileName} numberOfLines={1}>
          {reportName}
        </Meta>

        <View style={styles.chipRow}>
          <Chip tone={result.level === 'GREEN' ? 'ok' : 'warn'}>{result.level}</Chip>
          <DemoBadge lang="en" />
        </View>

        <Hairline style={styles.rule} />

        <SectionLabel>Summary</SectionLabel>
        <BodyText style={styles.paragraph}>{result.summary}</BodyText>

        <SectionLabel style={styles.sectionTop}>Findings</SectionLabel>
        <Glass level="soft">
          <View style={styles.pad}>
            {result.findings.map((f, i) => (
              <View key={i}>
                {i > 0 ? <Hairline soft /> : null}
                <View style={styles.findingRow}>
                  <View
                    style={[
                      styles.findingDot,
                      { backgroundColor: f.flag === 'GREEN' ? colors.ok : colors.warn },
                    ]}
                  />
                  <View style={styles.findingInfo}>
                    <CardTitle small style={styles.findingLabel}>
                      {f.label}
                    </CardTitle>
                    <Meta>{f.value}</Meta>
                  </View>
                </View>
              </View>
            ))}
          </View>
        </Glass>

        <SectionLabel style={styles.sectionTop}>Recommendation</SectionLabel>
        <Glass level="soft">
          <View style={styles.pad}>
            <BodyText>{result.recommendation}</BodyText>
          </View>
        </Glass>

        <AiDisclaimer lang="en" />

        <InkButton
          label={`Consult a ${result.specialtyHint}`}
          onPress={() =>
            router.push({
              pathname: '/(patient)/doctors',
              params: { specialtyHint: result.specialtyHint },
            })
          }
          icon={
            <Svg
              width={18}
              height={18}
              viewBox="0 0 24 24"
              fill="none"
              stroke="#fff"
              strokeWidth={1.9}
              strokeLinecap="round"
              strokeLinejoin="round">
              <Path d="M4 3v7a4 4 0 0 0 8 0" />
              <Path d="M16 10v2a4 4 0 0 1-8 0" />
            </Svg>
          }
          style={styles.cta}
        />
      </ScrollView>
    </FrostedCanvas>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingHorizontal: sizes.screenHPad, paddingTop: 6 },

  fileName: { marginTop: 14 },
  chipRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: space.label },
  rule: { marginVertical: space.section },

  paragraph: { color: colors.body, lineHeight: 22 },
  sectionTop: { marginTop: space.section },

  pad: { paddingHorizontal: space.glass, paddingVertical: 4 },
  findingRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 13 },
  findingDot: { width: 8, height: 8, borderRadius: 4 },
  findingInfo: { flex: 1, minWidth: 0 },
  findingLabel: { marginBottom: 2 },

  cta: { marginTop: space.major },
});
