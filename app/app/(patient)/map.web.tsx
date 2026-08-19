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
//
// Frosted Care: the RN layout mirrors map.tsx exactly — pearl canvas, a glass
// search field, and the clinic list as the ONE primary block on heavy glass with
// hairline rows. Leaflet's marker/popup DOM is raw HTML, so it cannot use the RN
// primitives; it is written from the same tokens instead.
//
// HONESTY: the three clinics are DEMO data pinned at fixed offsets from the map
// centre — there is no real clinic source. The notice below the map is therefore
// UNCONDITIONAL; it previously appeared only when geolocation was denied, which
// left the fake clinics undisclosed once the browser granted a position.
import 'leaflet/dist/leaflet.css';
import type * as L from 'leaflet';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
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

type Leaflet = typeof import('leaflet');

const MAP_HEIGHT = 320;
const TILE_URL = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';

const DEMO_NOTICE =
  'Demo listings: these three clinics are sample data pinned a short distance from the map centre, not a real clinic directory.';
const LOCATE_NOTICE = ' Allow location access to centre the map on you.';

// Leaflet takes HTML strings, so the popup/marker CSS is written from the same
// tokens the RN side uses. Poppins is registered by expo-font on web; the
// sans-serif fallback covers the frame before it loads.
const WEB_BODY = `'${font.body}',sans-serif`;
const WEB_SEMI = `'${font.bodySemi}',sans-serif`;
const WEB_HEADING = `'${font.heading}',sans-serif`;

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

function clinicIcon(lf: Leaflet, initials: string, tone: 'primary' | 'mid'): L.DivIcon {
  const bg = tone === 'primary' ? colors.ink : colors.primaryMid;
  return lf.divIcon({
    className: '',
    iconSize: [38, 38],
    iconAnchor: [19, 36],
    popupAnchor: [0, -34],
    html: `<div style="width:36px;height:36px;background:${bg};border-radius:18px 18px 18px 4px;transform:rotate(45deg);box-shadow:0 6px 12px rgba(29,26,40,.4);display:flex;align-items:center;justify-content:center;"><span style="transform:rotate(-45deg);color:#fff;font-family:${WEB_HEADING};font-size:12px;letter-spacing:.5px;">${initials}</span></div>`,
  });
}

function userIcon(lf: Leaflet): L.DivIcon {
  return lf.divIcon({
    className: '',
    iconSize: [22, 22],
    iconAnchor: [11, 11],
    html: `<div style="width:20px;height:20px;border-radius:50%;background:${colors.accent};border:4px solid #fff;box-shadow:0 0 0 7px rgba(143,123,216,.22);"></div>`,
  });
}

// Custom doctor popup card (raw HTML — Leaflet popups take an HTML string).
// Buttons carry their action in data-* so the shared popupopen handler can wire
// them without per-marker closures. Ink for the primary action, never colour.
function popupHtml(c: ResolvedClinic, url: string): string {
  return `<div style="width:216px;font-family:${WEB_BODY};">
    <div style="display:flex;gap:10px;align-items:center;">
      <div style="width:44px;height:44px;border-radius:22px;background:${serviceTints.doctors.tile[0]};display:flex;align-items:center;justify-content:center;color:${serviceTints.doctors.label};font-family:${WEB_HEADING};font-size:15px;flex:none;">${c.initials}</div>
      <div style="min-width:0;">
        <div style="font-family:${WEB_SEMI};color:${colors.ink};font-size:14px;line-height:1.3;">${c.name}</div>
        <div style="color:${colors.body};font-size:12px;margin-top:2px;">${c.spec}</div>
      </div>
    </div>
    <div style="display:flex;justify-content:space-between;margin-top:9px;color:${colors.body};font-size:12px;">
      <span style="color:${colors.ink};font-family:${WEB_SEMI};">★ ${c.rating}</span>
      <span>${c.eta} · ${c.distance}</span>
    </div>
    <div style="display:flex;gap:8px;margin-top:11px;">
      <button class="rx-view" data-doc="${c.doctorId}" style="flex:1;background:${colors.ink};color:#fff;border:none;border-radius:${radius.button}px;padding:10px 0;font-family:${WEB_SEMI};font-size:12.5px;cursor:pointer;">View Profile</button>
      <button class="rx-dir" data-url="${url}" style="flex:none;display:flex;align-items:center;gap:5px;background:rgba(255,255,255,.6);color:${colors.ink};border:1px solid ${colors.rimBright};border-radius:${radius.button}px;padding:10px 12px;font-family:${WEB_SEMI};font-size:12.5px;cursor:pointer;">➤ Drive</button>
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

        {/* Real map. Opaque tiles, so it is a clipped panel rather than glass. */}
        <View style={styles.mapPanel}>
          {/* Raw DOM node for Leaflet — valid here because the web renderer is
              react-dom. Native uses react-native-maps in map.tsx. */}
          <div ref={divRef} style={{ width: '100%', height: '100%' }} />
          <Pressable
            style={styles.recenterBtn}
            onPress={recenter}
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
  searchInput: {
    flex: 1,
    fontFamily: font.body,
    fontSize: 15,
    color: colors.ink,
    outlineStyle: 'none' as unknown as undefined,
  },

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
