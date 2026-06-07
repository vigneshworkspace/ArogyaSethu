// Shared Agora configuration for RTC (video) and RTM (call signaling).
//
// Auth/token note: running in test mode with a null token for now. Real token
// minting (RTC + RTM) is planned later alongside Clerk auth — see CLAUDE.md.
// When that lands, swap AGORA_TOKEN for a server-fetched token and pass an RTM
// token into login() in services/signaling.ts.

export const AGORA_APP_ID: string =
  (import.meta.env.VITE_AGORA_APP_ID as string) || '99d58af9d950441abb387d0302c29a41';

// null = test mode (App ID has no certificate / token auth disabled).
export const AGORA_TOKEN: string | null = null;

// Deterministic RTC channel for a consultation, keyed by the doctor.
// A patient calling doctor `d1` and the doctor's own room both resolve to the
// same channel, so the call connects even if RTM signaling is unavailable.
export const roomChannel = (doctorId: string): string => `arogya-room-${doctorId}`;

// Per-user RTM channel used to deliver call invites / responses to one person.
export const ringChannel = (userId: string): string => `arogya-ring-${userId}`;
