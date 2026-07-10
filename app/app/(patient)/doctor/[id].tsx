import React from 'react';
import { View, Text, Pressable, ScrollView, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import Svg, { Path, Circle } from 'react-native-svg';
import { LinearGradient } from 'expo-linear-gradient';
import { calendar, timeSlots } from '../../../src/data/patient-mock-screens';

export default function DoctorDetailScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();

  return (
    <View style={[styles.container, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>

      {/* Header */}
      <View style={styles.header}>
        <Pressable style={styles.backButton} onPress={() => router.back()}>
          <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="#051B54" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
            <Path d="m15 18-6-6 6-6"/>
          </Svg>
        </Pressable>
        <Text style={styles.headerTitle}>Book Appointment</Text>
      </View>

      <ScrollView style={styles.content} contentContainerStyle={styles.scrollInner}>

        {/* Doctor Summary Row */}
        <View style={styles.doctorSummary}>
          <LinearGradient colors={['#DDE3F7', '#C7D2F1']} start={{x:0, y:0}} end={{x:0.3, y:1}} style={styles.doctorImageGradient}>
            <Svg width={30} height={30} viewBox="0 0 24 24" fill="rgba(9,48,149,0.5)">
              <Circle cx={12} cy={8} r={5}/>
              <Path d="M3 23c0-5 4-8 9-8s9 3 9 8z"/>
            </Svg>
          </LinearGradient>
          <View style={styles.doctorInfo}>
            <View style={styles.doctorNameRow}>
              <Text style={styles.doctorName}>Dr. Warner Miller</Text>
              <Svg width={14} height={14} viewBox="0 0 24 24" fill="#093095">
                 <Path d="M12 2l3.09 3.09L19 6l-.91 4.09L22 12l-3.91 1.91L19 18l-3.91-.91L12 22l-3.09-3.09L5 18l.91-4.09L2 12l3.91-1.91L5 6l3.91.91L12 2zm-1 14.5l6-6-1.4-1.4-4.6 4.6-2.6-2.6L7 12.5l4 4z"/>
              </Svg>
            </View>
            <Text style={styles.doctorSpec}>General Physician</Text>
            <Text style={styles.doctorHospital} numberOfLines={1}>Vihaa Hospital, Multi-Speciality hosp...</Text>
          </View>
        </View>

        {/* Date Selector */}
        <Text style={styles.sectionHeading}>Select Date</Text>
        <View style={styles.monthRow}>
          <Pressable style={styles.chevronBtn} onPress={() => {}}>
            <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="#051B54" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><Path d="m15 18-6-6 6-6"/></Svg>
          </Pressable>
          <Text style={styles.monthText}>May 2026</Text>
          <Pressable style={styles.chevronBtn} onPress={() => {}}>
            <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="#051B54" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><Path d="m9 18 6-6-6-6"/></Svg>
          </Pressable>
        </View>

        {/* Calendar Grid */}
        <View style={styles.calendarContainer}>
          <View style={styles.daysHeaderRow}>
            {['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'].map((d, i) => (
              <Text key={i} style={styles.dayHeaderText}>{d}</Text>
            ))}
          </View>
          <View style={styles.calendarGrid}>
             {calendar.map((c, i) => (
               <View key={i} style={[styles.calendarCell, { backgroundColor: c.cbg }]}>
                 <Text style={[styles.calendarCellText, { color: c.cfg }]}>{c.day}</Text>
               </View>
             ))}
          </View>
        </View>

        {/* Time Slots */}
        <View style={styles.timeSlotsHeader}>
          <Text style={styles.sectionHeading}>Select Time</Text>
          <View style={styles.legend}>
             <View style={[styles.legendDot, { backgroundColor: '#CBD1DE' }]} />
             <Text style={styles.legendText}>Available</Text>
             <View style={[styles.legendDot, { backgroundColor: '#D06A72', marginLeft: 8 }]} />
             <Text style={styles.legendText}>Booked</Text>
          </View>
        </View>

        <View style={styles.timeSlotsGrid}>
          {timeSlots.map((ts, i) => (
            <View key={i} style={[styles.timeSlotCell, { backgroundColor: ts.bg }]}>
              <Text style={[styles.timeSlotText, { color: ts.fg }]}>{ts.t}</Text>
            </View>
          ))}
        </View>

      </ScrollView>

      {/* Bottom Button */}
      <View style={styles.bottomSection}>
        <Pressable style={styles.continueButton} onPress={() => {}}>
          <Text style={styles.continueButtonText}>Continue</Text>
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
  content: { flex: 1 },
  scrollInner: { padding: 24 },
  doctorSummary: { flexDirection: 'row', gap: 14, alignItems: 'center', paddingBottom: 24, borderBottomWidth: 1, borderBottomColor: '#EEF1F6', marginBottom: 24 },
  doctorImageGradient: { width: 64, height: 64, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  doctorInfo: { flex: 1 },
  doctorNameRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4 },
  doctorName: { fontFamily: 'LeagueSpartan_700Bold', fontSize: 17, color: '#051B54' },
  doctorSpec: { fontSize: 12.5, color: '#9AA0B4', marginBottom: 4 },
  doctorHospital: { fontSize: 12, color: '#8A8FA3' },
  sectionHeading: { fontFamily: 'LeagueSpartan_700Bold', fontSize: 18, color: '#051B54', marginBottom: 16 },
  monthRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 },
  chevronBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  monthText: { fontFamily: 'LeagueSpartan_700Bold', fontSize: 16, color: '#051B54' },
  calendarContainer: { marginBottom: 30 },
  daysHeaderRow: { flexDirection: 'row', marginBottom: 12 },
  dayHeaderText: { width: '14.2857%', textAlign: 'center', fontSize: 11, fontWeight: '600', color: '#9AA0B4' },
  calendarGrid: { flexDirection: 'row', flexWrap: 'wrap' },
  calendarCell: { width: '14.2857%', aspectRatio: 1, alignItems: 'center', justifyContent: 'center', borderRadius: 10 },
  calendarCellText: { fontSize: 14, fontWeight: '500' },
  timeSlotsHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 },
  legend: { flexDirection: 'row', alignItems: 'center' },
  legendDot: { width: 6, height: 6, borderRadius: 3, marginRight: 6 },
  legendText: { fontSize: 12, color: '#9AA0B4' },
  timeSlotsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  timeSlotCell: { width: '30%', paddingVertical: 12, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  timeSlotText: { fontSize: 13, fontWeight: '600' },
  bottomSection: { padding: 24, paddingTop: 14 },
  continueButton: { height: 56, borderRadius: 16, backgroundColor: '#093095', alignItems: 'center', justifyContent: 'center' },
  continueButtonText: { color: '#fff', fontSize: 16, fontWeight: '600' },
});
