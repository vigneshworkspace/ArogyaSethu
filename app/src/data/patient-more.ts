// Mock data for the newer patient-facing screens. Demo-only — ports design
// frames "07 Payment" and "13 Prescriptions" (Patient Screens.dc.html) plus
// "Explore · Map" (More Patient Screens.dc.html). No real gateway/geolocation.
import type { UrgencyLevel } from '@/theme/urgency';

// ---- Payment ("07 · Payment") ----------------------------------------------
export type PaymentSummary = {
  doctorId: number;
  doctor: string;
  spec: string;
  rating: string;
  initials: string;
  date: string;
  time: string;
  fee: number;
};
export const paymentSummary: PaymentSummary = {
  doctorId: 1,
  doctor: 'Dr. Belinda Lehner',
  spec: 'Cardiology',
  rating: '4.3',
  initials: 'BL',
  date: '12 March, Tue',
  time: '7:00 – 7:30 PM',
  fee: 50,
};

export type PaymentMethodKey = 'card' | 'paypal' | 'apple' | 'gpay';
export type PaymentMethod = { key: PaymentMethodKey; label: string };
export const paymentMethods: PaymentMethod[] = [
  { key: 'card', label: 'Card' },
  { key: 'paypal', label: 'PayPal' },
  { key: 'apple', label: 'Apple Pay' },
  { key: 'gpay', label: 'GPay' },
];

export type SavedCard = {
  kind: string;
  holder: string;
  number: string;
  expiry: string;
};
export const savedCard: SavedCard = {
  kind: 'Credit',
  holder: 'Teresa Bruen',
  number: '5212 9887 9505 8814',
  expiry: '14/04',
};

// ---- Prescriptions ("13 · Prescriptions") ----------------------------------
export type PrescriptionStatus = 'Active' | 'Filled' | 'Pending';
export type Prescription = {
  id: string;
  med: string;
  dosage: string;
  doctor: string;
  date: string;
  status: PrescriptionStatus;
};

// Status -> shared urgency chip level (reuses theme/urgency palette so chips
// read consistently with the rest of the app).
export const prescriptionStatusLevel: Record<PrescriptionStatus, UrgencyLevel> = {
  Active: 'BLUE',
  Filled: 'GREEN',
  Pending: 'YELLOW',
};

export const prescriptions: Prescription[] = [
  {
    id: 'rx1',
    med: 'Amoxicillin 500mg',
    dosage: '1 tablet · 3× daily · 7 days',
    doctor: 'Dr. Belinda Lehner',
    date: '12 Mar 2026',
    status: 'Active',
  },
  {
    id: 'rx2',
    med: 'Paracetamol 650mg',
    dosage: 'As needed · max 4 per day',
    doctor: 'Dr. Warner Miller',
    date: '8 Mar 2026',
    status: 'Filled',
  },
  {
    id: 'rx3',
    med: 'Cetirizine 10mg',
    dosage: '1 tablet · at night · 14 days',
    doctor: 'Dr. Adam Reed',
    date: '2 Mar 2026',
    status: 'Pending',
  },
  {
    id: 'rx4',
    med: 'Vitamin D3 1000 IU',
    dosage: '1 capsule · once weekly · 8 weeks',
    doctor: 'Dr. Aisha Siddiqui',
    date: '18 Feb 2026',
    status: 'Active',
  },
];

// ---- Explore / Map ("Explore · Map") ---------------------------------------
// Real map (Leaflet+OSM on web, react-native-maps on native) centred on the
// user's live location. Demo clinics have no fixed address — they're pinned at
// small lat/lng OFFSETS from the map centre so they always land "nearby"
// wherever the user actually is. Distance/ETA are computed from those offsets.

export type LatLng = { lat: number; lng: number };

// Fallback centre when geolocation is denied/unavailable (New Delhi).
export const DEFAULT_CENTER: LatLng = { lat: 28.6139, lng: 77.209 };

export type ClinicSeed = {
  doctorId: number;
  initials: string;
  name: string;
  spec: string;
  hospital: string;
  rating: string;
  tone: 'primary' | 'mid';
  // Offset from the map centre, in degrees (~0.01° ≈ 1.1 km).
  dLat: number;
  dLng: number;
};

export const clinicSeeds: ClinicSeed[] = [
  { doctorId: 1, initials: 'WM', name: 'Dr. Warner Miller', spec: 'General Physician', hospital: 'Vihaa Hospital · Multi-Speciality', rating: '4.8', tone: 'primary', dLat: 0.018, dLng: -0.028 },
  { doctorId: 3, initials: 'EK', name: 'Dr. Emily Kaur', spec: 'Neurologist', hospital: 'Metro Health Centre', rating: '4.6', tone: 'mid', dLat: 0.011, dLng: 0.013 },
  { doctorId: 2, initials: 'AT', name: 'Dr. Adam Turner', spec: 'Dermatology', hospital: 'City Care Clinic', rating: '4.1', tone: 'mid', dLat: -0.016, dLng: 0.03 },
];

export type ResolvedClinic = ClinicSeed & {
  lat: number;
  lng: number;
  km: number;
  distance: string; // "3.5 Km"
  eta: string; // "15 Min"
};

// Great-circle distance in km.
export function haversineKm(a: LatLng, b: LatLng): number {
  const R = 6371;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

// Google Maps driving-directions deep link. Works cross-platform (opens the
// Maps app on mobile, maps.google.com on web). Origin optional — Maps uses the
// device's own location when omitted.
export function directionsUrl(dest: LatLng, origin?: LatLng | null): string {
  const d = `${dest.lat},${dest.lng}`;
  const base = `https://www.google.com/maps/dir/?api=1&destination=${d}&travelmode=driving`;
  return origin ? `${base}&origin=${origin.lat},${origin.lng}` : base;
}

// Case-insensitive match across name / specialty / hospital for the search box.
export function clinicMatches(c: ResolvedClinic, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return (
    c.name.toLowerCase().includes(q) ||
    c.spec.toLowerCase().includes(q) ||
    c.hospital.toLowerCase().includes(q)
  );
}

// Resolve demo clinics to absolute coords + live distance/ETA around `center`,
// nearest first. ETA assumes ~24 km/h door-to-door (0.4 km/min).
export function resolveNearby(center: LatLng): ResolvedClinic[] {
  return clinicSeeds
    .map((c) => {
      const lat = center.lat + c.dLat;
      const lng = center.lng + c.dLng;
      const km = haversineKm(center, { lat, lng });
      return {
        ...c,
        lat,
        lng,
        km,
        distance: `${km.toFixed(1)} Km`,
        eta: `${Math.max(1, Math.round(km / 0.4))} Min`,
      };
    })
    .sort((a, b) => a.km - b.km);
}
