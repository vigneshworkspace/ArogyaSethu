// Explore / Map — WEB. Real slippy map via Leaflet + OpenStreetMap tiles (no
// API key) centred on the user's live browser geolocation. Demo clinics are
// pinned at small offsets from the centre (see resolveNearby) so they always
// land nearby. react-native-maps has no web build, hence this platform split;
// the native map lives in map.tsx.
//
// NOTE: expo-router statically renders every route in Node, where `window` is
// undefined — and Leaflet touches `window` at import time. So Leaflet's JS is
// dynamically imported inside a browser-only effect (never at module top). The
// CSS import is SSR-safe (same as the app's global.css) and stays up top.
import 'leaflet/dist/leaflet.css';
import type * as L from 'leaflet';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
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

type Leaflet = typeof import('leaflet');

const MAP_HEIGHT = 320;
const TILE_URL = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';

const Star = ({ size = 12 }: { size?: number }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill={colors.primary}>
    <Path d="M12 2l2.9 6.3 6.9.6-5.2 4.5 1.6 6.7L12 17l-6.2 3.6 1.6-6.7L2.2 8.9l6.9-.6z" />
  </Svg>
);

function clinicIcon(lf: Leaflet, initials: string, tone: 'primary' | 'mid'): L.DivIcon {
  const bg = tone === 'primary' ? colors.primary : colors.primaryMid;
  return lf.divIcon({
    className: '',
    iconSize: [38, 38],
    iconAnchor: [19, 36],
    popupAnchor: [0, -34],
    html: `<div style="width:36px;height:36px;background:${bg};border-radius:18px 18px 18px 4px;transform:rotate(45deg);box-shadow:0 6px 12px rgba(9,48,149,.5);display:flex;align-items:center;justify-content:center;"><span style="transform:rotate(-45deg);color:#fff;font-weight:800;font-size:12px;font-family:sans-serif;letter-spacing:.5px;">${initials}</span></div>`,
  });
}

function userIcon(lf: Leaflet): L.DivIcon {
  return lf.divIcon({
    className: '',
    iconSize: [22, 22],
    iconAnchor: [11, 11],
    html: `<div style="width:20px;height:20px;border-radius:50%;background:${colors.primary};border:4px solid #fff;box-shadow:0 0 0 7px rgba(9,48,149,.18);"></div>`,
  });
}

// Custom doctor popup card (raw HTML — Leaflet popups take an HTML string).
// Buttons carry their action in data-* so the shared popupopen handler can wire
// them without per-marker closures.
function popupHtml(c: ResolvedClinic, url: string): string {
  return `<div style="width:216px;font-family:sans-serif;">
    <div style="display:flex;gap:10px;align-items:center;">
      <div style="width:44px;height:44px;border-radius:12px;background:#E7ECFB;display:flex;align-items:center;justify-content:center;color:${colors.primary};font-weight:800;font-size:16px;flex:none;">${c.initials}</div>
      <div style="min-width:0;">
        <div style="font-weight:800;color:#051B54;font-size:14px;line-height:1.2;">${c.name}</div>
        <div style="color:#5B6070;font-size:12px;margin-top:2px;">${c.spec}</div>
      </div>
    </div>
    <div style="display:flex;justify-content:space-between;margin-top:9px;color:#5B6070;font-size:12px;">
      <span style="color:${colors.primary};font-weight:700;">★ ${c.rating}</span>
      <span>${c.eta} · ${c.distance}</span>
    </div>
    <div style="display:flex;gap:8px;margin-top:11px;">
      <button class="rx-view" data-doc="${c.doctorId}" style="flex:1;background:${colors.primary};color:#fff;border:none;border-radius:10px;padding:9px 0;font-weight:700;font-size:12.5px;cursor:pointer;">View Profile</button>
      <button class="rx-dir" data-url="${url}" style="flex:none;display:flex;align-items:center;gap:5px;background:#EAF0FF;color:${colors.primary};border:none;border-radius:10px;padding:9px 12px;font-weight:700;font-size:12.5px;cursor:pointer;">➤ Drive</button>
    </div>
  </div>`;
}

