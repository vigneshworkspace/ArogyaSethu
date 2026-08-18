// WebRTC voice client (§10.2, T8) consumed by useVoiceSession.ts.
//
// Flow: getUserMedia(audio) → RTCPeerConnection → non-trickle offer POSTed to
// the FastRTC gateway `/voice/webrtc/offer` (Clerk-gated) → remote audio via
// InCallManager → data channel (speech-state logs) + `/voice/outputs` SSE
// (transcript / result protocol messages) → one parser feeding VoiceTransportEvents.
//
// Demo / web safety: react-native-webrtc, react-native-sse and
// react-native-incall-manager are native-only and metro-web-stubbed to a no-op
// proxy (see metro.config.js). On web — and whenever those modules aren't
// really present — connectVoice dispatches a typed onError('not-ready') and
// throws BEFORE touching the mic, so the hook lands cleanly in its error state.
// (In DEMO_BYPASS the hook never even reaches here: getToken() returns null and
// it short-circuits to 'connection-lost' first.)

import { Platform } from 'react-native';
import * as Crypto from 'expo-crypto';

import { ENV } from '@/config/env';
import type { TriageResult } from '@/triage/types';

import type {
  ConnectVoiceOptions,
  VoiceConnection,
  VoiceConnectionState,
  VoiceProtocolMessage,
  VoiceSpeechState,
} from './types';

class VoiceUnavailableError extends Error {
  constructor(detail: string) {
    super(detail);
    this.name = 'VoiceUnavailableError';
  }
}

// --- Minimal local shapes of the native modules we touch. Typed locally (via
// `as unknown as`) so this file never depends on third-party .d.ts correctness;
// Metro resolves the real packages on native and the no-op proxy on web. ---

interface SessionDescriptionLike {
  sdp?: string;
  type: string;
}
interface DataChannelLike {
  onmessage: ((e: { data: string }) => void) | null;
  close: () => void;
}
interface PeerConnectionLike {
  createDataChannel(label: string): DataChannelLike;
  addTrack(track: unknown, stream: unknown): void;
  createOffer(options?: Record<string, unknown>): Promise<SessionDescriptionLike>;
  setLocalDescription(desc: SessionDescriptionLike): Promise<void>;
  setRemoteDescription(desc: SessionDescriptionLike): Promise<void>;
  localDescription: SessionDescriptionLike | null;
  iceGatheringState: string;
  onicegatheringstatechange: (() => void) | null;
  connectionState: string;
  onconnectionstatechange: (() => void) | null;
  ontrack: ((e: unknown) => void) | null;
  close(): void;
}
interface TrackLike {
  stop(): void;
}
interface MediaStreamLike {
  getTracks(): TrackLike[];
}
interface WebrtcModule {
  RTCPeerConnection: new (config: Record<string, unknown>) => PeerConnectionLike;
  RTCSessionDescription: new (init: SessionDescriptionLike) => SessionDescriptionLike;
  mediaDevices: {
    getUserMedia(constraints: { audio: boolean; video: boolean }): Promise<MediaStreamLike>;
  };
}
interface EventSourceLike {
  addEventListener(type: string, listener: (e: { data?: string | null }) => void): void;
  close(): void;
}
type EventSourceCtor = new (
  url: string,
  init: { headers: Record<string, string> },
) => EventSourceLike;
interface InCallManagerLike {
  start(opts: { media: string }): void;
  setSpeakerphoneOn(on: boolean): void;
  stop(): void;
}

const ICE_GATHERING_TIMEOUT_MS = 10_000;

function iceServers(): Record<string, unknown>[] {
  const servers: Record<string, unknown>[] = [{ urls: 'stun:stun.l.google.com:19302' }];
  if (ENV.TURN_URL) {
    servers.push({
      urls: ENV.TURN_URL,
      username: ENV.TURN_USERNAME,
      credential: ENV.TURN_CREDENTIAL,
    });
  }
  return servers;
}

function parseSpeechEvent(raw: string): VoiceSpeechState | null {
  let obj: unknown;
  try {
    obj = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!obj || typeof obj !== 'object') return null;
  const m = obj as Record<string, unknown>;
  if (m.type !== 'log') return null;
  switch (m.data) {
    case 'started_talking':
      return 'user-talking';
    case 'response_starting':
      return 'assistant-speaking';
    case 'pause_detected':
      return 'pause-detected';
    default:
      return null;
  }
}

function parseProtocol(raw: string): VoiceProtocolMessage | null {
  let obj: unknown;
  try {
    obj = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!obj || typeof obj !== 'object') return null;
  const m = obj as Record<string, unknown>;
  if (
    m.type === 'transcript' &&
    (m.role === 'patient' || m.role === 'assistant') &&
    typeof m.text === 'string'
  ) {
    return { type: 'transcript', role: m.role, text: m.text };
  }
  if (m.type === 'result' && m.result && typeof m.result === 'object') {
    return { type: 'result', result: m.result as TriageResult };
  }
  return null;
}

function offerRejectedDetail(status: number): string {
  switch (status) {
    case 401:
      return 'unauthorized';
    case 403:
      return 'forbidden';
    case 429:
      return 'busy';
    case 503:
      return 'not-ready';
    default:
      return `http-${status}`;
  }
}

function waitForIceGathering(pc: PeerConnectionLike, timeoutMs: number): Promise<void> {
  if (pc.iceGatheringState === 'complete') return Promise.resolve();
  return new Promise<void>((resolve) => {
    const finish = (): void => {
      clearTimeout(timer);
      pc.onicegatheringstatechange = null;
      resolve();
    };
    const timer = setTimeout(finish, timeoutMs);
    pc.onicegatheringstatechange = (): void => {
      if (pc.iceGatheringState === 'complete') finish();
    };
  });
}

