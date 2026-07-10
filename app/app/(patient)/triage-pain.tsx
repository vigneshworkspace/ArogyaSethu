import React from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import Svg, { Path, Circle, Rect, G } from 'react-native-svg';
import { LinearGradient } from 'expo-linear-gradient';
import { painLevels } from '../../src/data/patient-mock-screens';

export default function TriagePainScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();

  return (
    <View style={styles.container}>

      {/* Background Body Outline */}
      <View style={styles.bodyBackground}>
        <Svg viewBox="0 0 390 844" width="100%" height="100%" preserveAspectRatio="xMidYMid meet">
          <G fill="rgba(255,255,255,.16)" stroke="rgba(255,255,255,.5)" strokeWidth={2.5} strokeLinejoin="round">
            <Circle cx={185} cy={150} r={40}/>
            <Rect x={173} y={186} width={24} height={26} rx={9}/>
            <Rect x={128} y={205} width={115} height={188} rx={52}/>
            <Rect x={96} y={218} width={26} height={178} rx={13} transform="rotate(7 109 225)"/>
            <Rect x={250} y={218} width={26} height={178} rx={13} transform="rotate(-7 263 225)"/>
            <Rect x={150} y={378} width={30} height={215} rx={15} transform="rotate(3 165 385)"/>
            <Rect x={192} y={378} width={30} height={215} rx={15} transform="rotate(-3 207 385)"/>
          </G>
        </Svg>
        <LinearGradient
          colors={['rgba(30,107,255,0)', '#1E6BFF']}
          start={{x: 0.5, y: 0.45}}
          end={{x: 0.5, y: 0.65}}
          style={styles.gradientOverlay}
        />
      </View>

      <View style={[styles.content, { paddingTop: insets.top }]}>

        {/* Top Area */}
        <View style={styles.topArea}>
          <Pressable style={styles.backButton} onPress={() => router.back()}>
            <Svg width={22} height={22} viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
              <Path d="M19 12H5M12 19l-7-7 7-7"/>
            </Svg>
          </Pressable>
          <Text style={styles.heading}>Pain{'\n'}Area</Text>
        </View>

        {/* Target Marker */}
        <View style={styles.targetMarker}>
           <View style={styles.targetDot} />
        </View>

        {/* Bottom Sheet */}
        <View style={styles.sheet}>
          <Text style={styles.sheetHeading}>Pain Amount</Text>

          <View style={styles.painLevelsRow}>
            {painLevels.map((p: any, i: number) => (
              <View key={i} style={[styles.painLevelWrapper, { zIndex: p.z }]}>
                 {p.active && <View style={styles.painActiveTick} />}
                 <View style={[styles.painBadge, { backgroundColor: p.bg, borderColor: p.line, transform: [{ scale: p.scale }] }]}>
                   <Text style={[styles.painBadgeText, { color: p.fg }]}>{p.n}</Text>
                 </View>
              </View>
            ))}
          </View>

          <View style={styles.sheetBottomRow}>
            <View>
              <Text style={styles.mildText}>Mild level</Text>
              <Text style={styles.painAmountCaption}>pain amount</Text>
            </View>
            <Pressable style={styles.nextButton} onPress={() => {}}>
              <Svg width={26} height={26} viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                <Path d="M5 12h14M13 6l6 6-6 6"/>
              </Svg>
            </Pressable>
          </View>

        </View>

      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#1E6BFF' },
  bodyBackground: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, overflow: 'hidden' },
  gradientOverlay: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
  content: { flex: 1 },
  topArea: { paddingHorizontal: 30, paddingTop: 12 },
  backButton: { width: 52, height: 52, borderRadius: 26, backgroundColor: 'rgba(255,255,255,.18)', alignItems: 'center', justifyContent: 'center' },
  heading: { fontFamily: 'LeagueSpartan_800ExtraBold', fontSize: 52, color: '#fff', lineHeight: 50, marginTop: 22, letterSpacing: -0.5 },
  targetMarker: { position: 'absolute', right: 36, top: 238, width: 130, height: 130, borderRadius: 65, backgroundColor: 'rgba(255,255,255,0.2)', borderWidth: 3, borderColor: 'rgba(255,255,255,.85)', alignItems: 'center', justifyContent: 'center', shadowColor: '#000', shadowOpacity: 0.35, shadowOffset: { width: 0, height: 10 }, shadowRadius: 30, elevation: 10 },
  targetDot: { width: 20, height: 20, borderRadius: 10, backgroundColor: '#fff', borderWidth: 5, borderColor: 'rgba(255,255,255,.45)' },
  sheet: { marginTop: 'auto', backgroundColor: '#C8D3F0', borderTopLeftRadius: 36, borderTopRightRadius: 36, borderBottomLeftRadius: 46, borderBottomRightRadius: 46, padding: 26, paddingBottom: 30, minHeight: 340 },
  sheetHeading: { fontFamily: 'LeagueSpartan_800ExtraBold', fontSize: 40, color: '#0A0A0A', marginBottom: 22, letterSpacing: -0.4 },
  painLevelsRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 30 },
  painLevelWrapper: { flex: 1, alignItems: 'center', position: 'relative' },
  painActiveTick: { position: 'absolute', bottom: '100%', left: '50%', marginLeft: -1, width: 2, height: 34, backgroundColor: '#0A0A0A' },
  painBadge: { width: '100%', height: 78, borderRadius: 39, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, shadowColor: '#000', shadowOpacity: 0.35, shadowOffset: { width: 0, height: 8 }, shadowRadius: 18, elevation: 5 },
  painBadgeText: { fontFamily: 'LeagueSpartan_700Bold', fontSize: 19 },
  sheetBottomRow: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' },
  mildText: { fontFamily: 'LeagueSpartan_700Bold', fontSize: 20, color: '#0A0A0A' },
  painAmountCaption: { fontSize: 13, color: '#54607A' },
  nextButton: { width: 70, height: 70, borderRadius: 35, backgroundColor: '#0A0A0A', alignItems: 'center', justifyContent: 'center', shadowColor: '#000', shadowOpacity: 0.5, shadowOffset: { width: 0, height: 14 }, shadowRadius: 28, elevation: 8 },
});
