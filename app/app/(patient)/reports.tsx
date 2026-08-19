// "Check my Report" — the patient's OWN report documents plus the entry point
// into the demo analysis engine. Frosted Care: the 40px title is the screen's one
// oversized element; the drop zone is the only earned glass in the steady state.
//
// NO BACKEND EXISTS for patient-uploaded documents. `backend/clinical/urls.py`
// exposes health-records / medications / allergies / lab-results / appointments /
// pain-reports (+ triage-sessions, xray-screenings) and nothing else, no model in
// the project declares a FileField, and XrayScreening documents that image bytes
// deliberately never leave the device. So this list is LOCAL-ONLY metadata kept
// through src/lib/persist.ts — localStorage on web, in-memory elsewhere, i.e. on
// device it lives for the session only. The copy on screen must keep saying so:
// nothing here is uploaded, transmitted or encrypted in transit.
//
// Consequently there is nothing to fetch: no loading, stale-cache or offline
// branch belongs on this screen (an earlier version wrapped readWithCache around
// a local constant, which made all three unreachable). The failures that CAN
// happen — a denied/failing picker and an invalid link — surface in a visible
// <SafetyNote>, never silently.
import React, { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import Svg, { Circle, Path } from 'react-native-svg';

import { PortalTabBar } from '@/components/PortalTabBar';
import { patientTabs } from '@/components/patientTabs';
import {
  BodyText,
  CardTitle,
  Field,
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
import { getJson, setJson } from '@/lib/persist';
import { colors, font, radius, sizes, space } from '@/theme/tokens';

/** Local store key for the patient's own report list (device-only, see above). */
const STORE_KEY = 'patient:reports';

/**
 * One document the patient added: either a picked image (`file`, with a local
 * `uri`) or a pasted link (`link`, with a remote URL). `sizeLabel` is null when
 * the platform did not report a byte count — shown as "Size unknown" rather than
 * guessed at.
 */
type StoredReport = {
  id: string;
  name: string;
  uri: string;
  kind: 'file' | 'link';
  sizeLabel: string | null;
  addedAt: string;
};

/** Reject anything that is not a well-formed record (hand-edited web storage). */
function isStoredReport(v: unknown): v is StoredReport {
  if (typeof v !== 'object' || v === null) return false;
  const r = v as Record<string, unknown>;
  return (
    typeof r.id === 'string' &&
    typeof r.name === 'string' &&
    typeof r.uri === 'string' &&
    (r.kind === 'file' || r.kind === 'link') &&
    (r.sizeLabel === null || typeof r.sizeLabel === 'string') &&
    typeof r.addedAt === 'string'
  );
}

function readStore(): StoredReport[] {
  const raw = getJson<unknown>(STORE_KEY, []);
  return Array.isArray(raw) ? raw.filter(isStoredReport) : [];
}

/** Honest size label: real units, no rounding a 200KB file up to "1MB". */
function formatSize(bytes: number | undefined): string | null {
  if (typeof bytes !== 'number' || !Number.isFinite(bytes) || bytes <= 0) return null;
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

/** Last non-empty path segment of a URL, for a human-readable row title. */
function nameFromUrl(url: string): string {
  const path = url.split('#')[0].split('?')[0];
  const last = path.split('/').filter(Boolean).pop();
  if (!last) return url;
  try {
    return decodeURIComponent(last);
  } catch {
    return last;
  }
}

export default function ReportsScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();

  // persist.ts is synchronous, so the first render already has the real list —
  // there is no loading state to show.
  const [reports, setReports] = useState<StoredReport[]>(readStore);
  const [activeTab, setActiveTab] = useState<'analyse' | 'my'>('analyse');
  const [url, setUrl] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);

  const save = useCallback((next: StoredReport[]) => {
    setReports(next);
    setJson(STORE_KEY, next);
  }, []);

  const confirmAdded = (r: StoredReport) =>
    router.push({
      pathname: '/(patient)/reports-uploaded',
      params: { name: r.name, uri: r.uri, kind: r.kind, size: r.sizeLabel ?? '' },
    });

  const pickReport = async () => {
    if (picking) return;
    setPicking(true);
    setError(null);
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        setError('Arogya Sethu needs access to your photos to add a report. Enable it in your device settings, then try again.');
        return;
      }
      const res = await ImagePicker.launchImageLibraryAsync({ quality: 1 });
      if (res.canceled) return;
      const asset = res.assets?.[0];
      if (!asset) {
        setError('That file could not be read. Try picking it again.');
        return;
      }
      const record: StoredReport = {
        id: `${Date.now()}-${reports.length}`,
        name: asset.fileName ?? asset.uri.split('/').pop() ?? 'report',
        uri: asset.uri,
        kind: 'file',
        sizeLabel: formatSize(asset.fileSize),
        addedAt: new Date().toISOString(),
      };
      save([record, ...reports]);
      confirmAdded(record);
    } catch {
      setError('Could not open your photo library. Try again.');
    } finally {
      setPicking(false);
    }
  };

  const addLink = () => {
    const raw = url.trim();
    setError(null);
    if (!raw) {
      setError('Paste a link to your report first.');
      return;
    }
    if (!/^https?:\/\/\S+$/i.test(raw)) {
      setError('That is not a valid link — it has to start with http:// or https://');
      return;
    }
    const record: StoredReport = {
      id: `${Date.now()}-${reports.length}`,
      name: nameFromUrl(raw),
      uri: raw,
      kind: 'link',
      sizeLabel: null,
      addedAt: new Date().toISOString(),
    };
    save([record, ...reports]);
    setUrl('');
    confirmAdded(record);
  };

  const removeReport = (id: string) => save(reports.filter((r) => r.id !== id));

  // The analysis engine (src/data/report-analysis.ts) runs on-device off the file
  // name, so it needs no connection — only a report to name.
  const analyseReport = (r: StoredReport) =>
    router.push({ pathname: '/(patient)/reports-analysis', params: { name: r.name } });

  const renderReport = (r: StoredReport, i: number) => (
    <View key={r.id}>
      {i > 0 ? <Hairline soft /> : null}
      <View style={styles.fileRow}>
        <View style={styles.fileIconBadge}>
          {r.kind === 'file' ? (
            // The picked image is its own thumbnail — no invented document glyph.
            <Image source={{ uri: r.uri }} style={styles.thumb} contentFit="cover" transition={0} />
          ) : (
            <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={colors.ink} strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round">
              <Path d="M10 13a5 5 0 0 0 7 0l2-2a5 5 0 0 0-7-7l-1 1" />
              <Path d="M14 11a5 5 0 0 0-7 0l-2 2a5 5 0 0 0 7 7l1-1" />
            </Svg>
          )}
        </View>
        <View style={styles.fileInfo}>
          <BodyText medium numberOfLines={1}>{r.name}</BodyText>
          <Meta numberOfLines={1}>
            {r.kind === 'link' ? 'Link' : (r.sizeLabel ?? 'Size unknown')}
          </Meta>
        </View>
        <View style={styles.fileActions}>
          <Pressable style={styles.fileActionButton} onPress={() => analyseReport(r)} accessibilityRole="button" accessibilityLabel={`Analyse ${r.name}`}>
            <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke={colors.ink} strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round">
              <Circle cx={11} cy={11} r={7}/>
              <Path d="m20 20-3-3M9 11h4M11 9v4"/>
            </Svg>
          </Pressable>
          <Pressable style={styles.fileActionButton} onPress={() => removeReport(r.id)} accessibilityRole="button" accessibilityLabel={`Remove ${r.name}`}>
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

        {error ? <SafetyNote style={styles.block}>{error}</SafetyNote> : null}

        {activeTab === 'analyse' ? (
          <>
            <Pressable
              onPress={pickReport}
              disabled={picking}
              accessibilityRole="button"
              accessibilityLabel="Add a report from your photos"
              accessibilityState={{ disabled: picking }}
              style={styles.dropzoneWrap}>
              <Glass level="soft">
                <View style={styles.dropzone}>
                  <View style={styles.uploadIconBadge}>
                    <Svg width={24} height={24} viewBox="0 0 24 24" fill="none" stroke={colors.ink} strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round">
                      <Path d="M12 16V4M7 9l5-5 5 5M5 20h14"/>
                    </Svg>
                  </View>
                  <CardTitle small>{picking ? 'Opening your photos…' : 'Add a report'}</CardTitle>
                  {/* Only expo-image-picker is wired, so only images can be
                      chosen — never advertise PDF picking or a size limit that
                      nothing enforces. */}
                  <Meta style={styles.dropzoneCaption}>Pick a photo or scan of your report (jpg, png, heic)</Meta>
                </View>
              </Glass>
            </Pressable>

            <View style={styles.orRow}>
              <Hairline style={styles.orLine} />
              <Meta>(or)</Meta>
              <Hairline style={styles.orLine} />
            </View>

            <View style={styles.pasteUrlRow}>
              <Field
                value={url}
                onChangeText={setUrl}
                placeholder="Paste a link to your report"
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="url"
                returnKeyType="done"
                onSubmitEditing={addLink}
                accessibilityLabel="Report link"
                style={styles.pasteUrlField}
              />
              <GhostButton
                label="Add"
                onPress={addLink}
                accessibilityLabel="Add report link"
                style={styles.pasteUrlButton}
              />
            </View>

            <View style={styles.uploadedSectionHeader}>
              <SectionLabel style={styles.uploadedSectionTitle}>Added reports</SectionLabel>
              <Meta>{reports.length === 1 ? '1 item' : `${reports.length} items`}</Meta>
            </View>

            <View style={styles.fileList}>
              {reports.length === 0 ? (
                <Meta>No reports yet.</Meta>
              ) : (
                reports.map(renderReport)
              )}
            </View>
          </>
        ) : (
          <View style={styles.fileList}>
            {reports.length === 0 ? (
              <Meta>No reports yet. Add one from the Analyse Reports tab.</Meta>
            ) : (
              reports.map(renderReport)
            )}
          </View>
        )}

        {/* Both tabs list the same device-only records, so the disclosure belongs
            to the screen, not to one tab. */}
        <SafetyNote>
          Reports you add stay on this device. Arogya Sethu has no report upload service yet, so nothing is sent to a server or shared with anyone.
        </SafetyNote>
      </ScrollView>

      {/* Bottom Button — lifted above the floating tab bar. On-device analysis,
          so the only precondition is having a report to analyse. */}
      <View style={styles.bottomSection}>
        <InkButton
          label="Analyse Report"
          onPress={() => reports.length > 0 && analyseReport(reports[0])}
          disabled={reports.length === 0}
          accessibilityLabel="Analyse Report"
        />
        <Meta style={styles.analyseHint}>
          {reports.length === 0
            ? 'Add a report above to analyse it.'
            : 'Analyses your most recent report with a demo engine.'}
        </Meta>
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

  pasteUrlRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: space.major },
  pasteUrlField: { flex: 1 },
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
    overflow: 'hidden',
  },
  thumb: { width: '100%', height: '100%' },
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
