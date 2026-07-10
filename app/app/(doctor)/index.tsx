import React, { useState } from 'react';
import { View, Text, Pressable, ScrollView, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import Svg, { Path, Circle, Rect } from 'react-native-svg';
import { LinearGradient } from 'expo-linear-gradient';
import { doctorToday } from '../../src/data/provider-mock-screens';

export default function DoctorTodayScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const [onDuty, setOnDuty] = useState(true);

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>

      {/* Header */}
      <View style={styles.header}>
        <View>
          <Text style={styles.dateCaption}>Tuesday, 12 March</Text>
          <Text style={styles.doctorName}>Dr. Bennett</Text>
        </View>
        <LinearGradient colors={['#2C57C4', '#093095']} start={{x:0, y:0}} end={{x:0.3, y:1}} style={styles.avatarBadge}>
          <Text style={styles.avatarText}>AB</Text>
        </LinearGradient>
      </View>

      {/* Duty Toggle Card */}
      <View style={styles.dutyCard}>
        <View style={[styles.dutyIconBadge, { backgroundColor: onDuty ? '#E6F4EA' : '#EEF1FB' }]}>
          <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" stroke={onDuty ? '#1E7B3C' : '#8A8FA3'}>
            <Circle cx={12} cy={12} r={9}/>
            <Path d="M12 7v5l3 2"/>
          </Svg>
        </View>
        <View style={styles.dutyInfo}>
          <Text style={styles.dutyTitle}>{onDuty ? 'On Duty' : 'Off Duty'}</Text>
          <Text style={styles.dutySubtitle}>{onDuty ? 'Accepting new appointments' : 'Not accepting new appointments'}</Text>
        </View>
        <Pressable style={[styles.toggleTrack, { backgroundColor: onDuty ? '#1E7B3C' : '#C7CEDE' }]} onPress={() => setOnDuty(v => !v)}>
          <View style={[styles.toggleKnob, { transform: [{ translateX: onDuty ? 22 : 0 }] }]} />
        </Pressable>
      </View>

      {/* Offline Warning */}
      {!onDuty && (
        <View style={styles.warningBanner}>
          <Svg width={17} height={17} viewBox="0 0 24 24" fill="none" stroke="#C77700" strokeWidth={1.9} strokeLinecap="round">
            <Circle cx={12} cy={12} r={9}/>
            <Path d="M12 8v4M12 16h.01"/>
          </Svg>
          <Text style={styles.warningText}>You&apos;re off duty — new bookings are paused.</Text>
        </View>
      )}

      {/* Appointments Header */}
      <View style={styles.appointmentsHeader}>
        <View style={styles.appointmentsTitleRow}>
          <Text style={styles.appointmentsTitle}>Today&apos;s Appointments</Text>
          <View style={styles.liveIndicator}>
            <View style={styles.liveDot} />
            <Text style={styles.liveText}>Live</Text>
          </View>
        </View>
        <Text style={styles.appointmentsCaption}>
          8 scheduled today · <Text style={styles.urgentText}>1 needs urgent review</Text>
        </Text>
      </View>

      {/* Appointments List */}
      <ScrollView style={styles.list} contentContainerStyle={styles.listInner} showsVerticalScrollIndicator={false}>
        {doctorToday.map((a: any, i: number) => (
          <View key={i} style={styles.appointmentCard}>

            <View style={styles.cardHeader}>
              <Text style={styles.timeText}>{a.time}</Text>
              <View style={styles.tagsRow}>
                {a.video && (
                  <View style={styles.videoTag}>
                    <Svg width={11} height={11} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
                      <Rect x={2} y={6} width={13} height={12} rx={2}/>
                      <Path d="m15 10 6-3v10l-6-3z"/>
                    </Svg>
                    <Text style={styles.videoTagText}>Video</Text>
                  </View>
                )}
                <View style={[styles.levelTag, { backgroundColor: a.chipbg }]}>
                  <Text style={[styles.levelTagText, { color: a.chipfg }]}>{a.level}</Text>
                </View>
              </View>
            </View>

            <View style={styles.cardBody}>
              <View style={styles.patientAvatar}>
                <Text style={styles.patientInitials}>{a.initials}</Text>
              </View>
              <View style={styles.patientInfo}>
                <Text style={styles.patientName}>{a.patient}</Text>
                <Text style={styles.rationale} numberOfLines={1}>{a.rationale}</Text>
              </View>
              {a.inWindow && (
                <Pressable style={styles.joinButton} onPress={() => router.push('/(doctor)/appointment/1')}>
                  <Text style={styles.joinButtonText}>Join</Text>
                </Pressable>
              )}
            </View>

          </View>
        ))}

        <View style={styles.laterRow}>
          <Text style={styles.laterTitle}>Later this week</Text>
          <View style={styles.laterAction}>
            <Text style={styles.laterCount}>14 more</Text>
            <Svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="#8A8FA3" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
              <Path d="m6 9 6 6 6-6"/>
            </Svg>
          </View>
        </View>

      </ScrollView>

      {/* Bottom Nav */}
      <View style={[styles.bottomNav, { bottom: Math.max(22, insets.bottom) }]}>
        <View style={styles.navActiveItem}>
          <Svg width={19} height={19} viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth={1.9} strokeLinecap="round">
            <Rect x={3} y={4} width={18} height={18} rx={3}/>
            <Path d="M3 9h18M8 2v4M16 2v4"/>
          </Svg>
          <Text style={styles.navActiveText}>Today</Text>
        </View>
        <Pressable style={styles.navItem} onPress={() => {}}>
           <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round">
             <Circle cx={9} cy={8} r={3.5}/>
             <Path d="M2 20c0-3.5 3-5.5 7-5.5s7 2 7 5.5M17 4.5a3.5 3.5 0 0 1 0 7"/>
           </Svg>
        </Pressable>
        <Pressable style={styles.navItem} onPress={() => {}}>
           <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
             <Path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>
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
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 24, paddingVertical: 12 },
  dateCaption: { fontSize: 13, color: '#8A8FA3', marginBottom: 3 },
  doctorName: { fontFamily: 'LeagueSpartan_800ExtraBold', fontSize: 21, color: '#051B54' },
  avatarBadge: { width: 46, height: 46, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontFamily: 'LeagueSpartan_800ExtraBold', fontSize: 16, color: '#fff' },
  dutyCard: { marginHorizontal: 24, marginBottom: 14, backgroundColor: '#fff', borderRadius: 18, paddingVertical: 14, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 13, shadowColor: '#051B54', shadowOpacity: 0.1, shadowOffset: { width: 0, height: 12 }, shadowRadius: 28, elevation: 4 },
  dutyIconBadge: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  dutyInfo: { flex: 1 },
  dutyTitle: { fontFamily: 'LeagueSpartan_700Bold', fontSize: 15, color: '#051B54' },
  dutySubtitle: { fontSize: 11.5, color: '#8A8FA3' },
  toggleTrack: { width: 52, height: 30, borderRadius: 15, padding: 3, justifyContent: 'center' },
  toggleKnob: { width: 24, height: 24, borderRadius: 12, backgroundColor: '#fff', shadowColor: '#000', shadowOpacity: 0.25, shadowOffset: { width: 0, height: 2 }, shadowRadius: 6, elevation: 2 },
  warningBanner: { marginHorizontal: 24, marginBottom: 12, backgroundColor: '#FFF7E6', borderWidth: 1, borderColor: '#F5E3B8', borderRadius: 14, paddingVertical: 11, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 10 },
  warningText: { fontSize: 12, color: '#8A6A10', fontWeight: '500' },
  appointmentsHeader: { paddingHorizontal: 24, paddingBottom: 12 },
  appointmentsTitleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  appointmentsTitle: { fontFamily: 'LeagueSpartan_700Bold', fontSize: 17, color: '#051B54' },
  liveIndicator: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  liveDot: { width: 7, height: 7, borderRadius: 3.5, backgroundColor: '#1E7B3C' },
  liveText: { fontSize: 12, color: '#1E7B3C' },
  appointmentsCaption: { marginTop: 7, fontSize: 12.5, color: '#8A8FA3' },
  urgentText: { color: '#E5484D', fontWeight: '600' },
  list: { flex: 1 },
  listInner: { paddingHorizontal: 24, paddingBottom: 110, gap: 12 },
  appointmentCard: { backgroundColor: '#fff', borderRadius: 18, padding: 16, shadowColor: '#051B54', shadowOpacity: 0.08, shadowOffset: { width: 0, height: 14 }, shadowRadius: 30, elevation: 4 },
  cardHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 9 },
  timeText: { fontSize: 12.5, fontWeight: '600', color: '#093095' },
  tagsRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  videoTag: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#E7F0FF', paddingVertical: 3, paddingHorizontal: 8, borderRadius: 7 },
  videoTagText: { color: '#093095', fontSize: 10.5, fontWeight: '600' },
  levelTag: { paddingVertical: 3, paddingHorizontal: 9, borderRadius: 7 },
  levelTagText: { fontSize: 10.5, fontWeight: '700' },
  cardBody: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  patientAvatar: { width: 42, height: 42, borderRadius: 12, backgroundColor: '#EEF1FB', alignItems: 'center', justifyContent: 'center' },
  patientInitials: { fontFamily: 'LeagueSpartan_800ExtraBold', fontSize: 15, color: '#093095' },
  patientInfo: { flex: 1 },
  patientName: { fontFamily: 'LeagueSpartan_700Bold', fontSize: 15, color: '#051B54', marginBottom: 2 },
  rationale: { fontSize: 11.5, color: '#8A8FA3' },
  joinButton: { paddingVertical: 8, paddingHorizontal: 14, borderRadius: 11, backgroundColor: '#093095' },
  joinButtonText: { color: '#fff', fontSize: 12, fontWeight: '600' },
  laterRow: { marginTop: 4, backgroundColor: '#EEF1FB', borderRadius: 16, paddingVertical: 15, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  laterTitle: { fontSize: 13, fontWeight: '600', color: '#051B54' },
  laterAction: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  laterCount: { fontSize: 12, color: '#8A8FA3' },
  bottomNav: { position: 'absolute', left: '50%', transform: [{ translateX: -125 }], width: 250, flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#fff', borderRadius: 24, paddingVertical: 9, paddingHorizontal: 12, shadowColor: '#051B54', shadowOpacity: 0.12, shadowOffset: { width: 0, height: 20 }, shadowRadius: 40, elevation: 10 },
  navActiveItem: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#093095', paddingVertical: 11, paddingHorizontal: 18, borderRadius: 16 },
  navActiveText: { color: '#fff', fontWeight: '600', fontSize: 14 },
  navItem: { width: 46, height: 46, borderRadius: 15, backgroundColor: '#EEF1FB', alignItems: 'center', justifyContent: 'center', color: '#8A8FA3' },
});
