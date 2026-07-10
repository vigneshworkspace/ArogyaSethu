import React from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import Svg, { Path } from 'react-native-svg';
import { uploadedDocs } from '../../src/data/patient-mock-screens';

export default function ReportsUploadedScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();

  return (
    <View style={[styles.container, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
      {/* Background Ghost Text */}
      <View style={styles.ghostTextContainer}>
        <Text style={styles.ghostText}>Upload Document</Text>
      </View>

      {/* Bottom Sheet */}
      <View style={styles.sheet}>
        <View style={styles.grabber} />

        <View style={styles.successBadge}>
          <Svg width={40} height={40} viewBox="0 0 24 24" fill="none" stroke="#0A0A0A" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round">
            <Path d="m20 6-11 11-5-5"/>
          </Svg>
        </View>

        <Text style={styles.title}>Uploaded</Text>
        <Text style={styles.caption}>Your documents were successfully uploaded</Text>

        <View style={styles.docsRow}>
          {uploadedDocs.map((doc, i) => (
            <View key={i} style={styles.docCard}>
              <View style={styles.docImagePlaceholder} />
              <View style={styles.docFooter}>
                <Text style={styles.docLabel}>{doc.label}</Text>
                <View style={styles.docAction}>
                  <Svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
                    <Path d="M7 17 17 7M9 7h8v8"/>
                  </Svg>
                </View>
              </View>
            </View>
          ))}
        </View>

        <Pressable style={styles.confirmButton} onPress={() => router.back()}>
          <Text style={styles.confirmButtonText}>Confirm</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#1E6BFF' },
  ghostTextContainer: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  ghostText: { fontFamily: 'LeagueSpartan_800ExtraBold', fontSize: 34, color: '#fff', opacity: 0.4 },
  sheet: { backgroundColor: '#fff', borderTopLeftRadius: 38, borderTopRightRadius: 38, borderBottomLeftRadius: 46, borderBottomRightRadius: 46, paddingHorizontal: 26, paddingBottom: 30, paddingTop: 14 },
  grabber: { width: 44, height: 5, backgroundColor: '#DADDE3', borderRadius: 3, alignSelf: 'center', marginBottom: 26 },
  successBadge: { width: 92, height: 92, borderRadius: 46, backgroundColor: '#C6F24E', alignItems: 'center', justifyContent: 'center', alignSelf: 'center', marginBottom: 20 },
  title: { fontFamily: 'LeagueSpartan_800ExtraBold', fontSize: 44, color: '#0A0A0A', textAlign: 'center', marginBottom: 8 },
  caption: { fontSize: 14, color: '#5B6070', textAlign: 'center', marginBottom: 30 },
  docsRow: { flexDirection: 'row', gap: 14, marginBottom: 30 },
  docCard: { flex: 1, backgroundColor: '#F3F4F6', borderRadius: 22, padding: 12 },
  docImagePlaceholder: { height: 150, backgroundColor: '#fff', borderRadius: 14, marginBottom: 14 },
  docFooter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  docLabel: { fontFamily: 'LeagueSpartan_700Bold', fontSize: 18, color: '#0A0A0A', flex: 1, marginRight: 8 },
  docAction: { width: 30, height: 30, borderRadius: 15, backgroundColor: '#0A0A0A', alignItems: 'center', justifyContent: 'center' },
  confirmButton: { height: 60, borderRadius: 999, backgroundColor: '#0A0A0A', alignItems: 'center', justifyContent: 'center' },
  confirmButtonText: { color: '#fff', fontSize: 16, fontWeight: '600' },
});
