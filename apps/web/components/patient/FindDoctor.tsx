import React, { useEffect, useMemo, useState } from 'react';
import { MapContainer, TileLayer, Marker, Popup, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Icons } from '../ui/Icons';
import { Avatar, useToast } from '../ui/primitives';
import { apiFetch } from '../../services/api';
import { Doctor, DoctorStatus, View, User } from '../../types';

interface FindDoctorProps {
    t?: any;
    setActiveView?: (view: View) => void;
    user?: User | null;
    // Places a real video call to the chosen doctor (rings them via RTM and
    // navigates the patient into the consultation room). Provided by App.
    onStartCall?: (doc: Doctor) => void;
}

// Map domain DoctorStatus (free/busy/unavailable) -> design status labels.
type UiStatus = 'Available' | 'Busy' | 'Unavailable';
const toUiStatus = (s: DoctorStatus): UiStatus => {
    switch (s) {
        case DoctorStatus.Free: return 'Available';
        case DoctorStatus.Busy: return 'Busy';
        default: return 'Unavailable';
    }
};

// Availability reads as a Frosted Care status chip: tinted fill, darker text.
// Positive = the mint pair; nothing here is ever a saturated badge.
const STATUS_CHIP: Record<UiStatus, { cls: string; label: string }> = {
    Available: { cls: 'fr-chip-ok', label: 'Available' },
    Busy: { cls: 'fr-chip-warn', label: 'In session' },
    Unavailable: { cls: 'fr-chip-mute', label: 'Unavailable' },
};

const SPECIALTIES = ['All', 'Cardiologist', 'Neurologist', 'Pediatrician', 'Dermatologist', 'General Practitioner'];

// Leaflet ships its own white/grey chrome (zoom bar, attribution, popups) and
// it is the one raw-colour surface on this screen. We cannot restyle the tiles,
// so instead the chrome is toned to glass + ink, scoped to `.fd-map` so nothing
// global leaks. Row hairlines live here too — one rule beats an index prop.
const SCOPED_CSS = `
.fd-map .leaflet-container { background: #EDEDF1; font-family: 'Poppins', ui-sans-serif, system-ui, sans-serif; }
.fd-map .leaflet-bar { border: none; box-shadow: none; }
.fd-map .leaflet-control-zoom {
  border-radius: 14px; overflow: hidden;
  background: rgba(255,255,255,.62);
  border: 1px solid rgba(255,255,255,.9);
  backdrop-filter: blur(20px) saturate(180%);
  -webkit-backdrop-filter: blur(20px) saturate(180%);
  box-shadow: 0 18px 34px -26px rgba(40,30,80,.6), inset 0 1px 0 rgba(255,255,255,.9);
}
.fd-map .leaflet-bar a.leaflet-control-zoom-in,
.fd-map .leaflet-bar a.leaflet-control-zoom-out {
  width: 44px; height: 44px; line-height: 44px;
  background: transparent; color: #1D1A28;
  border: none; font-size: 17px; font-weight: 500;
}
.fd-map .leaflet-bar a.leaflet-control-zoom-out { border-top: 1px solid rgba(29,26,40,.09); }
.fd-map .leaflet-bar a.leaflet-control-zoom-in:hover,
.fd-map .leaflet-bar a.leaflet-control-zoom-out:hover { background: rgba(255,255,255,.55); color: #1D1A28; }
.fd-map .leaflet-control-attribution {
  background: rgba(255,255,255,.5);
  border: 1px solid rgba(255,255,255,.75);
  backdrop-filter: blur(16px); -webkit-backdrop-filter: blur(16px);
  border-radius: 999px; margin: 0 8px 8px 0; padding: 3px 10px;
  font-size: 10.5px; color: #8E8AA0; box-shadow: none;
}
.fd-map .leaflet-control-attribution a { color: #7C7890; }
.fd-map .leaflet-popup-content-wrapper {
  border-radius: 20px;
  background: rgba(255,255,255,.72);
  border: 1px solid rgba(255,255,255,.9);
  backdrop-filter: blur(24px) saturate(190%);
  -webkit-backdrop-filter: blur(24px) saturate(190%);
  color: #1D1A28;
  box-shadow: 0 22px 42px -26px rgba(40,30,80,.6), inset 0 1px 0 rgba(255,255,255,.9);
}
.fd-map .leaflet-popup-tip { background: rgba(255,255,255,.78); box-shadow: none; }
.fd-map .leaflet-popup-content { margin: 15px 16px; font-size: 13px; }
.fd-map .leaflet-popup-content p { margin: 0; }
.fd-map .leaflet-popup a.leaflet-popup-close-button { color: #8E8AA0; width: 30px; height: 30px; font: 400 18px/30px 'Poppins', sans-serif; }
.fd-map .leaflet-popup a.leaflet-popup-close-button:hover { color: #1D1A28; background: transparent; }
.fd-map .leaflet-popup-content a.fr-btn { color: #1D1A28; text-decoration: none; }
.fd-map .leaflet-popup-content a.fr-btn-ink { color: #fff; }
.fd-rows > * + * { border-top: 1px solid rgba(29,26,40,.07); }
`;

