import React, { useState } from 'react';
import { View, Text, TextInput, Pressable, ScrollView, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import Svg, { Path, Circle } from 'react-native-svg';
import { LinearGradient } from 'expo-linear-gradient';
import { recentSearch, specialists, hospitals } from '../../src/data/patient-mock-screens';

export default function SearchScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const [query, setQuery] = useState('');

  return (
    <View style={[styles.container, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>

      {/* Header */}
      <View style={styles.header}>
        <Pressable style={styles.backButton} onPress={() => router.back()}>
          <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="#051B54" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
            <Path d="m15 18-6-6 6-6"/>
          </Svg>
        </Pressable>
        <Text style={styles.headerTitle}>Search</Text>
      </View>

      <ScrollView style={styles.content} contentContainerStyle={styles.scrollInner}>

        {/* Search Input Row */}
        <View style={styles.searchRow}>
          <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="#A8AEC1" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
            <Circle cx={11} cy={11} r={8}/>
            <Path d="m21 21-4.35-4.35"/>
          </Svg>
          <TextInput
            style={styles.searchInput}
            placeholder="Search Doctor or Hospital"
            placeholderTextColor="#A8AEC1"
            value={query}
            onChangeText={setQuery}
            autoFocus
          />
          {query.length > 0 && (
            <Pressable onPress={() => setQuery('')}>
               <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="#A8AEC1" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                 <Path d="M18 6L6 18M6 6l12 12"/>
               </Svg>
            </Pressable>
          )}
        </View>

        {/* Recent Search */}
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Recent Search</Text>
          <Text style={styles.sectionLink}>Clear All</Text>
        </View>
        <View style={styles.recentChips}>
          {recentSearch.map((s, i) => (
            <View key={i} style={styles.chip}>
              <Text style={styles.chipText}>{s}</Text>
              <Svg width={12} height={12} viewBox="0 0 24 24" fill="none" stroke="#A8AEC1" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                <Path d="M18 6L6 18M6 6l12 12"/>
              </Svg>
            </View>
          ))}
        </View>

        {/* Recently Searched Specialist */}
        <View style={[styles.sectionHeader, { marginTop: 26 }]}>
          <Text style={styles.sectionTitle}>Recently Searched Specialist</Text>
          <Text style={styles.sectionLink}>View All</Text>
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.specialistsScroll}>
          {specialists.map((s, i) => (
            <View key={i} style={styles.specialistCard}>
              <LinearGradient colors={['#DDE3F7', '#C7D2F1']} start={{x:0, y:0}} end={{x:0.3, y:1}} style={styles.specialistImageGradient}>
                <Svg width={24} height={24} viewBox="0 0 24 24" fill="rgba(9,48,149,0.5)">
                  <Circle cx={12} cy={8} r={5}/>
                  <Path d="M3 23c0-5 4-8 9-8s9 3 9 8z"/>
                </Svg>
              </LinearGradient>
              <Text style={styles.specialistName}>{s.name}</Text>
              <Text style={styles.specialistSpec}>{s.spec}</Text>
              <View style={styles.specialistRating}>
                <Svg width={12} height={12} viewBox="0 0 24 24" fill="#E8A81E" stroke="#E8A81E" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                  <Path d="m12 2 3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/>
                </Svg>
                <Text style={styles.specialistRatingText}>{s.rating}</Text>
              </View>
            </View>
          ))}
        </ScrollView>

        {/* Recently Searched Hospital */}
        <View style={[styles.sectionHeader, { marginTop: 26 }]}>
          <Text style={styles.sectionTitle}>Recently Searched Hospital</Text>
          <Text style={styles.sectionLink}>View All</Text>
        </View>
        <View style={styles.hospitalList}>
          {hospitals.map((h, i) => (
            <View key={i} style={styles.hospitalRow}>
              <LinearGradient colors={['#DDE3F7', '#C7D2F1']} start={{x:0, y:0}} end={{x:0.3, y:1}} style={styles.hospitalIconBadge}>
                 <Svg width={24} height={24} viewBox="0 0 24 24" fill="none" stroke="rgba(9,48,149,0.5)" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
                    <Path d="M3 21h18M5 21V7l7-4 7 4v14M9 21v-5h6v5M9 10h.01M15 10h.01M12 10h.01"/>
                 </Svg>
              </LinearGradient>
              <View style={styles.hospitalInfo}>
                <Text style={styles.hospitalName}>{h.name}</Text>
                <View style={styles.hospitalMetaRow}>
                   <Svg width={12} height={12} viewBox="0 0 24 24" fill="none" stroke="#8A8FA3" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                      <Path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/>
                      <Circle cx={12} cy={10} r={3}/>
                   </Svg>
                   <Text style={styles.hospitalMetaText} numberOfLines={1}>{h.addr}</Text>
                </View>
                <View style={styles.hospitalMetaRow}>
                   <Svg width={12} height={12} viewBox="0 0 24 24" fill="none" stroke="#8A8FA3" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                      <Circle cx={12} cy={12} r={10}/>
                      <Path d="M12 6v6l4 2"/>
                   </Svg>
                   <Text style={styles.hospitalMetaText}>{h.meta}</Text>
                </View>
              </View>
            </View>
          ))}
        </View>

      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FFFFFF' },
  header: { height: 54, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24, borderBottomWidth: 1, borderBottomColor: '#EEF1F6' },
  backButton: { position: 'absolute', left: 24, width: 44, height: 44, borderRadius: 14, backgroundColor: '#F4F6FA', alignItems: 'center', justifyContent: 'center' },
  headerTitle: { fontFamily: 'LeagueSpartan_700Bold', fontSize: 19, color: '#051B54' },
  content: { flex: 1 },
  scrollInner: { padding: 24 },
  searchRow: { height: 52, borderWidth: 1, borderColor: '#E1E6F2', borderRadius: 14, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, marginBottom: 26 },
  searchInput: { flex: 1, marginLeft: 10, fontSize: 15, color: '#051B54' },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 },
  sectionTitle: { fontFamily: 'LeagueSpartan_700Bold', fontSize: 16, color: '#051B54' },
  sectionLink: { fontSize: 13, fontWeight: '600', color: '#093095' },
  recentChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 8, paddingHorizontal: 12, borderWidth: 1, borderColor: '#E1E6F2', borderRadius: 12 },
  chipText: { fontSize: 13, color: '#5B6070' },
  specialistsScroll: { gap: 14 },
  specialistCard: { width: 104, backgroundColor: '#fff', borderRadius: 16, padding: 10, borderWidth: 1, borderColor: '#EEF1F6' },
  specialistImageGradient: { width: 74, height: 70, borderRadius: 12, alignItems: 'center', justifyContent: 'center', marginBottom: 10, alignSelf: 'center' },
  specialistName: { fontFamily: 'LeagueSpartan_700Bold', fontSize: 13, color: '#051B54', marginBottom: 2 },
  specialistSpec: { fontSize: 10.5, color: '#8A8FA3', marginBottom: 8 },
  specialistRating: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  specialistRatingText: { fontSize: 11, fontWeight: '700', color: '#B37D00' },
  hospitalList: { gap: 16 },
  hospitalRow: { flexDirection: 'row', gap: 14, alignItems: 'center' },
  hospitalIconBadge: { width: 56, height: 56, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  hospitalInfo: { flex: 1 },
  hospitalName: { fontFamily: 'LeagueSpartan_700Bold', fontSize: 14, color: '#051B54', marginBottom: 4 },
  hospitalMetaRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4 },
  hospitalMetaText: { fontSize: 11, color: '#8A8FA3', flex: 1 },
});
