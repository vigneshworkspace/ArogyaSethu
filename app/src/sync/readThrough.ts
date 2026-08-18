// Demo-aware read-through cache wrapper (patient offline adoption).
//
// Delegates to the existing offline read cache (src/sync/cache.ts) so screens
// get the standard behavior: online → fetch + cache + return fresh; offline →
// serve the last cached payload (fromCache:true) or throw OfflineNoCacheError
// on a cold cache.
//
// Under ENV.DEMO_BYPASS the request layer serves canned data regardless of the
// device's real network state, so a demo screen must never fall into the
// offline / cold-cache branch — we always run the fetcher and return its result
// as a fresh "online" read. The result shape matches cachedFetch.

import { ENV } from '@/config/env';

import { cachedFetch, type CachedResult } from './cache';

export async function readWithCache<T>(
  key: string,
  fetcher: () => Promise<T>,
): Promise<CachedResult<T>> {
  if (ENV.DEMO_BYPASS) {
    const data = await fetcher();
    return { data, fetchedAt: new Date().toISOString(), fromCache: false };
  }
  return cachedFetch(key, fetcher);
}

export { OfflineNoCacheError, cacheKeys } from './cache';
export type { CachedResult } from './cache';
