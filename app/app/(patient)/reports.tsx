import React, { useState } from 'react';
import { View, Text, Pressable, ScrollView, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import Svg, { Path, Rect, Circle, Text as SvgText } from 'react-native-svg';
import { uploadedFiles } from '../../src/data/patient-mock-screens';

export default function ReportsScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const [activeTab, setActiveTab] = useState('analyse');

  return (
    <View style={[styles.container, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
      {/* Header */}
      <View style={styles.header}>
        <Pressable style={styles.backButton} onPress={() => router.back()}>
          <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="#051B54" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
            <Path d="m15 18-6-6 6-6"/>
          </Svg>
        </Pressable>
        <Text style={styles.headerTitle}>Check my Report</Text>
      </View>

      {/* Tabs */}
      <View style={styles.tabsRow}>
        <Pressable style={styles.tab} onPress={() => setActiveTab('analyse')}>
          <Text style={[styles.tabText, activeTab === 'analyse' && styles.tabTextActive]}>Analyse Reports</Text>
          {activeTab === 'analyse' && <View style={styles.tabIndicator} />}
        </Pressable>
        <Pressable style={styles.tab} onPress={() => setActiveTab('my')}>
          <Text style={[styles.tabText, activeTab === 'my' && styles.tabTextActive]}>My Reports</Text>
          {activeTab === 'my' && <View style={styles.tabIndicator} />}
        </Pressable>
      </View>

      {/* Content */}
      <ScrollView style={styles.scrollContent} contentContainerStyle={styles.scrollInner}>
        {activeTab === 'analyse' ? (
          <>
            <View style={styles.dropzone}>
              <View style={styles.uploadIconBadge}>
                <Svg width={26} height={26} viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                  <Path d="M12 16V4M7 9l5-5 5 5M5 20h14"/>
                </Svg>
              </View>
              <Text style={styles.dropzoneTitle}>Upload your reports</Text>
              <Text style={styles.dropzoneCaption}>Supports jpg, pdf, png (Max. file size - 15MB)</Text>
            </View>

            <View style={styles.orRow}>
              <View style={styles.orLine} />
              <Text style={styles.orText}>(or)</Text>
              <View style={styles.orLine} />
            </View>

            <View style={styles.pasteUrlRow}>
              <Text style={styles.pasteUrlPlaceholder}>Paste a URL</Text>
              <View style={styles.uploadButtonDisabled}>
                <Text style={styles.uploadButtonDisabledText}>Upload</Text>
              </View>
            </View>

            <View style={styles.uploadedSectionHeader}>
              <Text style={styles.uploadedSectionTitle}>Uploaded Reports</Text>
              <Text style={styles.uploadedSectionCount}>{uploadedFiles.length} items</Text>
            </View>

            <View style={styles.fileList}>
              {uploadedFiles.map((f, i) => (
                <View key={i} style={styles.fileRow}>
                  <View style={styles.fileIconBadge}>
                    <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="#093095" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round">
                      <Path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
                      <Path d="M14 2v6h6"/>
                      <SvgText x="7" y="19" fontSize="6" fill="#093095" stroke="none" fontFamily="sans-serif" fontWeight="700">PDF</SvgText>
                    </Svg>
                  </View>
                  <View style={styles.fileInfo}>
                    <Text style={styles.fileName}>{f.name}</Text>
                    <Text style={styles.fileSize}>{f.size}</Text>
                  </View>
                  <View style={styles.fileActions}>
                    <Pressable style={styles.fileActionButton}>
                      <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="#5B6070" strokeWidth={1.7}>
                        <Path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7-11-7-11-7z"/>
                        <Circle cx={12} cy={12} r={3}/>
                      </Svg>
                    </Pressable>
                    <Pressable style={styles.fileActionButton}>
                      <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="#5B6070" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round">
                        <Path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14"/>
                      </Svg>
                    </Pressable>
                  </View>
                </View>
              ))}
            </View>

            <View style={styles.encryptionNotice}>
              <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="#8A8FA3" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round">
                <Rect x={4} y={10} width={16} height={11} rx={2}/>
                <Path d="M8 10V7a4 4 0 0 1 8 0v3"/>
              </Svg>
              <Text style={styles.encryptionNoticeText}>Reports are encrypted end-to-end and never shared with third parties</Text>
            </View>
          </>
        ) : null}
      </ScrollView>

      {/* Bottom Button */}
      <View style={styles.bottomSection}>
        <Pressable style={styles.analyseButton} onPress={() => router.push('/(patient)/reports-uploaded')}>
          <Text style={styles.analyseButtonText}>Analyse Report</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FFFFFF' },
  header: { height: 54, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24, borderBottomWidth: 1, borderBottomColor: '#EEF1F6' },
  backButton: { position: 'absolute', left: 24, width: 44, height: 44, borderRadius: 14, borderWidth: 1.5, borderColor: '#EEF1F6', backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  headerTitle: { fontFamily: 'LeagueSpartan_700Bold', fontSize: 19, color: '#051B54' },
  tabsRow: { flexDirection: 'row', paddingHorizontal: 24, borderBottomWidth: 1, borderBottomColor: '#EEF1F6' },
  tab: { flex: 1, alignItems: 'center', paddingVertical: 16, position: 'relative' },
  tabText: { fontSize: 14, fontWeight: '500', color: '#9AA0B4' },
  tabTextActive: { fontWeight: '600', color: '#093095' },
  tabIndicator: { position: 'absolute', bottom: -1, width: 64, height: 3, borderRadius: 3, backgroundColor: '#093095' },
  scrollContent: { flex: 1 },
  scrollInner: { padding: 24 },
  dropzone: { borderWidth: 1.6, borderStyle: 'dashed', borderColor: '#B9C6EC', borderRadius: 18, paddingVertical: 30, paddingHorizontal: 20, alignItems: 'center', marginBottom: 22 },
  uploadIconBadge: { width: 60, height: 60, borderRadius: 16, backgroundColor: '#093095', alignItems: 'center', justifyContent: 'center', marginBottom: 16 },
  dropzoneTitle: { fontFamily: 'LeagueSpartan_700Bold', fontSize: 17, color: '#051B54', marginBottom: 6 },
  dropzoneCaption: { fontSize: 12, color: '#9AA0B4' },
  orRow: { flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 20 },
  orLine: { flex: 1, height: 1, backgroundColor: '#EEF1F6' },
  orText: { color: '#C0C6D4', fontSize: 12 },
  pasteUrlRow: { height: 54, borderWidth: 1.5, borderColor: '#EEF1F6', borderRadius: 14, flexDirection: 'row', alignItems: 'center', paddingLeft: 18, paddingRight: 6, marginBottom: 26 },
  pasteUrlPlaceholder: { flex: 1, color: '#A8AEC1', fontSize: 14 },
  uploadButtonDisabled: { paddingVertical: 11, paddingHorizontal: 22, borderRadius: 11, backgroundColor: '#DDE1EA' },
  uploadButtonDisabledText: { color: '#fff', fontWeight: '600', fontSize: 13 },
  uploadedSectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 },
  uploadedSectionTitle: { fontFamily: 'LeagueSpartan_700Bold', fontSize: 16, color: '#051B54' },
  uploadedSectionCount: { fontSize: 12, color: '#9AA0B4' },
  fileList: { gap: 12, marginBottom: 20 },
  fileRow: { backgroundColor: '#F7F9FC', borderRadius: 14, padding: 12, flexDirection: 'row', alignItems: 'center', gap: 12 },
  fileIconBadge: { width: 40, height: 40, borderRadius: 11, backgroundColor: '#E7ECFB', alignItems: 'center', justifyContent: 'center' },
  fileInfo: { flex: 1 },
  fileName: { fontSize: 13.5, fontWeight: '600', color: '#051B54' },
  fileSize: { fontSize: 11.5, color: '#9AA0B4' },
  fileActions: { flexDirection: 'row', gap: 8 },
  fileActionButton: { width: 38, height: 38, borderRadius: 11, backgroundColor: '#EEF1F6', alignItems: 'center', justifyContent: 'center' },
  encryptionNotice: { backgroundColor: '#F1F3F7', borderRadius: 12, paddingVertical: 12, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 11 },
  encryptionNoticeText: { fontSize: 11.5, color: '#8A8FA3', flex: 1, lineHeight: 16 },
  bottomSection: { padding: 24, paddingTop: 14 },
  analyseButton: { height: 56, borderRadius: 16, backgroundColor: '#093095', alignItems: 'center', justifyContent: 'center' },
  analyseButtonText: { color: '#fff', fontSize: 16, fontWeight: '600' },
});
