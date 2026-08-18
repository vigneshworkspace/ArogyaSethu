// Read-through cache (§14) — offline-first reads with a staleness banner.
//
// Persists the last successful payload per key so a screen can serve it while
// offline (or when a live fetch fails). Backed by src/lib/persist.ts (survived:
// localStorage on web, in-memory elsewhere) rather than expo-sqlite — the PRD's
// SQLite plan is overkill for these small UI payloads and keeps the module
// demo-safe (no native module required to render a screen).
//
// Contract consumed by src/sync/readThrough.ts (survived) and screens:
//   cachedFetch(key, fetcher) -> {data, fetchedAt, fromCache}
//   appendToCachedList(key, item)  (local-only lists, e.g. cough records)
//   cacheKeys.*  (canonical key builders)
//   OfflineNoCacheError            (thrown on a cold cache while offline)

import { getJson, setJson } from '@/lib/persist';

/** Result of a read-through fetch. `fromCache` is true when the live fetch
 *  failed / the device is offline and a previously stored payload was served. */
export interface CachedResult<T> {
  data: T;
  fetchedAt: string; // ISO timestamp of when `data` was fetched from the network
  fromCache: boolean;
}

/** Thrown by {@link cachedFetch} when the fetch fails and nothing is cached. */
export class OfflineNoCacheError extends Error {
  readonly key: string;
  constructor(key: string) {
    super(`No cached data for "${key}" and the live fetch failed.`);
    this.name = 'OfflineNoCacheError';
    this.key = key;
  }
}

interface StoredEntry<T> {
  data: T;
  fetchedAt: string;
}

const STORAGE_PREFIX = 'cache:';
const storageKey = (key: string): string => STORAGE_PREFIX + key;

function readEntry<T>(key: string): StoredEntry<T> | null {
  return getJson<StoredEntry<T> | null>(storageKey(key), null);
}

function writeEntry<T>(key: string, data: T, fetchedAt: string): void {
  setJson<StoredEntry<T>>(storageKey(key), { data, fetchedAt });
}

/**
 * Run `fetcher`; on success cache the payload and return it fresh. If the
 * fetcher throws (offline / server error), fall back to the last cached payload
 * with `fromCache: true`, or throw {@link OfflineNoCacheError} on a cold cache.
 */
export async function cachedFetch<T>(
  key: string,
  fetcher: () => Promise<T>,
): Promise<CachedResult<T>> {
  try {
    const data = await fetcher();
    const fetchedAt = new Date().toISOString();
    writeEntry<T>(key, data, fetchedAt);
    return { data, fetchedAt, fromCache: false };
  } catch {
    const cached = readEntry<T>(key);
    if (cached) {
      return { data: cached.data, fetchedAt: cached.fetchedAt, fromCache: true };
    }
    throw new OfflineNoCacheError(key);
  }
}

/**
 * Prepend an item to a locally-cached list (newest first). Used for local-only
 * record lists such as cough results (§7) that are never fetched from a server.
 */
export async function appendToCachedList<T>(key: string, item: T): Promise<void> {
  const cached = readEntry<T[]>(key);
  const list = cached?.data ?? [];
  writeEntry<T[]>(key, [item, ...list], new Date().toISOString());
}

/** Read a cached list without a fetch (empty array on a cold cache). */
export function readCachedList<T>(key: string): T[] {
  return readEntry<T[]>(key)?.data ?? [];
}

/** Canonical cache keys (§14 scope). */
export const cacheKeys = {
  doctorsMatch: (speciality: string, city: string, pincode: string): string =>
    `doctors:match:${speciality}:${city}:${pincode}`,
  triageSessions: (userId: string): string => `records:triage-sessions:${userId}`,
  coughRecords: (userId: string): string => `records:cough:${userId}`,
  modelsIndex: 'models:index',
} as const;
