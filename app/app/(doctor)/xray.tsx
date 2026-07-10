import React from 'react';
import { View, Text, Pressable, ScrollView, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import Svg, { Path, Rect, Circle } from 'react-native-svg';
import { xrayBars } from '../../src/data/provider-mock-screens';

export default function DoctorXrayScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>

      {/* Header */}
      <View style={styles.header}>
        <Pressable style={styles.backButton} onPress={() => router.back()}>
          <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="#051B54" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
            <Path d="m15 18-6-6 6-6"/>
          </Svg>
        </Pressable>
        <Text style={styles.headerTitle}>X-ray Screening</Text>
      </View>

      <ScrollView style={styles.content} contentContainerStyle={styles.scrollInner}>

        {/* Placeholder */}
        <View style={styles.imagePlaceholder}>
          <Svg width={150} height={180} viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,.28)" strokeWidth={1} strokeLinecap="round">
            <Path d="M8 3v4M16 3v4M6 7h12l-1 4H7zM7 11c-1 3-1 7 0 10M17 11c1 3 1 7 0 10M9 12v9M15 12v9M9 14h6M9 17h6"/>
          </Svg>
          <View style={styles.filenameChip}>
            <Text style={styles.filenameText}>chest_ap_menon.dcm</Text>
          </View>
        </View>

        {/* Action Buttons */}
        <View style={styles.actionButtonsRow}>
          <Pressable style={styles.actionBtn} onPress={() => {}}>
             <Svg width={17} height={17} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round">
               <Rect x={3} y={3} width={18} height={18} rx={3}/>
               <Circle cx={9} cy={9} r={2}/>
               <Path d="m21 15-5-5L5 21"/>
             </Svg>
             <Text style={styles.actionBtnText}>Choose image</Text>
          </Pressable>
          <Pressable style={styles.actionBtn} onPress={() => {}}>
             <Svg width={17} height={17} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round">
               <Path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/>
               <Circle cx={12} cy={13} r={4}/>
             </Svg>
             <Text style={styles.actionBtnText}>Take photo</Text>
          </Pressable>
        </View>

        {/* Result Card */}
        <View style={styles.resultCard}>
          <View style={styles.resultHeaderRow}>
            <Text style={styles.resultTitle}>Screening Result</Text>
            <View style={styles.demoChip}>
              <Text style={styles.demoText}>DEMO</Text>
            </View>
          </View>

          <View style={styles.resultMainRow}>
            <View style={styles.amberDot} />
            <View>
              <Text style={styles.likelyText}>Likely: Pneumonia</Text>
              <Text style={styles.confidenceText}>68% confidence · review advised</Text>
            </View>
          </View>

          {xrayBars.map((b, i) => (
            <View key={i} style={styles.barRow}>
              <View style={styles.barLabels}>
                <Text style={styles.barName}>{b.label}</Text>
                <Text style={[styles.barValText, { color: b.valfg }]}>{b.val}</Text>
              </View>
              <View style={styles.barTrack}>
                <View style={[styles.barFill, { width: b.w as any, backgroundColor: b.bar }]} />
              </View>
            </View>
          ))}

          <Text style={styles.disclaimerText}>Screening only, not a diagnosis. Image processed on-device; only metadata is saved.</Text>
        </View>

        <Pressable style={styles.saveBtn} onPress={() => router.push('/(doctor)')}>
           <Text style={styles.saveBtnText}>Save result to record</Text>
        </Pressable>

      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FFFFFF' },
  header: { height: 54, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24, marginBottom: 4 },
  backButton: { position: 'absolute', left: 24, width: 44, height: 44, borderRadius: 14, backgroundColor: '#F1F3FC', alignItems: 'center', justifyContent: 'center' },
  headerTitle: { fontFamily: 'LeagueSpartan_700Bold', fontSize: 18, color: '#051B54' },
  content: { flex: 1 },
  scrollInner: { padding: 24, paddingBottom: 30 },
  imagePlaceholder: { height: 230, borderRadius: 22, backgroundColor: '#151a28', alignItems: 'center', justifyContent: 'center', marginBottom: 16, overflow: 'hidden' },
  filenameChip: { position: 'absolute', bottom: 12, left: 14, backgroundColor: 'rgba(255,255,255,.14)', paddingVertical: 4, paddingHorizontal: 10, borderRadius: 8 },
  filenameText: { color: '#fff', fontSize: 11, fontWeight: '600' },
  actionButtonsRow: { flexDirection: 'row', gap: 12, marginBottom: 20 },
  actionBtn: { flex: 1, height: 48, borderWidth: 1.5, borderColor: '#E1E6F2', borderRadius: 14, backgroundColor: '#fff', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7 },
  actionBtnText: { color: '#093095', fontSize: 13, fontWeight: '600' },
  resultCard: { backgroundColor: '#F1F3FC', borderRadius: 20, padding: 18, marginBottom: 16 },
  resultHeaderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 },
  resultTitle: { fontFamily: 'LeagueSpartan_700Bold', fontSize: 16, color: '#051B54' },
  demoChip: { backgroundColor: '#FFF3E0', paddingVertical: 3, paddingHorizontal: 9, borderRadius: 7 },
  demoText: { color: '#C77700', fontSize: 10, fontWeight: '700' },
  resultMainRow: { backgroundColor: '#fff', borderRadius: 14, paddingVertical: 13, paddingHorizontal: 15, marginBottom: 16, flexDirection: 'row', alignItems: 'center', gap: 10 },
  amberDot: { width: 11, height: 11, borderRadius: 5.5, backgroundColor: '#E8A81E' },
  likelyText: { fontFamily: 'LeagueSpartan_700Bold', fontSize: 16, color: '#051B54' },
  confidenceText: { fontSize: 11.5, color: '#8A8FA3' },
  barRow: { marginBottom: 11 },
  barLabels: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 5 },
  barName: { fontSize: 12, color: '#5B6070' },
  barValText: { fontSize: 12, fontWeight: '700' },
  barTrack: { height: 8, borderRadius: 4, backgroundColor: '#E3E8F5', overflow: 'hidden' },
  barFill: { height: '100%', borderRadius: 4 },
  disclaimerText: { fontSize: 10.5, color: '#9AA0B4', lineHeight: 14.7, marginTop: 8 },
  saveBtn: { width: '100%', height: 52, borderRadius: 15, backgroundColor: '#093095', alignItems: 'center', justifyContent: 'center' },
  saveBtnText: { color: '#fff', fontSize: 14.5, fontWeight: '600' },
});