export default function ExploreMapScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();

  const [center, setCenter] = useState<LatLng>(DEFAULT_CENTER);
  const [located, setLocated] = useState(false);
  const [ready, setReady] = useState(false);
  const [query, setQuery] = useState('');

  const divRef = useRef<HTMLDivElement | null>(null);
  const lfRef = useRef<Leaflet | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const clinicLayer = useRef<L.LayerGroup | null>(null);
  const userLayer = useRef<L.LayerGroup | null>(null);

  const openDoctor = (id: number) => router.push(`/(patient)/doctor/${id}`);
  const clinics = useMemo<ResolvedClinic[]>(() => resolveNearby(center), [center]);
  const filtered = useMemo(() => clinics.filter((c) => clinicMatches(c, query)), [clinics, query]);
  const origin = located ? center : null;

  // Create the map once (browser only — Leaflet is dynamically imported here).
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const lf = await import('leaflet');
      if (cancelled || !divRef.current || mapRef.current) return;
      lfRef.current = lf;
      const map = lf
        .map(divRef.current, { attributionControl: true, zoomControl: true })
        .setView([center.lat, center.lng], 14);
      lf.tileLayer(TILE_URL, { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(map);
      clinicLayer.current = lf.layerGroup().addTo(map);
      userLayer.current = lf.layerGroup().addTo(map);
      // Wire the custom popup buttons (event delegation over the popup DOM).
      map.on('popupopen', (e: L.PopupEvent) => {
        const el = e.popup.getElement();
        if (!el) return;
        const view = el.querySelector<HTMLButtonElement>('.rx-view');
        if (view)
          view.onclick = () => {
            map.closePopup();
            openDoctor(Number(view.getAttribute('data-doc')));
          };
        const dir = el.querySelector<HTMLButtonElement>('.rx-dir');
        if (dir)
          dir.onclick = () => {
            const u = dir.getAttribute('data-url');
            if (u) window.open(u, '_blank', 'noopener,noreferrer');
          };
      });
      mapRef.current = map;
      requestAnimationFrame(() => map.invalidateSize());
      setReady(true);
    })();
    return () => {
      cancelled = true;
      mapRef.current?.remove();
      mapRef.current = null;
      setReady(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Ask the browser for the user's location once.
  useEffect(() => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCenter({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setLocated(true);
      },
      () => setLocated(false),
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 60000 },
    );
  }, []);

  // Redraw markers + AUTO-ZOOM to fit the visible clinics (and the user) on any
  // change to centre / located / filter / map-ready.
  useEffect(() => {
    const lf = lfRef.current;
    const map = mapRef.current;
    if (!lf || !map || !clinicLayer.current || !userLayer.current) return;

    clinicLayer.current.clearLayers();
    for (const c of filtered) {
      lf
        .marker([c.lat, c.lng], { icon: clinicIcon(lf, c.initials, c.tone), title: c.name })
        .addTo(clinicLayer.current)
        .bindPopup(popupHtml(c, directionsUrl({ lat: c.lat, lng: c.lng }, origin)), {
          closeButton: true,
          offset: [0, 0],
          minWidth: 216,
        });
    }

    userLayer.current.clearLayers();
    if (located) {
      lf.marker([center.lat, center.lng], { icon: userIcon(lf), interactive: false }).addTo(
        userLayer.current,
      );
    }

    // Auto-zoom: bounds around every visible pin + the user marker.
    const pts: [number, number][] = filtered.map((c) => [c.lat, c.lng]);
    if (located) pts.push([center.lat, center.lng]);
    if (pts.length >= 2) {
      map.fitBounds(lf.latLngBounds(pts), { padding: [48, 48], maxZoom: 15, animate: true });
    } else if (pts.length === 1) {
      map.setView(pts[0], 15, { animate: true });
    } else {
      map.setView([center.lat, center.lng], 13, { animate: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [center, located, filtered, ready]);

  const recenter = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCenter({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setLocated(true);
      },
      () => {},
      { enableHighAccuracy: true, timeout: 8000 },
    );
  };

  const drive = (c: ResolvedClinic) =>
    window.open(directionsUrl({ lat: c.lat, lng: c.lng }, origin), '_blank', 'noopener,noreferrer');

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
          {/* Raw DOM node for Leaflet — valid here because the web renderer is
              react-dom. Native uses react-native-maps in map.tsx. */}
          <div ref={divRef} style={{ width: '100%', height: '100%' }} />
          <Pressable style={styles.recenterBtn} onPress={recenter} accessibilityLabel="Recentre on my location">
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
              <Svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                <Path d="M3 11l19-9-9 19-2-8-8-2z" />
              </Svg>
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
  searchInput: { flex: 1, fontSize: 14, color: colors.ink, outlineStyle: 'none' as unknown as undefined },

  mapPanel: { height: MAP_HEIGHT, borderRadius: 24, overflow: 'hidden', marginBottom: 16, backgroundColor: '#EAEFF5', ...CARD_SHADOW },
  recenterBtn: { position: 'absolute', right: 14, bottom: 14, width: 44, height: 44, borderRadius: 22, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center', ...CARD_SHADOW, shadowOpacity: 0.18 },
  locHint: { fontSize: 12.5, color: colors.muted, marginBottom: 16, marginTop: -2 },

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
