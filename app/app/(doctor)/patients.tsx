import React from 'react';
import { View, Text, TextInput, ScrollView, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path, Circle } from 'react-native-svg';
import { LinearGradient } from 'expo-linear-gradient';
import { myPatients } from '../../src/data/provider-mock-screens';

export default function DoctorPatientsScreen() {
  const insets = useSafeAreaInsets();

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>

      <View style={styles.header}>
        <Text style={styles.title}>My Patients</Text>
      </View>

      <View style={styles.searchRow}>
        <View style={styles.searchBox}>
          <Svg width={19} height={19} viewBox="0 0 24 24" fill="none" stroke="#093095" strokeWidth={2} strokeLinecap="round">
            <Circle cx={11} cy={11} r={7}/>
            <Path d="m20 20-3-3"/>
          </Svg>
          <TextInput
            style={styles.searchInput}
            placeholder="Search patients"
            placeholderTextColor="#A8AEC1"
            editable={false}
          />
        </View>
      </View>

      <ScrollView style={styles.list} contentContainerStyle={styles.listInner}>
        {myPatients.map((p, i) => (
          <View key={i} style={styles.patientCard}>
            <LinearGradient colors={['#DDE3F7', '#C7D2F1']} start={{x:0, y:0}} end={{x:0.3, y:1}} style={styles.avatarBadge}>
              <Text style={styles.avatarText}>{p.initials}</Text>
            </LinearGradient>
            <View style={styles.patientInfo}>
              <Text style={styles.patientName}>{p.name}</Text>
              <Text style={styles.patientNote}>{p.note}</Text>
            </View>
            <View style={styles.lastVisitInfo}>
              <Text style={styles.lastVisitLabel}>Last visit</Text>
              <Text style={styles.lastVisitDate}>{p.last}</Text>
            </View>
          </View>
        ))}
      </ScrollView>

    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F1F3FC' },
  header: { paddingHorizontal: 24, paddingTop: 18, paddingBottom: 10 },
  title: { fontFamily: 'LeagueSpartan_800ExtraBold', fontSize: 24, color: '#051B54' },
  searchRow: { paddingHorizontal: 24, paddingBottom: 14 },
  searchBox: { height: 50, backgroundColor: '#fff', borderRadius: 15, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, shadowColor: '#051B54', shadowOpacity: 0.06, shadowOffset: { width: 0, height: 8 }, shadowRadius: 20, elevation: 4 },
  searchInput: { flex: 1, fontSize: 14, color: '#051B54' },
  list: { flex: 1 },
  listInner: { paddingHorizontal: 24, paddingBottom: 30, gap: 12 },
  patientCard: { backgroundColor: '#fff', borderRadius: 18, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 13, shadowColor: '#051B54', shadowOpacity: 0.08, shadowOffset: { width: 0, height: 14 }, shadowRadius: 30, elevation: 4 },
  avatarBadge: { width: 48, height: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontFamily: 'LeagueSpartan_800ExtraBold', fontSize: 17, color: '#093095' },
  patientInfo: { flex: 1 },
  patientName: { fontFamily: 'LeagueSpartan_700Bold', fontSize: 15, color: '#051B54', marginBottom: 3 },
  patientNote: { fontSize: 12, color: '#8A8FA3' },
  lastVisitInfo: { alignItems: 'flex-end' },
  lastVisitLabel: { fontSize: 11, color: '#9AA0B4', marginBottom: 2 },
  lastVisitDate: { fontSize: 12, fontWeight: '600', color: '#093095' },
});
