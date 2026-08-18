// Editable doctor profile — demo default + localStorage-style persistence.
// Modeled on src/auth/demoRole.ts: real localStorage on web (survives reload,
// no rebuild needed) with an in-memory fallback on native / private mode. No
// AsyncStorage dependency and no network, so DEMO_BYPASS stays fully offline.

export type Availability = 'available' | 'busy' | 'off';

export interface DoctorProfile {
  fullName: string;
  speciality: string;
  hospital: string;
  city: string;
  pincode: string;
  yearsExperience: string;
  consultationFee: string;
  bio: string;
  contactEmail: string;
  contactPhone: string;
  availability: Availability;
}

// Demo defaults. The Profile screen merges `fullName` / `contactEmail` from
// useMe on first run (before anything has been saved) so the screen proves the
// live user identity while the rest of the fields start from these values.
export const DEMO_DOCTOR_PROFILE: DoctorProfile = {
  fullName: 'Dr. Alexander Bennett',
  speciality: 'General Physician',
  hospital: 'Arogya Rural Health Centre',
  city: 'Nashik',
  pincode: '422001',
  yearsExperience: '12',
  consultationFee: '300',
  bio: 'Family-medicine physician focused on rural telehealth, chronic-care follow-up and preventive screening.',
  contactEmail: 'bennett@arogyasethu.health',
  contactPhone: '+91 98765 43210',
  availability: 'available',
};

const STORAGE_KEY = 'doctorProfile';

// In-memory fallback for platforms without localStorage (native / private mode).
// Kept in sync on every save so a reload within the same JS session still works.
let current: DoctorProfile | null = null;

function webStorage(): Storage | null {
  try {
    const ls = (globalThis as { localStorage?: Storage }).localStorage;
    return ls ?? null;
  } catch {
    return null;
  }
}

/** True once a profile has been persisted (either to localStorage or memory). */
export function hasSavedDoctorProfile(): boolean {
  return webStorage()?.getItem(STORAGE_KEY) != null || current != null;
}

/** Last-saved profile merged over the demo defaults (defaults fill any gaps). */
export function loadDoctorProfile(): DoctorProfile {
  const raw = webStorage()?.getItem(STORAGE_KEY);
  if (raw) {
    try {
      const parsed = JSON.parse(raw) as Partial<DoctorProfile>;
      return { ...DEMO_DOCTOR_PROFILE, ...parsed };
    } catch {
      /* corrupt value — fall through to in-memory / default */
    }
  }
  return current ? { ...current } : { ...DEMO_DOCTOR_PROFILE };
}

/** Persist edits so they survive a reload; safe no-op if storage is unavailable. */
export function saveDoctorProfile(profile: DoctorProfile): void {
  current = { ...profile };
  try {
    webStorage()?.setItem(STORAGE_KEY, JSON.stringify(profile));
  } catch {
    /* ignore write failures (private mode / native) — in-memory copy persists */
  }
}
