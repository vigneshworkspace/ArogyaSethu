// Editable patient profile — demo default + localStorage-style persistence.
// Mirrors src/data/doctor-profile.ts: real localStorage on web (survives
// reload), in-memory fallback on native / private mode. No AsyncStorage, no
// network — DEMO_BYPASS stays fully offline.

export interface PatientProfile {
  fullName: string;
  age: string;
  sex: string;
  bloodGroup: string;
  contactPhone: string;
  contactEmail: string;
  city: string;
  pincode: string;
  language: string;
  emergencyContact: string;
}

// Demo defaults. The Profile screen merges `fullName` / `contactEmail` from
// useMe on first run (before anything is saved) so it reflects the live user.
export const DEMO_PATIENT_PROFILE: PatientProfile = {
  fullName: 'Teresa Bruen',
  age: '34',
  sex: 'Female',
  bloodGroup: 'O+',
  contactPhone: '+91 98220 11223',
  contactEmail: 'teresa@arogyasethu.health',
  city: 'Nashik',
  pincode: '422001',
  language: 'English',
  emergencyContact: '+91 98220 99887',
};

const STORAGE_KEY = 'patientProfile';

let current: PatientProfile | null = null;

function webStorage(): Storage | null {
  try {
    const ls = (globalThis as { localStorage?: Storage }).localStorage;
    return ls ?? null;
  } catch {
    return null;
  }
}

/** True once a profile has been persisted (localStorage or in-memory). */
export function hasSavedPatientProfile(): boolean {
  return webStorage()?.getItem(STORAGE_KEY) != null || current != null;
}

/** Last-saved profile merged over the demo defaults (defaults fill any gaps). */
export function loadPatientProfile(): PatientProfile {
  const raw = webStorage()?.getItem(STORAGE_KEY);
  if (raw) {
    try {
      const parsed = JSON.parse(raw) as Partial<PatientProfile>;
      return { ...DEMO_PATIENT_PROFILE, ...parsed };
    } catch {
      /* corrupt value — fall through to in-memory / default */
    }
  }
  return current ? { ...current } : { ...DEMO_PATIENT_PROFILE };
}

/** Persist edits so they survive a reload; safe no-op if storage unavailable. */
export function savePatientProfile(profile: PatientProfile): void {
  current = { ...profile };
  try {
    webStorage()?.setItem(STORAGE_KEY, JSON.stringify(profile));
  } catch {
    /* ignore write failures (private mode / native) — in-memory copy persists */
  }
}
