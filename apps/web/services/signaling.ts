// Call signaling over Agora RTM (Signaling SDK) v2.
//
// Each logged-in user logs into RTM and subscribes to their personal ring
// channel `arogya-ring-<userId>`. To invite/answer, we publish a JSON payload
// to the *other* user's ring channel. RTM does not echo messages to the sender.
//
// Graceful degradation: if RTM init/login fails (e.g. Signaling not enabled on
// the App ID, or the token fetch fails), connectSignaling resolves to `false`
// and every send becomes a no-op. The app still works via the deterministic
// per-doctor room (see roomChannel in ./agora) — the caller just won't get a
// live "ringing" notification on the callee's bell.

import AgoraRTM from 'agora-rtm';
import { AGORA_APP_ID, fetchRtmToken, ringChannel } from './agora';

export type CallSignalType = 'invite' | 'accept' | 'decline' | 'cancel' | 'end';

export interface CallSignal {
  type: CallSignalType;
  callId: string;
  channelName: string;
  from: { id: string; name: string; role: string };
  to: string;
}

export interface SignalingHandlers {
  onInvite?: (s: CallSignal) => void;
  onAccept?: (s: CallSignal) => void;
  onDecline?: (s: CallSignal) => void;
  onCancel?: (s: CallSignal) => void;
  onEnd?: (s: CallSignal) => void;
  onStatusChange?: (state: string) => void;
}

// `any` because agora-rtm's exported types are awkward to thread through here;
// the surface we use (login/logout/subscribe/publish/addEventListener) is small.
let rtm: any = null;
let currentUserId: string | null = null;
let available = false;
let handlers: SignalingHandlers = {};

export const signalingAvailable = (): boolean => available;

const dispatch = (event: any) => {
  if (typeof event?.message !== 'string') return;
  let data: CallSignal;
  try {
    data = JSON.parse(event.message);
  } catch {
    return;
  }
  if (!data || typeof data.type !== 'string') return;
  switch (data.type) {
    case 'invite': handlers.onInvite?.(data); break;
    case 'accept': handlers.onAccept?.(data); break;
    case 'decline': handlers.onDecline?.(data); break;
    case 'cancel': handlers.onCancel?.(data); break;
    case 'end': handlers.onEnd?.(data); break;
  }
};

export async function connectSignaling(
  userId: string,
  h: SignalingHandlers,
): Promise<boolean> {
  handlers = h;

  // Already connected as this user — just refresh handlers.
  if (rtm && currentUserId === userId && available) return true;

  await disconnectSignaling();
  currentUserId = userId;

  try {
    // The backend signs the RTM token for the authenticated user, so log in as
    // the id it returns — that is what the token is bound to.
    const auth = await fetchRtmToken();
    rtm = new AgoraRTM.RTM(auth.appId || AGORA_APP_ID, auth.userId);
    rtm.addEventListener('message', dispatch);
    rtm.addEventListener('status', (e: any) => handlers.onStatusChange?.(e?.state));

    await rtm.login(auth.token ? { token: auth.token } : undefined);
    await rtm.subscribe(ringChannel(auth.userId), {
      withMessage: true,
      withPresence: false,
    });

    available = true;
    return true;
  } catch (err) {
    console.warn('[signaling] RTM unavailable — falling back to shared-room mode.', err);
    rtm = null;
    available = false;
    return false;
  }
}

export async function disconnectSignaling(): Promise<void> {
  available = false;
  const client = rtm;
  rtm = null;
  currentUserId = null;
  if (client) {
    try {
      await client.logout();
    } catch {
      /* ignore */
    }
  }
}

async function send(signal: CallSignal): Promise<boolean> {
  if (!rtm || !available) return false;
  try {
    await rtm.publish(ringChannel(signal.to), JSON.stringify(signal), {
      customType: 'call.signal',
    });
    return true;
  } catch (err) {
    console.warn('[signaling] publish failed', err);
    return false;
  }
}

export const sendInvite = (s: CallSignal): Promise<boolean> => send({ ...s, type: 'invite' });
export const sendAccept = (s: CallSignal): Promise<boolean> => send({ ...s, type: 'accept' });
export const sendDecline = (s: CallSignal): Promise<boolean> => send({ ...s, type: 'decline' });
export const sendCancel = (s: CallSignal): Promise<boolean> => send({ ...s, type: 'cancel' });
export const sendEnd = (s: CallSignal): Promise<boolean> => send({ ...s, type: 'end' });
