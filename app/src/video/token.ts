// Pure join-credential helpers for the Agora RTC call screen.
//
// Deliberately free of any `react-native-agora` / react-native import so these
// stay unit-testable on any platform (see token.test.ts). The hook that drives
// the native engine is useAgoraCall.ts.

/** Refresh this far ahead of expiry.
 *
 * Agora fires `onTokenPrivilegeWillExpire` about 30 s out, but that event is
 * missed whenever the socket is down or the app was backgrounded across the
 * window — a wall-clock timer covers those cases, and the event handler is the
 * fast path. One minute leaves room for a slow token round-trip on a rural
 * link. */
export const RENEW_LEAD_MS = 60_000;

/** The subset of `VideoTokenDto` these helpers need. Structural on purpose so
 *  token.ts imports nothing. */
export interface TokenPayload {
  appId: string;
  channelName: string;
  uid: number;
  token: string | null;
  expireAt: number;
}

export interface JoinConfig {
  appId: string;
  channelName: string;
  uid: number;
  /** null = certificate-less "testing mode" project. The SDK wants null here,
   *  NOT an empty string. */
  token: string | null;
}

/**
 * Decide what to hand `engine.initialize()` and `engine.joinChannel()`.
 *
 * The server's App ID wins; `fallbackAppId` is the EXPO_PUBLIC_AGORA_APP_ID
 * escape hatch for a backend whose AGORA_APP_ID is still unset. Returns null
 * when neither side supplies one — the caller must then leave the engine
 * offline rather than initialize with "" and get an opaque SDK error.
 */
export function resolveJoinConfig(
  dto: TokenPayload,
  fallbackAppId: string,
): JoinConfig | null {
  const appId = (dto.appId || fallbackAppId || '').trim();
  const channelName = dto.channelName?.trim() ?? '';
  if (!appId || !channelName) return null;

  const token = dto.token?.trim() ? dto.token : null;
  // Agora numeric uids are 32-bit unsigned. A negative or out-of-range uid from
  // a misconfigured server would wrap and silently break peer identification,
  // so fall back to 0 (SDK auto-assigns) instead.
  const uid = Number.isSafeInteger(dto.uid) && dto.uid >= 0 && dto.uid < 2 ** 32 ? dto.uid : 0;

  return { appId, channelName, uid, token };
}

/** Milliseconds until the token should be refreshed. 0 = refresh immediately
 *  (already inside the lead window, or already expired). */
export function renewDelayMs(expireAt: number, nowMs: number): number {
  if (!Number.isFinite(expireAt) || expireAt <= 0) return 0;
  return Math.max(0, expireAt * 1000 - nowMs - RENEW_LEAD_MS);
}

/** `mm:ss` (or `h:mm:ss` past an hour) for the call-duration pill. */
export function formatElapsed(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const mm = Math.floor(s / 60) % 60;
  const ss = s % 60;
  const hh = Math.floor(s / 3600);
  const pad = (n: number) => String(n).padStart(2, '0');
  return hh > 0 ? `${hh}:${pad(mm)}:${pad(ss)}` : `${pad(mm)}:${pad(ss)}`;
}
