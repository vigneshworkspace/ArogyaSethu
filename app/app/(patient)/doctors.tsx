import React from 'react';
import { View, Text, Pressable, ScrollView, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import Svg, { Path, Rect, Circle, G } from 'react-native-svg';
import { LinearGradient } from 'expo-linear-gradient';

export default function DoctorsScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();

  return (
    <View style={styles.container}>
      {/* Map Background */}
      <View style={styles.mapBackground}>
        <Svg width="100%" height="100%" viewBox="0 0 390 844" preserveAspectRatio="xMidYMid slice">
          <Rect width={390} height={844} fill="#E9EEF3"/>
          <G stroke="#D7DEE8" strokeWidth={14} fill="none" strokeLinecap="round">
            <Path d="M-20 180 H420"/>
            <Path d="M-20 430 H420"/>
            <Path d="M-20 660 H420"/>
            <Path d="M80 -20 V870"/>
            <Path d="M250 -20 V870"/>
            <Path d="M-30 60 L430 360"/>
          </G>
          <G stroke="#EEF2F7" strokeWidth={6} fill="none">
            <Path d="M-20 300 H420"/>
            <Path d="M-20 550 H420"/>
            <Path d="M170 -20 V870"/>
            <Path d="M330 -20 V870"/>
          </G>
          <G fill="#DCE6DA">
            <Rect x={100} y={200} width={120} height={90} rx={8}/>
            <Rect x={270} y={470} width={90} height={120} rx={8}/>
            <Rect x={30} y={490} width={70} height={80} rx={8}/>
          </G>
        </Svg>
      </View>

      <View style={[styles.content, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>

        {/* Search Bar Floating */}
        <Pressable style={styles.searchBar} onPress={() => router.push('/(patient)/search')}>
          <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="#A8AEC1" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
            <Circle cx={11} cy={11} r={8}/>
            <Path d="m21 21-4.35-4.35"/>
          </Svg>
          <Text style={styles.searchPlaceholder}>Search Doctor or Hospital</Text>
          <View style={styles.searchFilterIcon}>
             <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="#051B54" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
               <Path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6"/>
             </Svg>
          </View>
        </Pressable>

        {/* Map UI Area (Pins) */}
        <View style={styles.mapInteractiveArea}>

          <View style={[styles.pinWrapper, { left: 56, top: 120 }]}>
            <View style={[styles.pinBg, { backgroundColor: '#2C57C4', width: 34, height: 34 }]}>
               <Text style={[styles.pinText, { fontSize: 13 }]}>EK</Text>
            </View>
          </View>

          <View style={[styles.pinWrapper, { left: 150, top: 70 }]}>
            <View style={[styles.pinBg, { backgroundColor: '#093095', width: 44, height: 44 }]}>
               <Text style={[styles.pinText, { fontSize: 16 }]}>WM</Text>
            </View>
            {/* Pulsing dot beneath WM pin */}
            <View style={styles.pulseContainer}>
              <View style={styles.pulseInner} />
            </View>
          </View>

          <View style={[styles.pinWrapper, { right: 44, top: 40 }]}>
             <View style={[styles.pinBg, { backgroundColor: '#2C57C4', width: 34, height: 34 }]}>
               <Text style={[styles.pinText, { fontSize: 13 }]}>AT</Text>
            </View>
          </View>

          <Pressable style={styles.filterButtonFloating}>
            <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="#051B54" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
               <Path d="M12 2v3M12 19v3M2 12h3M19 12h3"/>
               <Circle cx={12} cy={12} r={3}/>
            </Svg>
          </Pressable>

        </View>

        {/* Bottom Cards */}
        <View style={styles.cardsContainer}>
           <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.cardsScrollInner}>
              <Pressable style={styles.doctorCard} onPress={() => router.push('/(patient)/doctor/1')}>

                <LinearGradient colors={['#DDE3F7', '#C7D2F1']} start={{x:0, y:0}} end={{x:0.3, y:1}} style={styles.doctorImageGradient}>
                  <Svg width={40} height={40} viewBox="0 0 24 24" fill="rgba(9,48,149,0.5)">
                    <Circle cx={12} cy={8} r={5}/>
                    <Path d="M3 23c0-5 4-8 9-8s9 3 9 8z"/>
                  </Svg>
                </LinearGradient>

                <View style={styles.doctorCardContent}>
                  <View style={styles.doctorNameRow}>
                    <Text style={styles.doctorName}>Dr. Warner Miller</Text>
                    <View style={styles.doctorRating}>
                      <Svg width={12} height={12} viewBox="0 0 24 24" fill="#E8A81E" stroke="#E8A81E" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                        <Path d="m12 2 3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/>
                      </Svg>
                      <Text style={styles.doctorRatingText}>4.8</Text>
                    </View>
                  </View>
                  <Text style={styles.doctorSpec}>General Physician</Text>

                  <View style={styles.doctorMetaRow}>
                    <Svg width={12} height={12} viewBox="0 0 24 24" fill="none" stroke="#8A8FA3" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                      <Path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/>
                      <Circle cx={12} cy={10} r={3}/>
                    </Svg>
                    <Text style={styles.doctorMetaText} numberOfLines={1}>Vihaa Hospital - Multi-Speciality hospital</Text>
                  </View>

                  <View style={styles.doctorMetaRow}>
                    <Svg width={12} height={12} viewBox="0 0 24 24" fill="none" stroke="#8A8FA3" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                      <Circle cx={12} cy={12} r={10}/>
                      <Path d="M12 6v6l4 2"/>
                    </Svg>
                    <Text style={styles.doctorMetaText}>15 Min · 3.5 Km</Text>
                  </View>

                </View>
              </Pressable>

              <View style={styles.moreCardPlaceholder} />
           </ScrollView>
        </View>

      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#E9EEF6' },
  mapBackground: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
  content: { flex: 1 },
  searchBar: { height: 52, marginHorizontal: 24, marginTop: 16, backgroundColor: '#fff', borderRadius: 15, flexDirection: 'row', alignItems: 'center', paddingLeft: 18, paddingRight: 10, shadowColor: '#051B54', shadowOpacity: 0.08, shadowOffset: { width: 0, height: 8 }, shadowRadius: 20, elevation: 5 },
  searchPlaceholder: { flex: 1, marginLeft: 12, fontSize: 15, color: '#A8AEC1' },
  searchFilterIcon: { width: 34, height: 34, borderRadius: 10, backgroundColor: '#F4F6FA', alignItems: 'center', justifyContent: 'center' },
  mapInteractiveArea: { flex: 1, position: 'relative' },
  pinWrapper: { position: 'absolute', alignItems: 'center', justifyContent: 'center', transform: [{ rotate: '45deg' }] },
  pinBg: { borderRadius: 8, alignItems: 'center', justifyContent: 'center', shadowColor: '#093095', shadowOpacity: 0.3, shadowOffset: { width: 0, height: 6 }, shadowRadius: 10, elevation: 5 },
  pinText: { color: '#fff', fontWeight: '700', transform: [{ rotate: '-45deg' }] },
  pulseContainer: { position: 'absolute', top: 50, left: '50%', marginLeft: -24, width: 48, height: 48, borderRadius: 24, backgroundColor: 'rgba(9,48,149,0.16)', alignItems: 'center', justifyContent: 'center', transform: [{ rotate: '-45deg' }] },
  pulseInner: { width: 14, height: 14, borderRadius: 7, backgroundColor: '#093095', borderWidth: 4, borderColor: '#fff' },
  filterButtonFloating: { position: 'absolute', top: 30, right: 24, width: 48, height: 48, borderRadius: 24, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', shadowColor: '#051B54', shadowOpacity: 0.1, shadowOffset: { width: 0, height: 6 }, shadowRadius: 14, elevation: 5 },
  cardsContainer: { marginBottom: 20 },
  cardsScrollInner: { paddingHorizontal: 24, gap: 16 },
  doctorCard: { width: 300, backgroundColor: '#fff', borderRadius: 24, padding: 14, flexDirection: 'row', gap: 14, shadowColor: '#051B54', shadowOpacity: 0.06, shadowOffset: { width: 0, height: 10 }, shadowRadius: 24, elevation: 4 },
  doctorImageGradient: { width: 84, height: 84, borderRadius: 18, alignItems: 'center', justifyContent: 'center', alignSelf: 'flex-start' },
  doctorCardContent: { flex: 1, justifyContent: 'center' },
  doctorNameRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 2 },
  doctorName: { fontFamily: 'LeagueSpartan_700Bold', fontSize: 16, color: '#051B54' },
  doctorRating: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#FFF9E5', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6 },
  doctorRatingText: { fontSize: 11, fontWeight: '700', color: '#B37D00' },
  doctorSpec: { fontSize: 12.5, color: '#9AA0B4', marginBottom: 10 },
  doctorMetaRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4 },
  doctorMetaText: { fontSize: 11, color: '#8A8FA3', flex: 1 },
  moreCardPlaceholder: { width: 40, backgroundColor: '#fff', borderRadius: 24, opacity: 0.6 },
});