// Specialty and place read as quiet meta, not as coloured tags — colour on this
// screen is reserved for the avatar gradient and the availability chip.

// ---- Geo helpers -----------------------------------------------------------

type LatLng = { lat: number; lng: number };

const hasCoords = (d: Doctor): d is Doctor & { latitude: number; longitude: number } =>
    typeof d.latitude === 'number' && typeof d.longitude === 'number';

// Haversine distance in km.
const distanceKm = (a: LatLng, b: LatLng): number => {
    const R = 6371;
    const dLat = ((b.lat - a.lat) * Math.PI) / 180;
    const dLng = ((b.lng - a.lng) * Math.PI) / 180;
    const s =
        Math.sin(dLat / 2) ** 2 +
        Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(s));
};

const NEARBY_KM = 100;

// Google Maps deep links: drive to coordinates, or search by name+city.
const gmapsUrl = (d: Doctor): string =>
    hasCoords(d)
        ? `https://www.google.com/maps/dir/?api=1&destination=${d.latitude},${d.longitude}`
        : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${d.hospitalName} ${d.city}`)}`;

// CSS pin markers (L.divIcon) — no image assets, so no bundler icon breakage.
// Both pins use the design's accent gradient / ink, never a raw brand blue.
const doctorPin = L.divIcon({
    className: '',
    html: '<div style="width:26px;height:26px;border-radius:50% 50% 50% 0;transform:rotate(-45deg);background:linear-gradient(150deg,#C9B8F5,#8F7BD8);border:2px solid #fff;box-shadow:0 8px 16px -8px rgba(40,30,80,.75);display:flex;align-items:center;justify-content:center;"><div style="width:8px;height:8px;border-radius:50%;background:#fff;transform:rotate(45deg);"></div></div>',
    iconSize: [26, 26],
    iconAnchor: [13, 26],
    popupAnchor: [0, -24],
});
const userPin = L.divIcon({
    className: '',
    html: '<div style="width:16px;height:16px;border-radius:50%;background:#1D1A28;border:3px solid #fff;box-shadow:0 0 0 6px rgba(143,123,216,.25);"></div>',
    iconSize: [16, 16],
    iconAnchor: [8, 8],
});

// Auto-zoom: refit the map whenever the visible pins or user location change.
const FitBounds: React.FC<{ points: LatLng[] }> = ({ points }) => {
    const map = useMap();
    useEffect(() => {
        if (points.length === 0) return;
        if (points.length === 1) {
            map.setView([points[0].lat, points[0].lng], 12);
            return;
        }
        map.fitBounds(L.latLngBounds(points.map(p => [p.lat, p.lng] as [number, number])), { padding: [36, 36] });
    }, [map, JSON.stringify(points)]);
    return null;
};

// ---- Rows ------------------------------------------------------------------

