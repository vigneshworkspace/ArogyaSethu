import React from 'react';
import { View, Text, Pressable, ScrollView, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path, Circle } from 'react-native-svg';
import { prescriptionQueue } from '../../src/data/provider-mock-screens';

export default function PharmacyQueueScreen() {
  const insets = useSafeAreaInsets();

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>

      <View style={styles.header}>
        <View>
          <Text style={styles.headerCaption}>Vihaa Pharmacy</Text>
          <Text style={styles.headerTitle}>Prescription Queue</Text>
        </View>
        <View style={styles.queueCountBadge}>
           <Text style={styles.queueCountText}>3</Text>
        </View>
      </View>

      <ScrollView style={styles.list} contentContainerStyle={styles.listInner}>
        {prescriptionQueue.map((q, i) => (
          <View key={i} style={styles.queueCard}>

            <View style={styles.cardHeaderRow}>
              <View style={styles.medIconBadge}>
                 <Svg width={21} height={21} viewBox="0 0 24 24" fill="none" stroke="#093095" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round">
                   <Path d="M10.5 20.5a5 5 0 0 1-7-7l7-7a5 5 0 0 1 7 7z"/>
                   <Path d="m8.5 8.5 7 7"/>
                 </Svg>
              </View>
              <View style={styles.medInfo}>
                <Text style={styles.medTitle}>{q.med} <Text style={styles.medQty}>{q.qty}</Text></Text>
                <Text style={styles.patientInfoText}>{q.patient} · {q.doctor}</Text>
              </View>
              <View style={[styles.prioChip, { backgroundColor: q.chipbg }]}>
                 <Text style={[styles.prioChipText, { color: q.chipfg }]}>{q.prio}</Text>
              </View>
            </View>

            <View style={styles.cardFooterRow}>
              <Text style={styles.timeReceivedText}>Received {q.time}</Text>
              <View style={styles.actionButtons}>
                <Pressable style={styles.btnReject} onPress={() => {}}>
                   <Text style={styles.btnRejectText}>Reject</Text>
                </Pressable>
                <Pressable style={styles.btnFill} onPress={() => {}}>
                   <Text style={styles.btnFillText}>Fill</Text>
                </Pressable>
              </View>
            </View>

          </View>
        ))}
      </ScrollView>

      {/* Bottom Nav */}
      <View style={[styles.bottomNav, { bottom: Math.max(22, insets.bottom) }]}>
        <View style={styles.navActiveItem}>
          <Svg width={19} height={19} viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round">
            <Path d="M10.5 20.5a5 5 0 0 1-7-7l7-7a5 5 0 0 1 7 7z"/>
            <Path d="m8.5 8.5 7 7"/>
          </Svg>
          <Text style={styles.navActiveText}>Queue</Text>
        </View>
        <Pressable style={styles.navItem} onPress={() => {}}>
           <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
             <Path d="M3 9l1-5h16l1 5M4 9h16v11H4zM9 13h6"/>
           </Svg>
        </Pressable>
        <Pressable style={styles.navItem} onPress={() => {}}>
           <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round">
             <Circle cx={12} cy={8} r={4}/>
             <Path d="M4 21c0-4 4-6 8-6s8 2 8 6"/>
           </Svg>
        </Pressable>
      </View>

    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F1F3FC' },
  header: { paddingHorizontal: 24, paddingTop: 18, paddingBottom: 14, flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' },
  headerCaption: { fontSize: 13, color: '#8A8FA3', marginBottom: 3 },
  headerTitle: { fontFamily: 'LeagueSpartan_800ExtraBold', fontSize: 23, color: '#051B54' },
  queueCountBadge: { backgroundColor: '#093095', paddingVertical: 6, paddingHorizontal: 12, borderRadius: 11 },
  queueCountText: { color: '#fff', fontSize: 13, fontWeight: '700' },
  list: { flex: 1 },
  listInner: { paddingHorizontal: 24, paddingBottom: 110, gap: 13 },
  queueCard: { backgroundColor: '#fff', borderRadius: 20, padding: 16, shadowColor: '#051B54', shadowOpacity: 0.08, shadowOffset: { width: 0, height: 14 }, shadowRadius: 30, elevation: 4 },
  cardHeaderRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 14 },
  medIconBadge: { width: 44, height: 44, borderRadius: 13, backgroundColor: '#EEF1FB', alignItems: 'center', justifyContent: 'center' },
  medInfo: { flex: 1 },
  medTitle: { fontFamily: 'LeagueSpartan_700Bold', fontSize: 15, color: '#051B54', marginBottom: 3 },
  medQty: { fontSize: 12, color: '#8A8FA3', fontWeight: '500' },
  patientInfoText: { fontSize: 11.5, color: '#8A8FA3' },
  prioChip: { paddingVertical: 4, paddingHorizontal: 9, borderRadius: 8 },
  prioChipText: { fontSize: 10, fontWeight: '700' },
  cardFooterRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  timeReceivedText: { fontSize: 11.5, color: '#9AA0B4' },
  actionButtons: { flexDirection: 'row', gap: 9 },
  btnReject: { paddingVertical: 9, paddingHorizontal: 16, borderWidth: 1.5, borderColor: '#F3D4D7', borderRadius: 11, backgroundColor: '#fff' },
  btnRejectText: { color: '#E5484D', fontSize: 12.5, fontWeight: '600' },
  btnFill: { paddingVertical: 9, paddingHorizontal: 20, borderRadius: 11, backgroundColor: '#093095' },
  btnFillText: { color: '#fff', fontSize: 12.5, fontWeight: '600' },
  bottomNav: { position: 'absolute', left: '50%', transform: [{ translateX: -100 }], width: 200, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: '#fff', borderRadius: 24, paddingVertical: 9, paddingHorizontal: 12, shadowColor: '#051B54', shadowOpacity: 0.12, shadowOffset: { width: 0, height: 20 }, shadowRadius: 40, elevation: 10 },
  navActiveItem: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#093095', paddingVertical: 11, paddingHorizontal: 18, borderRadius: 16 },
  navActiveText: { color: '#fff', fontWeight: '600', fontSize: 14 },
  navItem: { width: 46, height: 46, borderRadius: 15, backgroundColor: '#EEF1FB', alignItems: 'center', justifyContent: 'center', color: '#8A8FA3' },
});
