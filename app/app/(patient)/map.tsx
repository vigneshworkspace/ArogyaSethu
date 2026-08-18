// Explore / Map — NATIVE (ios/android). Real map via react-native-maps
// (PROVIDER_DEFAULT: Apple Maps on iOS, Google on Android) centred on the
// device's live location from expo-location. Web uses Leaflet in map.web.tsx
// (react-native-maps ships no web build).
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import MapView, { Callout, Marker, PROVIDER_DEFAULT, type Region } from 'react-native-maps';
import * as Location from 'expo-location';
import Svg, { Path, Circle } from 'react-native-svg';
import { LinearGradient } from 'expo-linear-gradient';

import { ScreenHeader } from '@/components/ScreenHeader';
import { colors, font, gradients } from '@/theme/tokens';
import {
  DEFAULT_CENTER,
  clinicMatches,
  directionsUrl,
  resolveNearby,
  type LatLng,
  type ResolvedClinic,
} from '@/data/patient-more';

const MAP_HEIGHT = 320;
const DELTA = 0.035; // ~4 km viewport
const EDGE = { top: 60, right: 60, bottom: 60, left: 60 };

const Star = ({ size = 12 }: { size?: number }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill={colors.primary}>
    <Path d="M12 2l2.9 6.3 6.9.6-5.2 4.5 1.6 6.7L12 17l-6.2 3.6 1.6-6.7L2.2 8.9l6.9-.6z" />
  </Svg>
);

const DriveIcon = ({ color = '#fff' }: { color?: string }) => (
  <Svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
    <Path d="M3 11l19-9-9 19-2-8-8-2z" />
  </Svg>
);

function regionFor(c: LatLng): Region {
  return { latitude: c.lat, longitude: c.lng, latitudeDelta: DELTA, longitudeDelta: DELTA };
}

