// Voice triage transport types (§10.2, T8). Shared by the WebRTC client
// (client.ts) and the session hook (useVoiceSession.ts, survived).
//
// The wire protocol is frozen here: two AdditionalOutputs message shapes the
// gateway emits (transcript / result), plus the speech-state and connection
// signals the client derives from fastrtc's data-channel log vocabulary.

import type { TriageResult } from '@/triage/types';

/** Typed failure reasons surfaced to the UI (voice.tsx maps these to copy). */
export type VoiceErrorKind =
  | 'mic-permission'
  | 'ice-failed'
  | 'connection-lost'
  | 'offer-rejected'
  | 'timeout'
  | 'not-ready';

/** Speech activity derived from the data channel (drives listening/speaking UI). */
export type VoiceSpeechState = 'user-talking' | 'assistant-speaking' | 'pause-detected';

/** WebRTC peer-connection lifecycle (mirrors RTCPeerConnectionState values). */
export type VoiceConnectionState =
  | 'new'
  | 'connecting'
  | 'connected'
  | 'disconnected'
  | 'closed'
  | 'failed';

/** The two protocol messages the gateway sends over AdditionalOutputs. */
export type VoiceProtocolMessage =
  | { type: 'transcript'; role: 'patient' | 'assistant'; text: string }
  | { type: 'result'; result: TriageResult };

/** Callbacks the transport invokes; the hook owns all state transitions. */
export interface VoiceTransportEvents {
  onProtocol: (msg: VoiceProtocolMessage) => void;
  onSpeechState: (state: VoiceSpeechState) => void;
  onConnectionState: (state: VoiceConnectionState) => void;
  onError: (kind: VoiceErrorKind, detail?: string) => void;
}

/** Handle to a live voice session; `close()` is idempotent. */
export interface VoiceConnection {
  webrtcId: string;
  close: () => void;
}

/** Options accepted by connectVoice(). */
export interface ConnectVoiceOptions {
  gatewayUrl: string;
  token: string;
  events: VoiceTransportEvents;
}
