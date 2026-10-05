// Patient profile store — the SINGLE source of truth for both the onboarding
// setup step and the Profile screen.
//
// Persistence is local-first with an *optimistic, failure-tolerated* backend
// PUT. We always write to localStorage synchronously (so standalone mode works
// with no backend at all), then fire a best-effort PUT to the Django API. The
// PUT is wrapped in try/catch and its failure is deliberately swallowed: the
// `/patients/me/` endpoint may not exist yet, the user may be offline, or the
// app may simply be running against mock data. None of that should lose the
// user's input or surface an error — the local copy is authoritative and the
// server sync is a bonus when it happens to be available.

import { apiFetch } from './api';
import { cleanName } from './displayName';

export interface PatientProfile {
  name?: string;
  age?: string; // kept as a string for form binding; '' when unset
  gender?: string; // '' | 'female' | 'male' | 'other'
  location?: string; // village / town, district
  phone?: string;
}

const key = (userId: string): string => `medic.profile.${userId}`;

// Read the stored profile. Returns {} on a cache miss or any parse error, so
// callers can always spread the result safely into form state.
export function getPatientProfile(userId: string): PatientProfile {
  if (typeof localStorage === 'undefined') return {};
  try {
    const raw = localStorage.getItem(key(userId));
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return {};
    // Drop a name that is only the synthetic placeholder address — older
    // builds seeded it here from the signed-in user, and it must never be
    // shown as the patient's name.
    const p = parsed as PatientProfile;
    return { ...p, name: cleanName(p.name) || undefined };
  } catch {
    return {};
  }
}

// Persist the profile. The localStorage write always succeeds; the backend PUT
// is optimistic and its failure is tolerated (see file header). Never throws.
export async function savePatientProfile(userId: string, profile: PatientProfile): Promise<void> {
  // Never persist (or sync) the synthetic placeholder as a name.
  const p: PatientProfile = { ...profile, name: cleanName(profile.name) || undefined };
  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(key(userId), JSON.stringify(p));
    } catch {
      // Storage full / disabled — nothing we can do; keep going.
    }
  }
  try {
    await apiFetch('/patients/me/', {
      method: 'PUT',
      body: {
        age: p.age ? Number(p.age) : null,
        gender: p.gender,
        location: p.location,
        phone: p.phone,
        name: p.name,
      },
    });
  } catch {
    // Tolerated: endpoint may not exist yet / offline / standalone mode.
  }
}