export default function ExploreMapScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();

  const [center, setCenter] = useState<LatLng>(DEFAULT_CENTER);
  const [located, setLocated] = useState(false);
  const [mapReady, setMapReady] = useState(false);
  const [query, setQuery] = useState('');
  const mapRef = useRef<MapView | null>(null);

  const openDoctor = (id: number) => router.push(`/(patient)/doctor/${id}`);
  const clinics = useMemo<ResolvedClinic[]>(() => resolveNearby(center), [center]);
  const filtered = useMemo(() => clinics.filter((c) => clinicMatches(c, query)), [clinics, query]);
  const origin = located ? center : null;

  const drive = (c: ResolvedClinic) =>
    void Linking.openURL(directionsUrl({ lat: c.lat, lng: c.lng }, origin));

  const locate = async () => {
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        setLocated(false);
        return;
      }
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      setCenter({ lat: pos.coords.latitude, lng: pos.coords.longitude });
      setLocated(true);
    } catch {
      setLocated(false);
    }
  };

  useEffect(() => {
    void locate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Auto-zoom to fit the visible clinics (and the user) whenever the set changes.
  useEffect(() => {
    if (!mapReady || !mapRef.current) return;
    const pts = filtered.map((c) => ({ latitude: c.lat, longitude: c.lng }));
    if (located) pts.push({ latitude: center.lat, longitude: center.lng });
    if (pts.length >= 2) {
      mapRef.current.fitToCoordinates(pts, { edgePadding: EDGE, animated: true });
    } else if (pts.length === 1) {
      mapRef.current.animateToRegion({ ...pts[0], latitudeDelta: 0.02, longitudeDelta: 0.02 }, 500);
    } else {
      mapRef.current.animateToRegion(regionFor(center), 500);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filtered, located, center, mapReady]);

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <ScreenHeader title="Explore" />

      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        {/* Live search */}
        <View style={styles.searchBar}>
          <Svg width={19} height={19} viewBox="0 0 24 24" fill="none" stroke={colors.primary} strokeWidth={2} strokeLinecap="round">
            <Circle cx={11} cy={11} r={7} />
            <Path d="m20 20-3-3" />
          </Svg>
          <TextInput
            style={styles.searchInput}
            value={query}
            onChangeText={setQuery}
            placeholder="Search doctor, specialty or hospital"
            placeholderTextColor="#A8AEC1"
            returnKeyType="search"
          />
          {query ? (
            <Pressable onPress={() => setQuery('')} accessibilityLabel="Clear search" hitSlop={8}>
              <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="#A8AEC1" strokeWidth={2} strokeLinecap="round">
                <Path d="M18 6 6 18M6 6l12 12" />
              </Svg>
            </Pressable>
          ) : null}
        </View>

        {/* Real map */}
        <View style={styles.mapPanel}>
          <MapView
            ref={mapRef}
            provider={PROVIDER_DEFAULT}
            style={StyleSheet.absoluteFill}
            initialRegion={regionFor(center)}
            onMapReady={() => setMapReady(true)}
            showsUserLocation={located}
            showsMyLocationButton={false}
            toolbarEnabled={false}>
            {filtered.map((c) => (
              <Marker
                key={c.doctorId}
                coordinate={{ latitude: c.lat, longitude: c.lng }}
                anchor={{ x: 0.5, y: 1 }}
                onCalloutPress={() => openDoctor(c.doctorId)}>
                <View style={[styles.pin, { backgroundColor: c.tone === 'primary' ? colors.primary : colors.primaryMid }]}>
                  <Text style={styles.pinText}>{c.initials}</Text>
                </View>
                <Callout tooltip onPress={() => openDoctor(c.doctorId)}>
                  <View style={styles.callout}>
                    <View style={styles.calloutHead}>
                      <View style={styles.calloutAvatar}>
                        <Text style={styles.calloutAvatarText}>{c.initials}</Text>
                      </View>
                      <View style={styles.calloutInfo}>
                        <Text style={styles.calloutName} numberOfLines={1}>{c.name}</Text>
                        <Text style={styles.calloutSpec} numberOfLines={1}>{c.spec}</Text>
                      </View>
                    </View>
                    <View style={styles.calloutMeta}>
                      <Text style={styles.calloutRating}>★ {c.rating}</Text>
                      <Text style={styles.calloutDist}>{c.eta} · {c.distance}</Text>
                    </View>
                    <Text style={styles.calloutCta}>Tap to view profile ›</Text>
                  </View>
                </Callout>
              </Marker>
            ))}
          </MapView>
          <Pressable style={styles.recenterBtn} onPress={() => void locate()} accessibilityLabel="Recentre on my location">
            <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={colors.primary} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
              <Circle cx={12} cy={12} r={3} />
              <Path d="M12 2v3M12 19v3M2 12h3M19 12h3" />
            </Svg>
          </Pressable>
        </View>

        {!located ? (
          <Text style={styles.locHint}>Showing a demo area — allow location to see clinics near you.</Text>
        ) : null}

        <Text style={styles.sectionTitle}>
          {query ? `Results (${filtered.length})` : 'Nearby Clinics'}
        </Text>

        {filtered.length === 0 ? (
          <Text style={styles.empty}>No doctors match “{query}”.</Text>
        ) : null}

        {filtered.map((c) => (
          <View key={c.doctorId} style={styles.clinicCard}>
            <Pressable style={styles.clinicMain} onPress={() => openDoctor(c.doctorId)} accessibilityRole="button">
              <LinearGradient colors={gradients.patientBadge} start={{ x: 0, y: 0 }} end={{ x: 0.3, y: 1 }} style={styles.clinicAvatar}>
                <Text style={styles.clinicAvatarText}>{c.initials}</Text>
              </LinearGradient>
              <View style={styles.clinicInfo}>
                <View style={styles.clinicHeadRow}>
                  <Text style={styles.clinicName} numberOfLines={1}>{c.name}</Text>
                  <View style={styles.clinicRating}>
                    <Star />
                    <Text style={styles.clinicRatingText}>{c.rating}</Text>
                  </View>
                </View>
                <Text style={styles.clinicSpec}>{c.spec}</Text>
                <View style={styles.clinicMetaRow}>
                  <Svg width={13} height={13} viewBox="0 0 24 24" fill="none" stroke={colors.faint} strokeWidth={1.7}>
                    <Path d="M12 21s-7-6-7-11a7 7 0 0 1 14 0c0 5-7 11-7 11z" />
                    <Circle cx={12} cy={10} r={2.2} />
                  </Svg>
                  <Text style={styles.clinicHospital} numberOfLines={1}>{c.hospital}</Text>
                </View>
                <View style={styles.clinicMetaRow}>
                  <Svg width={13} height={13} viewBox="0 0 24 24" fill="none" stroke={colors.muted} strokeWidth={1.7} strokeLinecap="round">
                    <Circle cx={12} cy={12} r={9} />
                    <Path d="M12 7v5l3 2" />
                  </Svg>
                  <Text style={styles.clinicDistance}>{c.eta} · {c.distance}</Text>
                </View>
              </View>
            </Pressable>
            <Pressable style={styles.driveBtn} onPress={() => drive(c)} accessibilityLabel={`Directions to ${c.name}`}>
              <DriveIcon />
              <Text style={styles.driveBtnText}>Drive</Text>
            </Pressable>
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

const CARD_SHADOW = { shadowColor: colors.ink, shadowOpacity: 0.12, shadowOffset: { width: 0, height: 14 }, shadowRadius: 30, elevation: 5 };

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  scroll: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 40 },

  searchBar: { height: 52, backgroundColor: colors.surface, borderRadius: 15, flexDirection: 'row', alignItems: 'center', gap: 11, paddingHorizontal: 16, marginBottom: 16, ...CARD_SHADOW, shadowOpacity: 0.1 },
  searchInput: { flex: 1, fontSize: 14, color: colors.ink, paddingVertical: 0 },

  mapPanel: { height: MAP_HEIGHT, borderRadius: 24, overflow: 'hidden', marginBottom: 16, backgroundColor: '#EAEFF5', ...CARD_SHADOW },
  recenterBtn: { position: 'absolute', right: 14, bottom: 14, width: 44, height: 44, borderRadius: 22, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center', ...CARD_SHADOW, shadowOpacity: 0.18 },
  locHint: { fontSize: 12.5, color: colors.muted, marginBottom: 16, marginTop: -2 },

  pin: {
    width: 40,
    height: 40,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderBottomRightRadius: 20,
    borderBottomLeftRadius: 5,
    transform: [{ rotate: '45deg' }],
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: colors.primary,
    shadowOpacity: 0.5,
    shadowOffset: { width: 0, height: 6 },
    shadowRadius: 10,
    elevation: 6,
  },
  pinText: { transform: [{ rotate: '-45deg' }], color: '#fff', fontFamily: font.headingXl, fontSize: 12 },

  callout: { width: 214, padding: 4 },
  calloutHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  calloutAvatar: { width: 42, height: 42, borderRadius: 12, backgroundColor: '#E7ECFB', alignItems: 'center', justifyContent: 'center' },
  calloutAvatarText: { color: colors.primary, fontWeight: '800', fontSize: 15 },
  calloutInfo: { flex: 1, minWidth: 0 },
  calloutName: { fontWeight: '800', color: '#051B54', fontSize: 14 },
  calloutSpec: { color: '#5B6070', fontSize: 12, marginTop: 1 },
  calloutMeta: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 8 },
  calloutRating: { color: colors.primary, fontWeight: '700', fontSize: 12 },
  calloutDist: { color: '#5B6070', fontSize: 12 },
  calloutCta: { color: colors.primary, fontWeight: '700', fontSize: 12, marginTop: 8 },

  sectionTitle: { fontFamily: font.heading, fontSize: 18, color: colors.ink, marginBottom: 14 },
  empty: { fontSize: 13.5, color: colors.muted, marginBottom: 14 },

  clinicCard: { backgroundColor: colors.surface, borderRadius: 20, padding: 14, marginBottom: 14, ...CARD_SHADOW, shadowOpacity: 0.1 },
  clinicMain: { flexDirection: 'row', gap: 14 },
  clinicAvatar: { width: 64, height: 64, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  clinicAvatarText: { fontFamily: font.headingXl, fontSize: 22, color: colors.primary },
  clinicInfo: { flex: 1, minWidth: 0 },
  clinicHeadRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  clinicName: { flex: 1, fontFamily: font.heading, fontSize: 16, color: colors.ink },
  clinicRating: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  clinicRatingText: { fontSize: 12.5, fontWeight: '700', color: colors.ink },
  clinicSpec: { fontSize: 12.5, color: '#5B6070', marginTop: 4, marginBottom: 6 },
  clinicMetaRow: { flexDirection: 'row', alignItems: 'center', gap: 7, marginBottom: 4 },
  clinicHospital: { flex: 1, fontSize: 11.5, color: '#5B6070' },
  clinicDistance: { fontSize: 11.5, color: colors.muted },

  driveBtn: { marginTop: 12, height: 42, borderRadius: 12, backgroundColor: colors.primary, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  driveBtnText: { color: '#fff', fontSize: 13.5, fontWeight: '700' },
});
