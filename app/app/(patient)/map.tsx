// Explore / Map — NATIVE (ios/android). Real map via react-native-maps
// (PROVIDER_DEFAULT: Apple Maps on iOS, Google on Android) centred on the
// device's live location from expo-location. Web uses Leaflet in map.web.tsx
// (react-native-maps ships no web build).
//
// Frosted Care: the screen is built from the shared vocabulary — pearl canvas,
// a glass search field, and the clinic list as the ONE primary block on heavy
// glass with hairline row separators. §7 order: header → search → map → notice →
// list. No local card/shadow/colour styles: the map panel and the map's own
// pins/callout are the only hand-styled surfaces, because they live inside
// react-native-maps rather than in the RN layout tree.
//
// HONESTY: the three clinics are DEMO data pinned at fixed offsets from the map
// centre (see resolveNearby) — there is no real clinic source. The notice below
// the map is therefore UNCONDITIONAL; it previously appeared only when location
// was denied, which left the fake clinics undisclosed once GPS was granted.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import MapView, { Callout, Marker, PROVIDER_DEFAULT, type Region } from 'react-native-maps';
import * as Location from 'expo-location';
import Svg, { Path, Circle } from 'react-native-svg';

import { ScreenHeader } from '@/components/ScreenHeader';
import {
  Avatar,
  BodyText,
  CardTitle,
  FrostedCanvas,
  Glass,
  Hairline,
  InkButton,
  Meta,
  SafetyNote,
  SectionLabel,
} from '@/components/frosted';
import { colors, font, radius, serviceTints, sizes, space } from '@/theme/tokens';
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

const DEMO_NOTICE =
  'Demo listings: these three clinics are sample data pinned a short distance from the map centre, not a real clinic directory.';
const LOCATE_NOTICE = ' Allow location access to centre the map on you.';

const Star = ({ size = 12 }: { size?: number }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill={colors.ink}>
    <Path d="M12 2l2.9 6.3 6.9.6-5.2 4.5 1.6 6.7L12 17l-6.2 3.6 1.6-6.7L2.2 8.9l6.9-.6z" />
  </Svg>
);

const DriveIcon = ({ color = '#fff' }: { color?: string }) => (
  <Svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
    <Path d="M3 11l19-9-9 19-2-8-8-2z" />
  </Svg>
);

const SearchIcon = () => (
  <Svg width={17} height={17} viewBox="0 0 24 24" fill="none" stroke={colors.muted} strokeWidth={1.9} strokeLinecap="round">
    <Circle cx={11} cy={11} r={7} />
    <Path d="m20 20-3-3" />
  </Svg>
);

const PlaceIcon = () => (
  <Svg width={13} height={13} viewBox="0 0 24 24" fill="none" stroke={colors.faint} strokeWidth={1.7}>
    <Path d="M12 21s-7-6-7-11a7 7 0 0 1 14 0c0 5-7 11-7 11z" />
    <Circle cx={12} cy={10} r={2.2} />
  </Svg>
);

