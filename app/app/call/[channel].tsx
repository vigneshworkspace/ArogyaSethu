import React from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams } from 'expo-router';
import Svg, { Path, Circle, Rect } from 'react-native-svg';
import { LinearGradient } from 'expo-linear-gradient';

export default function VideoCallScreen() {
  const insets = useSafeAreaInsets();
  const { channel } = useLocalSearchParams();

  return (
    <View style={styles.container}>

      {/* Background Gradient */}
      <LinearGradient colors={['#20305e', '#0A1330']} start={{x: 0.5, y: 0}} end={{x: 0.5, y: 1}} style={styles.backgroundGradient} />

      {/* Center Avatar */}
      <View style={styles.centerAvatarContainer}>
        <LinearGradient colors={['#2C57C4', '#093095']} start={{x:0, y:0}} end={{x:0.3, y:1}} style={styles.centerAvatarBadge}>
          <Text style={styles.centerAvatarText}>AB</Text>
        </LinearGradient>
      </View>

      {/* SafeArea Content */}
      <View style={[styles.content, { paddingTop: insets.top, paddingBottom: Math.max(40, insets.bottom) }]}>

        <View style={styles.statusPillWrapper}>
          <View style={styles.statusPill}>
            <Text style={styles.statusText}>● 12:48 · Connected</Text>
          </View>
        </View>

        <View style={styles.infoWrapper}>
          <Text style={styles.calleeName}>Dr. Alexander Bennett</Text>
          <Text style={styles.calleeSub}>Internal Medicine · Video consult</Text>
        </View>

        {/* Self Camera Box */}
        <View style={styles.selfCamBox}>
          <LinearGradient colors={['#3A4A78', '#1A2547']} start={{x:0, y:0}} end={{x:0.3, y:1}} style={styles.selfCamGradient}>
            <View style={styles.selfCamIconWrapper}>
              <Svg width={60} height={60} viewBox="0 0 24 24" fill="rgba(255,255,255,.5)">
                <Circle cx={12} cy={9} r={4}/>
                <Path d="M4 22c0-4.5 3.5-7 8-7s8 2.5 8 7z"/>
              </Svg>
            </View>
          </LinearGradient>
        </View>

        {/* Controls */}
        <View style={styles.controlsRow}>
          <Pressable style={styles.controlBtnSecondary} onPress={() => {}}>
             <Svg width={24} height={24} viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
               <Rect x={9} y={2} width={6} height={12} rx={3}/>
               <Path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>
             </Svg>
          </Pressable>
          <Pressable style={styles.controlBtnPrimary} onPress={() => {}}>
             <Svg width={30} height={30} viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round">
               <Path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2 4.2 2 2 0 0 1 4 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.2-1.2a2 2 0 0 1 2.1-.5c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z" transform="rotate(135 12 12)"/>
             </Svg>
          </Pressable>
          <Pressable style={styles.controlBtnSecondary} onPress={() => {}}>
             <Svg width={24} height={24} viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
               <Path d="M23 7l-7 5 7 5zM1 5h15a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H1z"/>
             </Svg>
          </Pressable>
        </View>

      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0A1330' },
  backgroundGradient: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
  centerAvatarContainer: { position: 'absolute', top: '44%', left: '50%', transform: [{ translateX: -60 }, { translateY: -60 }], zIndex: 1 },
  centerAvatarBadge: { width: 120, height: 120, borderRadius: 60, alignItems: 'center', justifyContent: 'center', shadowColor: '#000', shadowOpacity: 0.6, shadowOffset: { width: 0, height: 24 }, shadowRadius: 60, elevation: 10 },
  centerAvatarText: { fontFamily: 'LeagueSpartan_800ExtraBold', fontSize: 44, color: 'rgba(255,255,255,.92)' },
  content: { flex: 1, position: 'relative', zIndex: 2 },
  statusPillWrapper: { alignItems: 'center', paddingTop: 14 },
  statusPill: { backgroundColor: 'rgba(255,255,255,.14)', paddingVertical: 6, paddingHorizontal: 14, borderRadius: 999 },
  statusText: { color: '#fff', fontSize: 12.5, fontWeight: '600' },
  infoWrapper: { flex: 1, justifyContent: 'flex-end', alignItems: 'center', paddingBottom: 20 },
  calleeName: { fontFamily: 'LeagueSpartan_700Bold', fontSize: 22, color: '#fff', marginBottom: 4, textAlign: 'center' },
  calleeSub: { fontSize: 13, color: 'rgba(255,255,255,.7)', textAlign: 'center' },
  selfCamBox: { position: 'absolute', top: 82, right: 20, width: 96, height: 132, borderRadius: 18, overflow: 'hidden', borderWidth: 2, borderColor: 'rgba(255,255,255,.25)', zIndex: 3, shadowColor: '#000', shadowOpacity: 0.6, shadowOffset: { width: 0, height: 16 }, shadowRadius: 30, elevation: 8 },
  selfCamGradient: { flex: 1, alignItems: 'center', justifyContent: 'flex-end' },
  selfCamIconWrapper: { paddingBottom: 0 },
  controlsRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 18, paddingHorizontal: 34 },
  controlBtnSecondary: { width: 60, height: 60, borderRadius: 30, backgroundColor: 'rgba(255,255,255,.16)', alignItems: 'center', justifyContent: 'center' },
  controlBtnPrimary: { width: 76, height: 76, borderRadius: 38, backgroundColor: '#E5484D', alignItems: 'center', justifyContent: 'center', shadowColor: '#E5484D', shadowOpacity: 0.7, shadowOffset: { width: 0, height: 16 }, shadowRadius: 34, elevation: 8 },
});
