// "Added" confirmation for the Check-my-Report flow. Frosted Care: the pearl
// canvas replaces the old full-bleed blue + white sheet, and the headline is the
// screen's one oversized element (§1 rule 2).
//
// Renders the ONE document the patient just added, from the route params that
// reports.tsx passes (name / uri / kind / size). It deliberately does not say
// "uploaded": there is no document endpoint on the Django API, so the file was
// only recorded on this device (see the header of reports.tsx). A picked image is
// previewed from its own uri; a pasted link cannot be previewed, so it gets a real
// "Open link" action instead of a decorative arrow.
import React, { useState } from 'react';
import { View, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Image } from 'expo-image';
import * as WebBrowser from 'expo-web-browser';
import Svg, { Path } from 'react-native-svg';

import { ScreenHeader } from '@/components/ScreenHeader';
import {
  BodyText,
  CardTitle,
  FrostedCanvas,
  GhostButton,
  Glass,
  Greeting,
  InkButton,
  Meta,
  SafetyNote,
} from '@/components/frosted';
import { colors, radius, sizes, space } from '@/theme/tokens';

/** Route params arrive as `string | string[]`; take the first value. */
const one = (v: string | string[] | undefined): string | undefined =>
  Array.isArray(v) ? v[0] : v;

export default function ReportsUploadedScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const params = useLocalSearchParams<{
    name?: string;
    uri?: string;
    kind?: string;
    size?: string;
  }>();

  const name = one(params.name)?.trim();
  const uri = one(params.uri)?.trim();
  const size = one(params.size)?.trim();
  const isLink = one(params.kind) === 'link';
  const [error, setError] = useState<string | null>(null);

  const openLink = async () => {
    if (!uri) return;
    setError(null);
    try {
      await WebBrowser.openBrowserAsync(uri);
    } catch {
      setError('Could not open that link. Check it and try again.');
    }
  };

  // Reached directly (deep link / back-stack restore) with nothing to show.
  if (!name || !uri) {
    return (
      <FrostedCanvas style={{ paddingTop: insets.top, paddingBottom: insets.bottom }}>
        <ScreenHeader title="" />
        <View style={styles.content}>
          <Greeting style={styles.title}>Nothing to show</Greeting>
          <BodyText style={styles.caption}>No document was passed to this screen.</BodyText>
          <InkButton
            label="Back to reports"
            onPress={() => router.replace('/(patient)/reports')}
            accessibilityLabel="Back to reports"
            style={styles.confirmButton}
          />
        </View>
      </FrostedCanvas>
    );
  }

  return (
    <FrostedCanvas style={{ paddingTop: insets.top, paddingBottom: insets.bottom }}>
      <ScreenHeader title="" />

      <View style={styles.content}>
        <View style={styles.successBadge}>
          <Svg width={30} height={30} viewBox="0 0 24 24" fill="none" stroke={colors.okInk} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round">
            <Path d="m20 6-11 11-5-5"/>
          </Svg>
        </View>

        <Greeting style={styles.title}>Added</Greeting>
        <BodyText style={styles.caption}>Saved on this device — not sent to a server</BodyText>

        {error ? <SafetyNote style={styles.error}>{error}</SafetyNote> : null}

        <Glass level="light" padding={12} style={styles.docCard}>
          {isLink ? (
            <View style={styles.linkBody}>
              <Svg width={24} height={24} viewBox="0 0 24 24" fill="none" stroke={colors.ink} strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round">
                <Path d="M10 13a5 5 0 0 0 7 0l2-2a5 5 0 0 0-7-7l-1 1" />
                <Path d="M14 11a5 5 0 0 0-7 0l-2 2a5 5 0 0 0 7 7l1-1" />
              </Svg>
              <Meta numberOfLines={2} style={styles.linkUrl}>{uri}</Meta>
            </View>
          ) : (
            // The picked image previewed from its own uri — no grey placeholder.
            <Image source={{ uri }} style={styles.docImage} contentFit="cover" transition={0} />
          )}

          <View style={styles.docFooter}>
            <View style={styles.docInfo}>
              <CardTitle small numberOfLines={1}>{name}</CardTitle>
              <Meta>{isLink ? 'Link' : size && size.length > 0 ? size : 'Size unknown'}</Meta>
            </View>
            {isLink ? (
              <GhostButton
                label="Open link"
                onPress={openLink}
                accessibilityLabel={`Open ${name}`}
                style={styles.openButton}
              />
            ) : null}
          </View>
        </Glass>

        <InkButton
          label="Done"
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/(patient)/reports'))}
          accessibilityLabel="Done"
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
  error: { marginTop: space.label },

  docCard: { marginTop: space.major },
  docImage: {
    height: 220,
    borderRadius: radius.button,
    marginBottom: 13,
  },
  linkBody: {
    minHeight: 88,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 4,
    paddingVertical: 14,
    marginBottom: 13,
  },
  linkUrl: { flex: 1, minWidth: 0 },
  docFooter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  docInfo: { flex: 1, minWidth: 0 },
  openButton: { paddingHorizontal: 16 },

  confirmButton: { marginTop: 'auto' },
});
