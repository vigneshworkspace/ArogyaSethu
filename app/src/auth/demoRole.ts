// Runtime-switchable demo role for DEMO_BYPASS preview mode (no Clerk account).
// The role picker at app/index.tsx sets it; RoleGate/useRole read it. Backed by
// localStorage on web (survives reload, changeable without a rebuild) with an
// in-memory fallback everywhere else. Unused when ENV.DEMO_BYPASS is off.
import type { Role } from './useRole';

const STORAGE_KEY = 'demoRole';
const VALID: Role[] = ['patient', 'doctor', 'pharmacy', 'admin'];

let current: Role = 'patient';

function webStorage(): Storage | null {
  try {
    const ls = (globalThis as { localStorage?: Storage }).localStorage;
    return ls ?? null;
  } catch {
    return null;
  }
}

export function getDemoRole(): Role {
  const stored = webStorage()?.getItem(STORAGE_KEY);
  if (stored && VALID.includes(stored as Role)) return stored as Role;
  return current;
}

export function setDemoRole(role: Role): void {
  current = role;
  try {
    webStorage()?.setItem(STORAGE_KEY, role);
  } catch {
    /* ignore write failures (private mode, etc.) */
  }
}
