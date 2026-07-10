import React from 'react';
import { View, Text, Pressable, ScrollView, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter, useLocalSearchParams } from 'expo-router';
import Svg, { Path, Rect } from 'react-native-svg';
import { LinearGradient } from 'expo-linear-gradient';

export default function DoctorPatientDetailScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { id } = useLocalSearchParams();

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>

      {/* Header */}
      <View style={styles.header}>
        <Pressable style={styles.backButton} onPress={() => router.back()}>
          <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="#051B54" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
            <Path d="m15 18-6-6 6-6"/>
          </Svg>
        </Pressable>
        <Text style={styles.headerTitle}>Patient Detail</Text>
      </View>

      <ScrollView style={styles.content} contentContainerStyle={styles.scrollInner}>

        {/* Patient Summary Card */}
        <View style={styles.patientCard}>
          <LinearGradient colors={['#DDE3F7', '#C7D2F1']} start={{x:0, y:0}} end={{x:0.3, y:1}} style={styles.patientAvatar}>
            <Text style={styles.patientInitials}>RM</Text>
          </LinearGradient>
          <View style={styles.patientInfo}>
            <Text style={styles.patientName}>Ravi Menon</Text>
            <Text style={styles.patientSub}>42 · Male · 9:00 AM · Video consult</Text>
          </View>
        </View>

        {/* Alert Card */}
        <View style={styles.alertCard}>
          <View style={styles.alertHeader}>
            <View style={styles.alertHeaderLeft}>
              <View style={styles.alertIconBadge}>
                <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                  <Path d="M12 2 2 20h20z"/>
                  <Path d="M12 9v5M12 17h.01"/>
                </Svg>
              </View>
              <Text style={styles.alertTitle}>Possible cardiac emergency</Text>
            </View>
            <View style={styles.redChip}>
              <Text style={styles.redChipText}>RED</Text>
            </View>
          </View>

          <Text style={styles.alertBody}>
            Chest pain radiating to the left arm with sweating and breathlessness can indicate a heart attack. Triage rule <Text style={{fontWeight: 'bold'}}>RF-03</Text> flagged this as time-critical — treat as an emergency.
          </Text>

          <View style={styles.stepsCard}>
            <Text style={styles.stepsTitle}>IMMEDIATE STEPS</Text>
            <View style={styles.stepsList}>
              {[
                "Advise the patient to call emergency services immediately.",
                "Keep them seated, calm, and loosen tight clothing.",
                "If not allergic, have them chew a 300mg aspirin.",
                "Stay on the call until help arrives."
              ].map((text, i) => (
                <View key={i} style={styles.stepRow}>
                  <View style={styles.stepNumBadge}><Text style={styles.stepNumText}>{i + 1}</Text></View>
                  <Text style={styles.stepText}>{text}</Text>
                </View>
              ))}
            </View>
          </View>

          <Pressable style={styles.callButton} onPress={() => {}}>
             <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round">
               <Path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2 4.2 2 2 0 0 1 4 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.2-1.2a2 2 0 0 1 2.1-.5c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z"/>
             </Svg>
             <Text style={styles.callButtonText}>Call Emergency</Text>
          </Pressable>
        </View>

        <Text style={styles.disclaimerText}>AI triage is a decision-support aid and not a diagnosis. Clinical judgement applies.</Text>

      </ScrollView>

      {/* Bottom Action Row */}
      <View style={[styles.bottomRow, { paddingBottom: Math.max(26, insets.bottom) }]}>
        <LinearGradient colors={['rgba(241,243,252,0)', '#F1F3FC']} locations={[0, 0.34]} style={styles.bottomGradient} pointerEvents="none" />
        <Pressable style={styles.btnCancel} onPress={() => {}}>
           <Text style={styles.btnCancelText}>Cancel</Text>
        </Pressable>
        <View style={styles.btnDisabled}>
           <Text style={styles.btnDisabledText}>Prescribe</Text>
        </View>
        <Pressable style={styles.btnVideo} onPress={() => router.push('/call/123')}>
           <Svg width={17} height={17} viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth={2}>
             <Rect x={2} y={6} width={13} height={12} rx={2}/>
             <Path d="m15 10 6-3v10l-6-3z"/>
           </Svg>
           <Text style={styles.btnVideoText}>Video Call</Text>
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
  scrollInner: { padding: 24, paddingBottom: 120 },
  patientCard: { backgroundColor: '#fff', borderRadius: 20, padding: 16, flexDirection: 'row', alignItems: 'center', gap: 13, shadowColor: '#051B54', shadowOpacity: 0.1, shadowOffset: { width: 0, height: 14 }, shadowRadius: 30, elevation: 4, marginBottom: 16 },
  patientAvatar: { width: 54, height: 54, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  patientInitials: { fontFamily: 'LeagueSpartan_800ExtraBold', fontSize: 19, color: '#093095' },
  patientInfo: { flex: 1 },
  patientName: { fontFamily: 'LeagueSpartan_700Bold', fontSize: 17, color: '#051B54', marginBottom: 3 },
  patientSub: { fontSize: 12.5, color: '#8A8FA3' },
  alertCard: { backgroundColor: '#FEF1F1', borderWidth: 1, borderColor: '#F7D4D4', borderRadius: 20, padding: 18, marginBottom: 16 },
  alertHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 },
  alertHeaderLeft: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  alertIconBadge: { width: 34, height: 34, borderRadius: 11, backgroundColor: '#E5484D', alignItems: 'center', justifyContent: 'center' },
  alertTitle: { fontFamily: 'LeagueSpartan_700Bold', fontSize: 16, color: '#C0332F' },
  redChip: { backgroundColor: '#FCE8E8', paddingVertical: 3, paddingHorizontal: 9, borderRadius: 7 },
  redChipText: { fontSize: 10.5, fontWeight: '700', color: '#D23B3B' },
  alertBody: { fontSize: 13, lineHeight: 20, color: '#7A4A48', marginBottom: 14 },
  stepsCard: { backgroundColor: '#fff', borderRadius: 14, paddingVertical: 14, paddingHorizontal: 16, marginBottom: 14 },
  stepsTitle: { fontSize: 11.5, fontWeight: '700', color: '#C0332F', letterSpacing: 0.3, marginBottom: 10 },
  stepsList: { gap: 11 },
  stepRow: { flexDirection: 'row', gap: 11, alignItems: 'flex-start' },
  stepNumBadge: { width: 20, height: 20, borderRadius: 10, backgroundColor: '#FCE8E8', alignItems: 'center', justifyContent: 'center' },
  stepNumText: { fontSize: 11, fontWeight: '700', color: '#D23B3B' },
  stepText: { fontSize: 12.5, lineHeight: 17.5, color: '#5B6070', flex: 1 },
  callButton: { height: 50, borderRadius: 14, backgroundColor: '#E5484D', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, shadowColor: '#E5484D', shadowOpacity: 0.6, shadowOffset: { width: 0, height: 14 }, shadowRadius: 28, elevation: 8 },
  callButtonText: { color: '#fff', fontSize: 14.5, fontWeight: '600' },
  disclaimerText: { fontSize: 10.5, color: '#9AA0B4', lineHeight: 14.7 },
  bottomRow: { position: 'absolute', bottom: 0, left: 0, right: 0, paddingHorizontal: 24, paddingTop: 16, flexDirection: 'row', gap: 10 },
  bottomGradient: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
  btnCancel: { flex: 1, height: 52, borderWidth: 1.5, borderColor: '#E1E6F2', borderRadius: 15, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', zIndex: 1 },
  btnCancelText: { color: '#5B6070', fontSize: 13, fontWeight: '600' },
  btnDisabled: { flex: 1, height: 52, borderWidth: 1.5, borderColor: '#EDEFF5', borderRadius: 15, backgroundColor: '#EDEFF5', alignItems: 'center', justifyContent: 'center', zIndex: 1 },
  btnDisabledText: { color: '#A8AEC1', fontSize: 13, fontWeight: '600' },
  btnVideo: { flex: 1.4, height: 52, borderRadius: 15, backgroundColor: '#093095', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, zIndex: 1 },
  btnVideoText: { color: '#fff', fontSize: 13, fontWeight: '600' },
});