export async function connectVoice(opts: ConnectVoiceOptions): Promise<VoiceConnection> {
  const { gatewayUrl, token, events } = opts;

  if (Platform.OS === 'web') {
    events.onError('not-ready', 'voice-unsupported-on-web');
    throw new VoiceUnavailableError('voice-unsupported-on-web');
  }

  // Lazily load native modules; `as unknown as` decouples from their types.
  let webrtc: WebrtcModule | null = null;
  let EventSourceImpl: EventSourceCtor | null = null;
  let inCall: InCallManagerLike | null = null;
  try {
    webrtc = (await import('react-native-webrtc')) as unknown as WebrtcModule;
    const sse = (await import('react-native-sse')) as unknown as { default: EventSourceCtor };
    EventSourceImpl = sse.default;
    const icm = (await import('react-native-incall-manager')) as unknown as {
      default: InCallManagerLike;
    };
    inCall = icm.default;
  } catch {
    events.onError('not-ready', 'native-modules-unavailable');
    throw new VoiceUnavailableError('native-modules-unavailable');
  }

  if (
    !webrtc ||
    typeof webrtc.RTCPeerConnection !== 'function' ||
    !webrtc.mediaDevices ||
    typeof webrtc.mediaDevices.getUserMedia !== 'function' ||
    typeof EventSourceImpl !== 'function'
  ) {
    events.onError('not-ready', 'webrtc-unavailable');
    throw new VoiceUnavailableError('webrtc-unavailable');
  }

  let closed = false;
  let stream: MediaStreamLike | null = null;
  let pc: PeerConnectionLike | null = null;
  let channel: DataChannelLike | null = null;
  let outputs: EventSourceLike | null = null;

  const cleanup = (): void => {
    if (closed) return;
    closed = true;
    try {
      channel?.close();
    } catch {
      /* noop */
    }
    try {
      outputs?.close();
    } catch {
      /* noop */
    }
    try {
      stream?.getTracks().forEach((t) => t.stop());
    } catch {
      /* noop */
    }
    try {
      pc?.close();
    } catch {
      /* noop */
    }
    try {
      inCall?.stop();
    } catch {
      /* noop */
    }
  };

  // 1. Microphone.
  try {
    stream = await webrtc.mediaDevices.getUserMedia({ audio: true, video: false });
  } catch {
    events.onError('mic-permission');
    cleanup();
    throw new VoiceUnavailableError('mic-permission');
  }

  const webrtcId = Crypto.randomUUID();

  // 2. Peer connection + mic track + data channel.
  pc = new webrtc.RTCPeerConnection({ iceServers: iceServers() });
  const mediaStream = stream;
  mediaStream.getTracks().forEach((track) => pc?.addTrack(track, mediaStream));

  const handleRaw = (raw: string | null | undefined): void => {
    if (!raw) return;
    const speech = parseSpeechEvent(raw);
    if (speech) {
      events.onSpeechState(speech);
      return;
    }
    const msg = parseProtocol(raw);
    if (msg) events.onProtocol(msg);
  };

  channel = pc.createDataChannel('text');
  channel.onmessage = (e): void => handleRaw(e.data);

  pc.ontrack = (): void => {
    try {
      inCall?.start({ media: 'audio' });
      inCall?.setSpeakerphoneOn(true);
    } catch {
      /* speakerphone routing is best-effort */
    }
  };

  pc.onconnectionstatechange = (): void => {
    if (closed || !pc) return;
    const state = pc.connectionState as VoiceConnectionState;
    events.onConnectionState(state);
    if (state === 'failed') {
      events.onError('connection-lost', 'failed');
    } else if (state === 'disconnected') {
      events.onError('connection-lost', 'disconnected');
    }
  };

  // 3. Offer / answer (non-trickle: wait for ICE gathering, then POST).
  try {
    const offer = await pc.createOffer({});
    await pc.setLocalDescription(offer);
    await waitForIceGathering(pc, ICE_GATHERING_TIMEOUT_MS);
    const localSdp = pc.localDescription?.sdp ?? offer.sdp;

    const res = await fetch(`${gatewayUrl}/voice/webrtc/offer`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ sdp: localSdp, type: 'offer', webrtc_id: webrtcId }),
    });

    if (!res.ok) {
      const detail = offerRejectedDetail(res.status);
      events.onError('offer-rejected', detail);
      cleanup();
      throw new VoiceUnavailableError(`offer-rejected:${detail}`);
    }

    const answer = (await res.json()) as SessionDescriptionLike;
    await pc.setRemoteDescription(
      new webrtc.RTCSessionDescription({ sdp: answer.sdp, type: answer.type ?? 'answer' }),
    );
  } catch (err) {
    if (err instanceof VoiceUnavailableError) throw err;
    events.onError('ice-failed', 'offer-failed');
    cleanup();
    throw new VoiceUnavailableError('offer-failed');
  }

  // 4. Outputs stream (transcript / result protocol messages).
  outputs = new EventSourceImpl(
    `${gatewayUrl}/voice/outputs?webrtc_id=${encodeURIComponent(webrtcId)}`,
    { headers: { Authorization: `Bearer ${token}` } },
  );
  outputs.addEventListener('output', (e) => handleRaw(e.data));
  outputs.addEventListener('message', (e) => handleRaw(e.data));

  return {
    webrtcId,
    close: cleanup,
  };
}
