import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, View, Pressable, ScrollView, StyleSheet, Text } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import Svg, { Path, Circle, Text as SvgText } from 'react-native-svg';
import { uploadedFiles, type UploadedFile } from '../../src/data/patient-mock-screens';
import { PortalTabBar } from '@/components/PortalTabBar';
import { patientTabs } from '@/components/patientTabs';
import { StaleBanner } from '@/components/StaleBanner';
import {
  BodyText,
  CardTitle,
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
import { ENV } from '@/config/env';
import { OfflineNoCacheError, readWithCache } from '@/sync/readThrough';
import { useIsOnline } from '@/sync/useConnectivity';
import { colors, font, radius, sizes, space } from '@/theme/tokens';

// Cache key for the patient's uploaded-reports list (Task 1). Kept local since
// this list is not part of the shared cacheKeys scope.
const REPORTS_CACHE_KEY = 'reports:uploaded';

export default function ReportsScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();

  // Demo returns canned data regardless of the device network, so treat it as
  // "online with data" for both the cache read and action-gating.
  const connectivityOnline = useIsOnline();
  const isOnline = ENV.DEMO_BYPASS || connectivityOnline;
  // Analysis needs a connection AND at least one uploaded report.
  // (files declared below; canAnalyse derived after it.)

  const [activeTab, setActiveTab] = useState('analyse');
  const [files, setFiles] = useState<UploadedFile[]>([]);
  const [loading, setLoading] = useState(true);
  const [fetchedAt, setFetchedAt] = useState<string | null>(null);
  const [fromCache, setFromCache] = useState(false);
  const [noCache, setNoCache] = useState(false); // offline + nothing cached yet
  const canAnalyse = isOnline && files.length > 0;

  // Read-through cache: the last successful reports payload is persisted and
  // shown immediately on next load; offline falls back to the cached copy with
  // a stale banner (or a cold-cache notice when nothing is saved).
  const load = useCallback(async () => {
    setLoading(true);
    setNoCache(false);
    try {
      const res = await readWithCache<UploadedFile[]>(REPORTS_CACHE_KEY, async () => uploadedFiles);
      setFiles(res.data);
      setFetchedAt(res.fetchedAt);
      setFromCache(res.fromCache);
    } catch (e) {
      if (e instanceof OfflineNoCacheError) {
        setFiles([]);
        setFromCache(false);
        setNoCache(true);
      }
      // Any other (unexpected) error leaves the current list untouched.
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const pickReport = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({ quality: 1 });
    const asset = res.canceled ? undefined : res.assets?.[0];
    if (!asset) return;
    const name = asset.fileName ?? asset.uri.split('/').pop() ?? 'report';
    const bytes = (asset as { fileSize?: number }).fileSize;
    const size = bytes ? `${Math.max(1, Math.round(bytes / 1024 / 1024))}MB` : 'Uploaded';
    setFiles((prev) => [{ name, size }, ...prev]);
    router.push('/(patient)/reports-uploaded'); // design "Uploaded" confirmation
  };

  const removeFile = (index: number) => setFiles((prev) => prev.filter((_, i) => i !== index));
  const analyseFile = (f: UploadedFile) =>
    router.push({ pathname: '/(patient)/reports-analysis', params: { name: f.name } });

  const renderFile = (f: UploadedFile, i: number) => (
    <View key={i}>
      {i > 0 ? <Hairline soft /> : null}
      <View style={styles.fileRow}>
        <View style={styles.fileIconBadge}>
          <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={colors.ink} strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round">
            <Path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
            <Path d="M14 2v6h6"/>
            <SvgText x="7" y="19" fontSize="6" fill={colors.ink} stroke="none" fontFamily="sans-serif" fontWeight="700">PDF</SvgText>
          </Svg>
        </View>
        <View style={styles.fileInfo}>
          <BodyText medium numberOfLines={1}>{f.name}</BodyText>
          <Meta>{f.size}</Meta>
        </View>
        <View style={styles.fileActions}>
          <Pressable style={styles.fileActionButton} onPress={() => analyseFile(f)} accessibilityRole="button" accessibilityLabel={`Analyse ${f.name}`}>
            <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke={colors.ink} strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round">
              <Circle cx={11} cy={11} r={7}/>
              <Path d="m20 20-3-3M9 11h4M11 9v4"/>
            </Svg>
          </Pressable>
          <Pressable style={styles.fileActionButton} onPress={() => removeFile(i)} accessibilityRole="button" accessibilityLabel={`Remove ${f.name}`}>
            <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke={colors.muted} strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round">
              <Path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14"/>
            </Svg>
          </Pressable>
        </View>
      </View>
    </View>
  );

  return (
    <FrostedCanvas style={{ paddingTop: insets.top }}>
      <ScrollView style={styles.scrollContent} contentContainerStyle={styles.scrollInner}>
        {/* Tab root — no back button, so the title is the one oversized element. */}
        <Greeting style={styles.hero}>Check my Report</Greeting>

        {/* Tabs — 3px ink indicator on a 10%-ink track (§8). */}
        <View style={styles.tabsRow}>
          {(
            [
              { key: 'analyse', label: 'Analyse Reports' },
              { key: 'my', label: 'My Reports' },
            ] as const
          ).map((tab) => {
            const active = activeTab === tab.key;
            return (
              <Pressable
                key={tab.key}
                style={styles.tab}
                onPress={() => setActiveTab(tab.key)}
                accessibilityRole="button"
                accessibilityLabel={tab.label}
                accessibilityState={{ selected: active }}>
                <Text style={[styles.tabText, active && styles.tabTextActive]}>{tab.label}</Text>
                <View style={[styles.tabTrack, active && styles.tabTrackActive]} />
              </Pressable>
            );
          })}
        </View>

        {/* Serving saved reports because the live fetch failed / device offline. */}
        {fromCache && fetchedAt ? <StaleBanner fetchedAt={fetchedAt} /> : null}
        {noCache ? (
          <SafetyNote style={styles.block}>
            You&apos;re offline and no saved reports are available.
          </SafetyNote>
        ) : null}

        {loading ? (
          <ActivityIndicator style={styles.spinner} size="large" color={colors.accent} />
        ) : activeTab === 'analyse' ? (
          <>
            <Pressable
              onPress={pickReport}
              accessibilityRole="button"
              accessibilityLabel="Upload your reports"
              style={styles.dropzoneWrap}>
              <Glass level="soft">
                <View style={styles.dropzone}>
                  <View style={styles.uploadIconBadge}>
                    <Svg width={24} height={24} viewBox="0 0 24 24" fill="none" stroke={colors.ink} strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round">
                      <Path d="M12 16V4M7 9l5-5 5 5M5 20h14"/>
                    </Svg>
                  </View>
                  <CardTitle small>Upload your reports</CardTitle>
                  <Meta style={styles.dropzoneCaption}>Supports jpg, pdf, png (Max. file size - 15MB)</Meta>
                </View>
              </Glass>
            </Pressable>

            <View style={styles.orRow}>
              <Hairline style={styles.orLine} />
              <Meta>(or)</Meta>
              <Hairline style={styles.orLine} />
            </View>

            <View style={styles.pasteUrlRow}>
              <Meta style={styles.pasteUrlPlaceholder}>Paste a URL</Meta>
              <GhostButton label="Upload" disabled style={styles.pasteUrlButton} />
            </View>

            <View style={styles.uploadedSectionHeader}>
              <SectionLabel style={styles.uploadedSectionTitle}>Uploaded Reports</SectionLabel>
              <Meta>{files.length} items</Meta>
            </View>

            <View style={styles.fileList}>{files.map(renderFile)}</View>

            <SafetyNote>
              Reports are encrypted end-to-end and never shared with third parties
            </SafetyNote>
          </>
        ) : (
          <View style={styles.fileList}>
            {files.length === 0 ? (
              <Meta>No reports yet. Upload one from the Analyse Reports tab.</Meta>
            ) : (
              files.map(renderFile)
            )}
          </View>
        )}
      </ScrollView>

      {/* Bottom Button — lifted above the floating tab bar. Analysis needs the
          network (disabled offline) and at least one uploaded report. */}
      <View style={styles.bottomSection}>
        <InkButton
          label="Analyse Report"
          onPress={() => canAnalyse && analyseFile(files[0])}
          disabled={!canAnalyse}
          accessibilityLabel="Analyse Report"
        />
        {!isOnline ? (
          <Meta style={styles.analyseHint}>Analysis needs an internet connection.</Meta>
        ) : files.length === 0 ? (
          <Meta style={styles.analyseHint}>Upload a report above to analyse it.</Meta>
        ) : null}
      </View>

      <PortalTabBar items={patientTabs} />
    </FrostedCanvas>
  );
}

const styles = StyleSheet.create({
  scrollContent: { flex: 1 },
  scrollInner: { paddingHorizontal: sizes.screenHPad, paddingTop: 18, paddingBottom: 8 },

  hero: { marginBottom: space.section },

  tabsRow: { flexDirection: 'row', gap: 8, marginBottom: space.section },
  tab: { flex: 1, minHeight: sizes.hit, justifyContent: 'center', gap: 10 },
  tabText: { fontFamily: font.body, fontSize: 14, color: colors.muted },
  tabTextActive: { fontFamily: font.bodySemi, color: colors.ink },
  tabTrack: { height: 3, borderRadius: 999, backgroundColor: 'rgba(29,26,40,0.1)' },
  tabTrackActive: { backgroundColor: colors.ink },

  block: { marginBottom: space.label },
  spinner: { marginTop: 40 },

  dropzoneWrap: { marginBottom: space.section },
  dropzone: { alignItems: 'center', paddingVertical: 28, paddingHorizontal: space.glass, gap: 8 },
  uploadIconBadge: {
    width: 56,
    height: 56,
    borderRadius: radius.tile,
    backgroundColor: 'rgba(255,255,255,0.5)',
    borderWidth: 1,
    borderColor: colors.rim,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  dropzoneCaption: { textAlign: 'center' },

  orRow: { flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: space.section },
  orLine: { flex: 1 },

  pasteUrlRow: {
    minHeight: 58,
    borderWidth: 1,
    borderColor: colors.rim,
    backgroundColor: 'rgba(255,255,255,0.5)',
    borderRadius: radius.button,
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 16,
    paddingRight: 7,
    gap: 10,
    marginBottom: space.major,
  },
  pasteUrlPlaceholder: { flex: 1, color: colors.muted },
  pasteUrlButton: { paddingHorizontal: 20 },

  uploadedSectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: space.label,
  },
  uploadedSectionTitle: { marginBottom: 0 },

  fileList: { marginBottom: space.section },
  fileRow: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 13 },
  fileIconBadge: {
    width: sizes.hit,
    height: sizes.hit,
    borderRadius: 13,
    backgroundColor: 'rgba(255,255,255,0.5)',
    borderWidth: 1,
    borderColor: colors.rim,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fileInfo: { flex: 1, minWidth: 0 },
  fileActions: { flexDirection: 'row', gap: 8 },
  fileActionButton: {
    width: sizes.hit,
    height: sizes.hit,
    borderRadius: 13,
    backgroundColor: 'rgba(255,255,255,0.5)',
    borderWidth: 1,
    borderColor: colors.rim,
    alignItems: 'center',
    justifyContent: 'center',
  },

  bottomSection: {
    paddingHorizontal: sizes.screenHPad,
    paddingTop: space.label,
    paddingBottom: sizes.tabBarHeight + 30,
    gap: 8,
  },
  analyseHint: { textAlign: 'center', color: colors.muted },
});
