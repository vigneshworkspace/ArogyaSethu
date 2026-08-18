// Shared connectivity source of truth (§13/§14) built on expo-network.
//
// `useIsOnline()` is the hook screens use to gate online-only actions (book /
// prescribe / analyze) and to decide whether to show the offline banner.
// Demo-safe: on web expo-network reports a real state; `undefined`/unknown is
// treated as online (optimistic) so first render is never falsely gated.

import * as Network from 'expo-network';

/** True unless the device reports an explicit disconnected state. */
export function useIsOnline(): boolean {
  const state = Network.useNetworkState();
  return state.isConnected !== false;
}

/** Full connectivity snapshot (live-updating) for screens that need detail. */
export function useConnectivity(): {
  isOnline: boolean;
  state: Network.NetworkState;
} {
  const state = Network.useNetworkState();
  return { isOnline: state.isConnected !== false, state };
}

/**
 * One-shot connectivity check for non-hook async flows (e.g. outbox flush).
 * Best-effort: on failure assume online rather than block the user.
 */
export async function isOnlineNow(): Promise<boolean> {
  try {
    const state = await Network.getNetworkStateAsync();
    return state.isConnected !== false;
  } catch {
    return true;
  }
}

/**
 * Subscribe to connectivity transitions. Returns an unsubscribe function.
 * Fires the callback with the online boolean on every network state change.
 */
export function subscribeConnectivity(cb: (online: boolean) => void): () => void {
  const sub = Network.addNetworkStateListener((state) => {
    cb(state.isConnected !== false);
  });
  return () => sub.remove();
}