const ClockIcon = () => (
  <Svg width={13} height={13} viewBox="0 0 24 24" fill="none" stroke={colors.muted} strokeWidth={1.7} strokeLinecap="round">
    <Circle cx={12} cy={12} r={9} />
    <Path d="M12 7v5l3 2" />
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
    <FrostedCanvas style={{ paddingTop: insets.top }}>
      <ScreenHeader title="Explore" />

      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        {/* Live search — glass, which §1 explicitly allows for a search field. */}
        <Glass level="light" radius={radius.pill} style={styles.search}>
          <View style={styles.searchInner}>
            <SearchIcon />
            <TextInput
              style={styles.searchInput}
              value={query}
              onChangeText={setQuery}
              placeholder="Search doctor, specialty or hospital"
              placeholderTextColor={colors.muted}
              returnKeyType="search"
            />
            {query ? (
              <Pressable onPress={() => setQuery('')} accessibilityLabel="Clear search" hitSlop={8}>
                <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke={colors.muted} strokeWidth={2} strokeLinecap="round">
                  <Path d="M18 6 6 18M6 6l12 12" />
                </Svg>
              </Pressable>
            ) : null}
          </View>
        </Glass>

        {/* Real map. Opaque content, so it is a clipped panel rather than glass. */}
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
                <View style={[styles.pin, { backgroundColor: c.tone === 'primary' ? colors.ink : colors.primaryMid }]}>
                  <Text style={styles.pinText}>{c.initials}</Text>
                </View>
                <Callout tooltip onPress={() => openDoctor(c.doctorId)}>
                  {/* Rendered by the map layer, not the RN tree — it needs its
                      own opaque plate, so it cannot be a blurred <Glass>. */}
                  <View style={styles.callout}>
                    <View style={styles.calloutHead}>
                      <View style={styles.calloutAvatar}>
                        <Text style={styles.calloutAvatarText}>{c.initials}</Text>
                      </View>
                      <View style={styles.calloutInfo}>
                        <BodyText medium numberOfLines={1}>{c.name}</BodyText>
                        <Meta numberOfLines={1}>{c.spec}</Meta>
                      </View>
                    </View>
                    <View style={styles.calloutMeta}>
                      <Meta style={styles.calloutRating}>★ {c.rating}</Meta>
                      <Meta>{c.eta} · {c.distance}</Meta>
                    </View>
                    <Meta style={styles.calloutCta}>Tap to view profile ›</Meta>
                  </View>
                </Callout>
              </Marker>
            ))}
          </MapView>
          <Pressable
            style={styles.recenterBtn}
            onPress={() => void locate()}
            accessibilityRole="button"
            accessibilityLabel="Recentre on my location">
            <Glass level="light" radius={sizes.hit / 2} style={styles.recenterGlass}>
              <View style={styles.recenterInner}>
                <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={colors.ink} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                  <Circle cx={12} cy={12} r={3} />
                  <Path d="M12 2v3M12 19v3M2 12h3M19 12h3" />
                </Svg>
              </View>
            </Glass>
          </Pressable>
        </View>

        {/* Unconditional: the clinics are demo data whether or not GPS worked. */}
        <SafetyNote style={styles.notice}>
          {located ? DEMO_NOTICE : DEMO_NOTICE + LOCATE_NOTICE}
        </SafetyNote>

        <SectionLabel style={styles.listLabel}>
          {query ? `Results (${filtered.length})` : 'Nearby clinics'}
        </SectionLabel>

        {filtered.length === 0 ? (
          <BodyText style={styles.empty}>No doctors match “{query}”.</BodyText>
        ) : (
          <Glass level="heavy" padding={space.glass}>
            {filtered.map((c, i) => (
              <View key={c.doctorId}>
                {i > 0 ? <Hairline soft style={styles.rowRule} /> : null}
                <View style={styles.row}>
                  <Pressable
                    style={({ pressed }) => [styles.rowMain, pressed ? styles.rowPressed : null]}
                    onPress={() => openDoctor(c.doctorId)}
                    accessibilityRole="button"
                    accessibilityLabel={`${c.name}, ${c.spec}`}>
                    <Avatar initials={c.initials} size={50} />
                    <View style={styles.rowInfo}>
                      <View style={styles.rowHead}>
                        <CardTitle small style={styles.rowName} numberOfLines={1}>{c.name}</CardTitle>
                        <View style={styles.rating}>
                          <Star />
                          <Meta style={styles.ratingText}>{c.rating}</Meta>
                        </View>
                      </View>
                      <Meta style={styles.rowSpec}>{c.spec}</Meta>
                      <View style={styles.metaRow}>
                        <PlaceIcon />
                        <Meta style={styles.metaText} numberOfLines={1}>{c.hospital}</Meta>
                      </View>
                      <View style={styles.metaRow}>
                        <ClockIcon />
                        <Meta style={styles.metaText}>{c.eta} · {c.distance}</Meta>
                      </View>
                    </View>
                  </Pressable>
                  <InkButton
                    label="Drive"
                    icon={<DriveIcon />}
                    onPress={() => drive(c)}
                    accessibilityLabel={`Directions to ${c.name}`}
                    style={styles.driveBtn}
                  />
                </View>
              </View>
            ))}
          </Glass>
        )}
      </ScrollView>
    </FrostedCanvas>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingHorizontal: sizes.screenHPad, paddingTop: space.label, paddingBottom: space.major },

  search: { marginBottom: space.row },
  searchInner: { height: 50, flexDirection: 'row', alignItems: 'center', gap: 11, paddingHorizontal: 20 },
  searchInput: { flex: 1, fontFamily: font.body, fontSize: 15, color: colors.ink, paddingVertical: 0 },

  // Opaque map tiles, so a rim + radius stands in for the glass treatment.
  mapPanel: {
    height: MAP_HEIGHT,
    borderRadius: radius.glass,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.rim,
    backgroundColor: colors.bgDeep,
    marginBottom: space.row,
  },
  recenterBtn: { position: 'absolute', right: 14, bottom: 14 },
  recenterGlass: { width: sizes.hit, height: sizes.hit },
  recenterInner: { width: sizes.hit - 2, height: sizes.hit - 2, alignItems: 'center', justifyContent: 'center' },

  notice: { marginBottom: space.section },
  listLabel: { marginBottom: space.labelWide },
  empty: { color: colors.body },

  // Map-internal chrome: pins and the callout plate are drawn by the map layer.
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
    shadowColor: colors.ink,
    shadowOpacity: 0.4,
    shadowOffset: { width: 0, height: 6 },
    shadowRadius: 10,
    elevation: 6,
  },
  pinText: { transform: [{ rotate: '-45deg' }], color: '#fff', fontFamily: font.heading, fontSize: 12 },

  callout: {
    width: 214,
    padding: 12,
    borderRadius: radius.tile,
    borderWidth: 1,
    borderColor: colors.rim,
    backgroundColor: colors.rimBright,
  },
  calloutHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  calloutAvatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: serviceTints.doctors.tile[0],
    alignItems: 'center',
    justifyContent: 'center',
  },
  calloutAvatarText: { fontFamily: font.heading, fontSize: 14, color: serviceTints.doctors.label },
  calloutInfo: { flex: 1, minWidth: 0 },
  calloutMeta: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 8 },
  calloutRating: { color: colors.ink },
  calloutCta: { color: colors.accentInk, marginTop: 8 },

  row: { paddingVertical: space.row },
  rowRule: { marginHorizontal: -space.glass },
  rowMain: { flexDirection: 'row', gap: 13 },
  rowPressed: { opacity: 0.75 },
  rowInfo: { flex: 1, minWidth: 0 },
  rowHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  rowName: { flex: 1 },
  rating: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  ratingText: { color: colors.ink },
  rowSpec: { marginTop: 4 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 4 },
  metaText: { flex: 1, fontSize: 12 },

  driveBtn: { marginTop: 12 },
});
