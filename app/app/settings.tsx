import React from 'react';
import { View, Text, Pressable, ScrollView, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path, Circle } from 'react-native-svg';
import { LinearGradient } from 'expo-linear-gradient';
import { modelStatuses, modelStatusColors } from '../src/data/provider-mock-screens';

export default function SettingsScreen() {
  const insets = useSafeAreaInsets();

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>

      <View style={styles.header}>
        <Text style={styles.headerTitle}>Settings</Text>
      </View>

      <ScrollView style={styles.content} contentContainerStyle={styles.scrollInner}>

        {/* Profile Card */}
        <View style={styles.profileCard}>
          <LinearGradient colors={['#2C57C4', '#093095']} start={{x:0, y:0}} end={{x:0.3, y:1}} style={styles.profileAvatar}>
             <Text style={styles.profileAvatarText}>AB</Text>
          </LinearGradient>
          <View style={styles.profileInfo}>
            <Text style={styles.profileName}>Dr. Alexander Bennett</Text>
            <Text style={styles.profileEmail}>bennett@arogyasethu.health</Text>
          </View>
          <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="#C7CEDE" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
            <Path d="m9 18 6-6-6-6"/>
          </Svg>
        </View>

        {/* PREFERENCES */}
        <Text style={styles.sectionLabel}>PREFERENCES</Text>
        <View style={styles.cardGroup}>
          <View style={[styles.cardRow, { borderBottomWidth: 1, borderBottomColor: '#F1F3FC' }]}>
            <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="#093095" strokeWidth={1.7} strokeLinecap="round">
              <Circle cx={12} cy={12} r={10}/>
              <Path d="M2 12h20M12 2a15 15 0 0 1 0 20 15 15 0 0 1 0-20"/>
            </Svg>
            <Text style={styles.rowLabel}>Language</Text>
            <Text style={styles.rowValue}>English</Text>
            <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="#C7CEDE" strokeWidth={2} strokeLinecap="round">
              <Path d="m9 18 6-6-6-6"/>
            </Svg>
          </View>
          <View style={styles.cardRow}>
             <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="#093095" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round">
               <Path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/>
               <Path d="M13.7 21a2 2 0 0 1-3.4 0"/>
             </Svg>
             <Text style={styles.rowLabel}>Notifications</Text>
             <View style={styles.toggleOn}>
                <View style={styles.toggleKnob} />
             </View>
          </View>
        </View>

        {/* AI MODELS */}
        <Text style={styles.sectionLabel}>AI MODELS · ON DEVICE</Text>
        <View style={[styles.cardGroup, { marginBottom: 16 }]}>
          {modelStatuses.map((m, i) => {
            const colors = modelStatusColors(m.status);
            return (
              <View key={i} style={[styles.cardRow, i < modelStatuses.length - 1 && { borderBottomWidth: 1, borderBottomColor: '#F1F3FC' }]}>
                <View style={styles.modelInfo}>
                  <Text style={styles.modelName}>{m.name}</Text>
                  <Text style={styles.modelVer}>{m.ver}</Text>
                </View>
                <View style={[styles.modelStatusChip, { backgroundColor: colors.chipBg }]}>
                   <Text style={[styles.modelStatusText, { color: colors.chipFg }]}>{m.status}</Text>
                </View>
                <Pressable style={styles.downloadBtn} onPress={() => {}}>
                   <Svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round">
                     <Path d="M12 3v12M7 10l5 5 5-5M5 21h14"/>
                   </Svg>
                </Pressable>
              </View>
            );
          })}
        </View>

        {/* Unsynced Warning */}
        <View style={styles.unsyncedBanner}>
           <Svg width={19} height={19} viewBox="0 0 24 24" fill="none" stroke="#C77700" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
             <Path d="M21 12a9 9 0 1 1-9-9M21 3v6h-6"/>
           </Svg>
           <Text style={styles.unsyncedText}>Unsynced records: 3</Text>
           <Pressable style={styles.retryBtn} onPress={() => {}}>
              <Text style={styles.retryBtnText}>Retry</Text>
           </Pressable>
        </View>

        <Pressable style={styles.signOutBtn} onPress={() => {}}>
           <Text style={styles.signOutBtnText}>Sign out</Text>
        </Pressable>

      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F1F3FC' },
  header: { paddingHorizontal: 24, paddingTop: 18, paddingBottom: 4 },
  headerTitle: { fontFamily: 'LeagueSpartan_800ExtraBold', fontSize: 24, color: '#051B54' },
  content: { flex: 1 },
  scrollInner: { paddingHorizontal: 24, paddingBottom: 30, paddingTop: 16 },
  profileCard: { backgroundColor: '#fff', borderRadius: 18, padding: 16, flexDirection: 'row', alignItems: 'center', gap: 13, shadowColor: '#051B54', shadowOpacity: 0.1, shadowOffset: { width: 0, height: 12 }, shadowRadius: 28, elevation: 4, marginBottom: 22 },
  profileAvatar: { width: 50, height: 50, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  profileAvatarText: { fontFamily: 'LeagueSpartan_800ExtraBold', fontSize: 18, color: '#fff' },
  profileInfo: { flex: 1 },
  profileName: { fontFamily: 'LeagueSpartan_700Bold', fontSize: 16, color: '#051B54', marginBottom: 2 },
  profileEmail: { fontSize: 12, color: '#8A8FA3' },
  sectionLabel: { fontSize: 12, fontWeight: '700', color: '#8A8FA3', letterSpacing: 0.3, marginBottom: 10 },
  cardGroup: { backgroundColor: '#fff', borderRadius: 16, paddingHorizontal: 16, paddingVertical: 4, shadowColor: '#051B54', shadowOpacity: 0.1, shadowOffset: { width: 0, height: 12 }, shadowRadius: 28, elevation: 4, marginBottom: 22 },
  cardRow: { flexDirection: 'row', alignItems: 'center', gap: 13, paddingVertical: 14 },
  rowLabel: { flex: 1, fontSize: 14, color: '#373739' },
  rowValue: { fontSize: 13, color: '#8A8FA3' },
  toggleOn: { width: 46, height: 27, borderRadius: 14, backgroundColor: '#1E7B3C', padding: 3, alignItems: 'flex-end', justifyContent: 'center' },
  toggleKnob: { width: 21, height: 21, borderRadius: 10.5, backgroundColor: '#fff' },
  modelInfo: { flex: 1 },
  modelName: { fontSize: 13.5, fontWeight: '600', color: '#051B54' },
  modelVer: { fontSize: 11, color: '#9AA0B4' },
  modelStatusChip: { paddingVertical: 4, paddingHorizontal: 9, borderRadius: 8 },
  modelStatusText: { fontSize: 10.5, fontWeight: '700' },
  downloadBtn: { width: 32, height: 32, borderRadius: 10, borderWidth: 1.5, borderColor: '#E1E6F2', backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', color: '#093095' },
  unsyncedBanner: { backgroundColor: '#FFF7E6', borderWidth: 1, borderColor: '#F5E3B8', borderRadius: 14, paddingVertical: 13, paddingHorizontal: 15, flexDirection: 'row', alignItems: 'center', gap: 11, marginBottom: 22 },
  unsyncedText: { flex: 1, fontSize: 13, fontWeight: '600', color: '#8A6A10' },
  retryBtn: { paddingVertical: 7, paddingHorizontal: 14, borderRadius: 10, backgroundColor: '#C77700' },
  retryBtnText: { color: '#fff', fontSize: 12, fontWeight: '600' },
  signOutBtn: { width: '100%', height: 52, borderWidth: 1.5, borderColor: '#F3D4D7', borderRadius: 15, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  signOutBtnText: { color: '#E5484D', fontSize: 14.5, fontWeight: '600' },
});
