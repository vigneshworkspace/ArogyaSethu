// Shared Agora configuration for RTC (video) and RTM (call signaling).
//
// Auth: the Agora project has App Certificate enforcement on, so both RTC join
// and RTM login require a server-signed token — a null token is rejected with
// `CAN_NOT_GET_GATEWAY_SERVER: dynamic use static key` / `-10005`. The App
// Certificate lives only in backend/.env; Django signs and we fetch.

import { apiFetch } from './api';

export const AGORA_APP_ID: string =
  (import.meta.env.VITE_AGORA_APP_ID as string) || '';

// Deterministic RTC channel for a consultation, keyed by the doctor.
// A patient calling doctor `d1` and the doctor's own room both resolve to the
// same channel, so the call connects even if RTM signaling is unavailable.
export const roomChannel = (doctorId: string): string => `arogya-room-${doctorId}`;

// Per-user RTM channel used to deliver call invites / responses to one person.
export const ringChannel = (userId: string): string => `arogya-ring-${userId}`;

// POST /api/video/token/ — signed for the *authenticated* user; `uid` is the
// string uid the token is bound to and must be passed to client.join() as-is.
export interface RtcJoinPayload {
  appId: string;
  channelName: string;
  uid: string;
  token: string | null; // null only when the project has no certificate
  expireAt: number;
  stub: boolean;
}

// POST /api/video/rtm-token/ — signed for the authenticated user.
export interface RtmLoginPayload {
  appId: string;
  userId: string;
  token: string | null;
  expireAt: number;
  stub: boolean;
}

// ponytail: tokens are fetched once per join/login and not renewed — RTC
// privileges last 1h, RTM 24h. Wire client.on('token-privilege-will-expire')
// to a refetch if consultations ever run past an hour.
export const fetchRtcToken = (channelName: string): Promise<RtcJoinPayload> =>
  apiFetch<RtcJoinPayload>('/video/token/', {
    method: 'POST',
    body: { channelName },
  });

export const fetchRtmToken = (): Promise<RtmLoginPayload> =>
  apiFetch<RtmLoginPayload>('/video/rtm-token/', { method: 'POST' });
