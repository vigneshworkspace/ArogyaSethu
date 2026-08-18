// Tiny synchronous key/value persistence for small, non-critical UI
// preferences (e.g. the last-used doctor filter). Modeled on
// src/auth/demoRole.ts: backed by localStorage on web (survives reload) with an
// in-memory fallback everywhere else.
//
// Deliberately NOT @react-native-async-storage/async-storage (not a dependency)
// — this is for tiny values only, so a synchronous best-effort store is enough
// and never throws.

const memory = new Map<string, string>();

function webStorage(): Storage | null {
  try {
    const ls = (globalThis as { localStorage?: Storage }).localStorage;
    return ls ?? null;
  } catch {
    return null;
  }
}

/** Read a raw string value, or null if unset. */
export function getItem(key: string): string | null {
  const ls = webStorage();
  if (ls) {
    try {
      const v = ls.getItem(key);
      if (v !== null) return v;
    } catch {
      /* fall through to in-memory copy */
    }
  }
  return memory.get(key) ?? null;
}

/** Write a raw string value (best-effort; never throws). */
export function setItem(key: string, value: string): void {
  memory.set(key, value);
  try {
    webStorage()?.setItem(key, value);
  } catch {
    /* ignore write failures (private mode, quota, etc.) */
  }
}

/** Remove a value (best-effort; never throws). */
export function removeItem(key: string): void {
  memory.delete(key);
  try {
    webStorage()?.removeItem(key);
  } catch {
    /* ignore */
  }
}

/** Read + JSON.parse a value, returning `fallback` on missing/corrupt data. */
export function getJson<T>(key: string, fallback: T): T {
  const raw = getItem(key);
  if (raw === null) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

/** JSON.stringify + write a value (best-effort; never throws). */
export function setJson<T>(key: string, value: T): void {
  try {
    setItem(key, JSON.stringify(value));
  } catch {
    /* ignore serialization failures */
  }
}