const NAME_CLIP: React.CSSProperties = { whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' };

interface DocRowProps {
    doc: Doctor;
    distance?: number | null;
    onVideo: (doc: Doctor) => void;
}
const DocRow: React.FC<DocRowProps> = ({ doc, distance, onVideo }) => {
    const status = toUiStatus(doc.status);
    const available = status === 'Available';
    const chip = STATUS_CHIP[status];
    return (
        <div style={{ display: 'flex', alignItems: 'center', gap: 16, padding: '15px 0', flexWrap: 'wrap' }}>
            <Avatar name={doc.name} size={42} />
            <div style={{ flex: 1, minWidth: 190 }}>
                <p className="fr-name fr-name-sm" style={NAME_CLIP}>{doc.name}</p>
                <p className="fr-meta" style={NAME_CLIP}>
                    {doc.speciality} · {doc.hospitalName} · {doc.city}
                    {typeof distance === 'number' && (
                        <span style={{ color: 'var(--ink)', fontWeight: 500 }}> · {Math.round(distance)} km away</span>
                    )}
                </p>
            </div>
            <span className={`fr-chip ${chip.cls}`}>{chip.label}</span>
            <div style={{ display: 'flex', gap: 9, flexShrink: 0 }}>
                <a
                    className="fr-btn fr-btn-ghost"
                    href={gmapsUrl(doc)}
                    target="_blank"
                    rel="noreferrer"
                    title="Open in Google Maps"
                    style={{ textDecoration: 'none' }}
                >
                    <Icons.pin size={15} /> Directions
                </a>
                <button
                    className="fr-btn fr-btn-ink"
                    onClick={() => available && onVideo(doc)}
                    style={available ? undefined : { background: 'rgba(255,255,255,.45)', color: 'var(--ink-4)', pointerEvents: 'none' }}
                >
                    <Icons.video size={15} /> Video call
                </button>
            </div>
        </div>
    );
};

interface DocGroupProps {
    title: string;
    docs: Doctor[];
    distances?: Map<string, number>;
    onVideo: (doc: Doctor) => void;
}
const DocGroup: React.FC<DocGroupProps> = ({ title, docs, distances, onVideo }) => {
    const [open, setOpen] = useState(true);
    return (
        <section>
            <button
                onClick={() => setOpen((o) => !o)}
                style={{
                    display: 'flex', alignItems: 'center', gap: 10, width: '100%', minHeight: 44,
                    background: 'none', border: 'none', padding: 0, textAlign: 'left', cursor: 'pointer',
                }}
            >
                <span className="fr-label" style={{ margin: 0 }}>{title} · {docs.length}</span>
                <span style={{ display: 'flex', color: 'var(--ink-3)', transform: open ? 'none' : 'rotate(-90deg)', transition: 'transform .15s' }}>
                    <Icons.chevron size={14} />
                </span>
            </button>
            {open && (docs.length > 0 ? (
                <div className="fd-rows" style={{ marginTop: 4 }}>
                    {docs.map((d) => <DocRow key={d.id} doc={d} distance={distances?.get(d.id)} onVideo={onVideo} />)}
                </div>
            ) : <p className="empty" style={{ padding: '18px 0' }}><Icons.search size={16} /> No doctors match your search.</p>)}
        </section>
    );
};

// Backend GET /api/doctors/ row (camelCase via djangorestframework-camel-case).
// Only approved doctors are returned to patients — the visibility gate is
// enforced server-side in DoctorViewSet.get_queryset.
interface DoctorRow {
    id: number | string;
    name: string;
    speciality?: string;
    hospitalName?: string;
    city?: string;
    latitude?: number | null;
    longitude?: number | null;
    status?: string;
}

// Unwrap either a paginated ({results}) or plain-array response.
const unwrap = (data: unknown): DoctorRow[] => {
    if (Array.isArray(data)) return data as DoctorRow[];
    if (data && typeof data === 'object' && Array.isArray((data as any).results)) {
        return (data as any).results as DoctorRow[];
    }
    return [];
};

const toDoctor = (r: DoctorRow): Doctor => ({
    id: String(r.id),
    name: r.name,
    speciality: r.speciality ?? '',
    hospitalName: r.hospitalName ?? '',
    city: r.city ?? '',
    latitude: r.latitude ?? null,
    longitude: r.longitude ?? null,
    status: (r.status as DoctorStatus) ?? DoctorStatus.Unavailable,
});

export const FindDoctor: React.FC<FindDoctorProps> = ({ setActiveView, onStartCall }) => {
    const toast = useToast();
    const [query, setQuery] = useState('');
    const [filter, setFilter] = useState('All');
    const [doctors, setDoctors] = useState<Doctor[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [myLocation, setMyLocation] = useState<LatLng | null>(null);
    const [locating, setLocating] = useState(false);

    // Fetch the approved-doctor directory from the backend. Patients only ever
    // receive approved providers (server-side gate), so this proves the
    // approved-visibility contract end-to-end.
    useEffect(() => {
        let cancelled = false;
        setLoading(true);
        setError('');
        apiFetch('/doctors/')
            .then((data) => {
                if (cancelled) return;
                setDoctors(unwrap(data).map(toDoctor));
            })
            .catch(() => {
                if (!cancelled) setError('Could not load the doctor directory.');
            })
            .finally(() => {
                if (!cancelled) setLoading(false);
            });
        return () => {
            cancelled = true;
        };
    }, []);

    const locateMe = () => {
        if (!('geolocation' in navigator)) {
            toast('Geolocation is not supported on this device.');
            return;
        }
        setLocating(true);
        navigator.geolocation.getCurrentPosition(
            (pos) => {
                setMyLocation({ lat: pos.coords.latitude, lng: pos.coords.longitude });
                setLocating(false);
            },
            () => {
                toast('Location permission denied — showing all doctors.');
                setLocating(false);
            },
        );
    };

    const q = query.trim().toLowerCase();
    const match = (d: Doctor) =>
        (filter === 'All' || d.speciality === filter) &&
        (q === '' || (d.name + d.speciality + d.hospitalName + d.city).toLowerCase().includes(q));

    const visible = doctors.filter(match);

    // Distances from the user (when located) drive grouping + sort.
    const distances = useMemo(() => {
        const m = new Map<string, number>();
        if (!myLocation) return m;
        for (const d of visible) {
            if (hasCoords(d)) m.set(d.id, distanceKm(myLocation, { lat: d.latitude, lng: d.longitude }));
        }
        return m;
    }, [myLocation, visible]);

    const byDistance = (a: Doctor, b: Doctor) =>
        (distances.get(a.id) ?? Infinity) - (distances.get(b.id) ?? Infinity);

    let groups: { title: string; docs: Doctor[] }[];
    if (myLocation) {
        const near = visible.filter(d => (distances.get(d.id) ?? Infinity) <= NEARBY_KM).sort(byDistance);
        const far = visible.filter(d => (distances.get(d.id) ?? Infinity) > NEARBY_KM).sort(byDistance);
        groups = [
            { title: `Near You (within ${NEARBY_KM} km)`, docs: near },
            { title: 'Farther Away', docs: far },
        ];
    } else {
        groups = [{ title: 'All Doctors', docs: visible }];
    }

    const pinned = visible.filter(hasCoords);
    const fitPoints: LatLng[] = [
        ...pinned.map(d => ({ lat: d.latitude, lng: d.longitude })),
        ...(myLocation ? [myLocation] : []),
    ];

    // Rings the doctor over RTM and takes the patient into the call room.
    // Falls back to navigating into the per-doctor room if App didn't wire a handler.
    const onVideo = (doc: Doctor) => {
        toast(`Calling ${doc.name}…`);
        if (onStartCall) onStartCall(doc);
        else setActiveView?.(View.VideoCall);
    };

    return (
        <div className="content-inner fade-up">
            <style>{SCOPED_CSS}</style>

            <div className="page-head">
                <div className="eyebrow">Care network</div>
                <h1 className="page-title">Find a Doctor</h1>
                <p className="page-sub">Search specialists near you and book a video consultation.</p>
            </div>

            {/* Light glass, earned: the search field is one of the two panes the
                design allows to float on this screen. */}
            <div className="lv-top" style={{ marginBottom: 0 }}>
                <div className="lv-search">
                    <Icons.search size={17} style={{ color: 'var(--ink-3)' }} />
                    <input placeholder="Search by name, specialty, or location…" value={query} onChange={(e) => setQuery(e.target.value)} />
                </div>
                <button className="fr-btn fr-btn-ghost" onClick={locateMe} disabled={locating} title="Find doctors near you">
                    <Icons.pin size={15} /> {locating ? 'Locating…' : myLocation ? 'Location on' : 'Use my location'}
                </button>
            </div>

            <div className="filters" style={{ marginTop: 16, marginBottom: 0 }}>{SPECIALTIES.map((s) => (
                <button key={s} className={`chip ${filter === s ? 'active' : ''}`} style={{ minHeight: 44 }} onClick={() => setFilter(s)}>{s}</button>
            ))}</div>

            {!loading && !error && pinned.length > 0 && (
                <section style={{ marginTop: 46 }}>
                    <p className="fr-label">On the map</p>
                    {/* The map is raw colour we cannot restyle, so it is contained:
                        a glass bezel with a 26px radius clips it, and the leaflet
                        chrome inside is toned by SCOPED_CSS. */}
                    <div className="fr-glass fd-map" style={{ padding: 7, borderRadius: 26, overflow: 'hidden' }}>
                        <div style={{ height: 340, borderRadius: 20, overflow: 'hidden' }}>
                            <MapContainer center={[20.5937, 78.9629]} zoom={5} style={{ height: '100%', width: '100%' }} scrollWheelZoom>
                                <TileLayer
                                    attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                                    url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                                />
                                <FitBounds points={fitPoints} />
                                {myLocation && (
                                    <Marker position={[myLocation.lat, myLocation.lng]} icon={userPin}>
                                        <Popup>You are here</Popup>
                                    </Marker>
                                )}
                                {pinned.map((d) => (
                                    <Marker key={d.id} position={[d.latitude, d.longitude]} icon={doctorPin}>
                                        <Popup>
                                            <div style={{ minWidth: 196 }}>
                                                <p className="fr-name fr-name-sm">{d.name}</p>
                                                <p className="fr-meta" style={{ margin: '4px 0 12px' }}>{d.speciality} · {d.hospitalName}</p>
                                                <div style={{ display: 'flex', gap: 9 }}>
                                                    <a className="fr-btn fr-btn-ghost" style={{ flex: 1 }} href={gmapsUrl(d)} target="_blank" rel="noreferrer">Directions</a>
                                                    {toUiStatus(d.status) === 'Available' && (
                                                        <button className="fr-btn fr-btn-ink" style={{ flex: 1 }} onClick={() => onVideo(d)}>
                                                            Video call
                                                        </button>
                                                    )}
                                                </div>
                                            </div>
                                        </Popup>
                                    </Marker>
                                ))}
                            </MapContainer>
                        </div>
                    </div>
                </section>
            )}

            <section style={{ marginTop: 46 }}>
                {loading ? (
                    <p className="empty" style={{ padding: '18px 0' }}><Icons.clock size={16} /> Loading doctors…</p>
                ) : error ? (
                    <p className="empty" style={{ padding: '18px 0' }}><Icons.alert size={16} /> {error}</p>
                ) : doctors.length === 0 ? (
                    <p className="empty" style={{ padding: '18px 0' }}><Icons.search size={16} /> No doctors are available yet.</p>
                ) : (
                    <div className="fr-stack">
                        {groups.map((g) => (
                            <DocGroup key={g.title} title={g.title} docs={g.docs} distances={distances} onVideo={onVideo} />
                        ))}
                    </div>
                )}
            </section>
        </div>
    );
};
