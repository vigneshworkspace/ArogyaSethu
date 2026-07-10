import React from 'react';
import { View, Text, Pressable, ScrollView, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import Svg, { Path } from 'react-native-svg';
import { LinearGradient } from 'expo-linear-gradient';
import { pharmacyOptions, pharmacyStatusPalette } from '../../src/data/provider-mock-screens';

export default function DoctorPrescribeScreen() {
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
        <Text style={styles.headerTitle}>Prescribe</Text>
      </View>

      <ScrollView style={styles.content} contentContainerStyle={styles.scrollInner}>

        <Text style={styles.captionRow}>For Ravi Menon · Cardiac follow-up</Text>

        {/* Medicine Selector */}
        <Text style={styles.label}>Medicine</Text>
        <View style={styles.medicineSelector}>
          <View style={styles.medIconBadge}>
             <Svg width={19} height={19} viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round">
               <Path d="M10.5 20.5a5 5 0 0 1-7-7l7-7a5 5 0 0 1 7 7z"/>
               <Path d="m8.5 8.5 7 7"/>
             </Svg>
          </View>
          <View style={styles.medInfo}>
            <Text style={styles.medTitle}>Amoxicillin 500mg</Text>
            <Text style={styles.medSubtitle}>Capsule · Antibiotic</Text>
          </View>
          <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth={2} strokeLinecap="round">
            <Path d="M6 9l6 6 6-6"/>
          </Svg>
        </View>

        {/* Info Cards */}
        <View style={styles.infoCardsRow}>
          <View style={styles.infoCard}>
            <Text style={styles.infoLabel}>Dosage</Text>
            <Text style={styles.infoValue}>1 × 3/day</Text>
          </View>
          <View style={styles.infoCard}>
            <Text style={styles.infoLabel}>Duration</Text>
            <Text style={styles.infoValue}>7 days</Text>
          </View>
        </View>

        {/* Pharmacy Options */}
        <Text style={styles.label}>Pharmacy stock nearby</Text>
        <View style={styles.pharmacyList}>
          {pharmacyOptions.map((p, i) => {
            const colors = pharmacyStatusPalette[p.status];
            return (
              <View key={i} style={[styles.pharmacyCard, { borderColor: colors.border }]}>
                <View style={styles.pharmacyIconBadge}>
                   <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="#093095" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round">
                     <Path d="M3 9l1-5h16l1 5M4 9h16v11H4zM9 13h6"/>
                   </Svg>
                </View>
                <View style={styles.pharmacyInfo}>
                  <Text style={styles.pharmacyName}>{p.name}</Text>
                  <Text style={styles.pharmacyDist}>{p.dist} away</Text>
                </View>
                <View style={[styles.pharmacyStockChip, { backgroundColor: colors.bg }]}>
                  <Text style={[styles.pharmacyStockText, { color: colors.fg }]}>{p.stock}</Text>
                </View>
              </View>
            );
          })}
        </View>

      </ScrollView>

      {/* Bottom Button */}
      <View style={[styles.bottomSection, { paddingBottom: Math.max(26, insets.bottom) }]}>
         <LinearGradient colors={['rgba(241,243,252,0)', '#F1F3FC']} locations={[0, 0.34]} style={styles.bottomGradient} pointerEvents="none" />
         <Pressable style={styles.sendBtn} onPress={() => router.push('/(doctor)')}>
            <Text style={styles.sendBtnText}>Send Prescription</Text>
         </Pressable>
      </View>

    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F1F3FC' },
  header: { height: 54, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24, marginBottom: 4 },
  backButton: { position: 'absolute', left: 24, width: 44, height: 44, borderRadius: 14, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', shadowColor: '#051B54', shadowOpacity: 0.25, shadowOffset: { width: 0, height: 6 }, shadowRadius: 16, elevation: 4 },
  headerTitle: { fontFamily: 'LeagueSpartan_700Bold', fontSize: 18, color: '#051B54' },
  content: { flex: 1 },
  scrollInner: { padding: 24, paddingBottom: 110 },
  captionRow: { fontSize: 13, color: '#8A8FA3', marginBottom: 10 },
  label: { fontWeight: '600', fontSize: 13.5, color: '#051B54', marginBottom: 8 },
  medicineSelector: { backgroundColor: '#093095', borderRadius: 16, padding: 15, flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 12, shadowColor: '#093095', shadowOpacity: 0.6, shadowOffset: { width: 0, height: 14 }, shadowRadius: 28, elevation: 6 },
  medIconBadge: { width: 38, height: 38, borderRadius: 11, backgroundColor: 'rgba(255,255,255,.16)', alignItems: 'center', justifyContent: 'center' },
  medInfo: { flex: 1 },
  medTitle: { fontFamily: 'LeagueSpartan_700Bold', fontSize: 15, color: '#fff' },
  medSubtitle: { fontSize: 11.5, color: 'rgba(255,255,255,.75)' },
  infoCardsRow: { flexDirection: 'row', gap: 10, marginBottom: 20 },
  infoCard: { flex: 1, backgroundColor: '#fff', borderRadius: 14, paddingVertical: 11, paddingHorizontal: 14, shadowColor: '#051B54', shadowOpacity: 0.1, shadowOffset: { width: 0, height: 10 }, shadowRadius: 24, elevation: 2 },
  infoLabel: { fontSize: 11, color: '#8A8FA3', marginBottom: 2 },
  infoValue: { fontWeight: '600', fontSize: 13, color: '#051B54' },
  pharmacyList: { gap: 11 },
  pharmacyCard: { backgroundColor: '#fff', borderRadius: 16, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1.5, shadowColor: '#051B54', shadowOpacity: 0.1, shadowOffset: { width: 0, height: 12 }, shadowRadius: 26, elevation: 3 },
  pharmacyIconBadge: { width: 38, height: 38, borderRadius: 11, backgroundColor: '#EEF1FB', alignItems: 'center', justifyContent: 'center' },
  pharmacyInfo: { flex: 1 },
  pharmacyName: { fontFamily: 'LeagueSpartan_700Bold', fontSize: 14, color: '#051B54' },
  pharmacyDist: { fontSize: 11.5, color: '#8A8FA3' },
  pharmacyStockChip: { paddingVertical: 5, paddingHorizontal: 10, borderRadius: 8 },
  pharmacyStockText: { fontSize: 10.5, fontWeight: '700' },
  bottomSection: { position: 'absolute', bottom: 0, left: 0, right: 0, paddingHorizontal: 24, paddingTop: 16 },
  bottomGradient: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
  sendBtn: { width: '100%', height: 56, borderRadius: 16, backgroundColor: '#093095', alignItems: 'center', justifyContent: 'center', shadowColor: '#093095', shadowOpacity: 0.7, shadowOffset: { width: 0, height: 16 }, shadowRadius: 30, elevation: 6, zIndex: 1 },
  sendBtnText: { color: '#fff', fontSize: 16, fontWeight: '600' },
});
