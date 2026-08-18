// Shared types for the triage subsystem (job-2 §8). The concluded-result shape
// is frozen by two out-of-scope consumers that must keep type-checking:
//   - src/api/django.ts  (the camelCase Django wire body, §8.5 → §11.1)
//   - app/(patient)/triage.tsx  (the chat screen)
// Keep field names in sync with those.

import type { UrgencyLevel } from '@/theme/urgency';

// Re-exported so the rest of the subsystem imports urgency from one place.
export type { UrgencyLevel };

/** Which triage layer produced the concluding decision (§8). */
export type LayerUsed = 'L1' | 'L2' | 'L3';

/** Which L3 backend produced the answer — cloud gateway, on-device model, or
 *  none (an L1 red-flag / L2 conclusion never touches an LLM). */
export type LlmMode = 'cloud' | 'local' | 'none';

/** A single chat turn in the triage transcript. */
export interface TriageMessage {
  role: 'patient' | 'assistant';
  text: string;
}

/** Feature values extracted from the conversation (per the tree manifest). */
export type FeatureValue = boolean | number | string;
export type FeatureMap = Record<string, FeatureValue>;

/** The concluded triage outcome (§8.5). */
export interface TriageResult {
  /** Stable per-session UUID (also the Django upsert key). */
  sessionId: string;
  level: UrgencyLevel;
  /** Human-readable justification shown on the urgency card. */
  rationale: string;
  /** Suggested specialty for "find a doctor", or null. */
  specialtyHint: string | null;
  layerUsed: LayerUsed;
  /** The red-flag rule id when L1 concluded RED, else null. */
  redFlagHit: string | null;
  /** True when a stub/canned model produced the concluding decision. */
  usedStub: boolean;
  llmMode: LlmMode;
  /** Full conversation captured at conclusion. */
  transcript: TriageMessage[];
  /** Set when a cough screening result is attached to the session (§8.5). */
  coughResultId?: string;
}

/** Result of one orchestrator turn (§8.2). Discriminated on `kind`. */
export type TurnReply =
  | { kind: 'result'; result: TriageResult }
  | { kind: 'question'; question: string }
  // The turn was rolled back (gateway unavailable); the screen offers Retry.
  | { kind: 'error'; message?: string }
  // Nothing to do (empty utterance, or the session already concluded).
  | { kind: 'noop' };

// ---------------------------------------------------------------------------
// L3 gateway contract.
//
// These mirror the shapes exported by @/api/gateway's chatStream. They are kept
// local (not imported from @/api/gateway) so the triage subsystem type-checks
// independently: the concrete chatStream fn is injected into GatewayL3Engine at
// the screen (it needs a per-call JWT), never imported here.
// ---------------------------------------------------------------------------

/** Request payload for one L3 chat/stream call. */
export interface ChatRequest {
  sessionId: string;
  messages: TriageMessage[];
  features: FeatureMap;
  levelFloor: UrgencyLevel | null;
}

/** Streaming callbacks handed to chatStream (mirrors @/api/gateway). */
export interface ChatStreamHandlers {
  onToken?: (text: string) => void;
  /** Terminal structured payload; the engine also gets it via the resolved value. */
  onResult?: (payload: unknown) => void;
}

/** The injected chat-stream function (mirrors @/api/gateway chatStream, minus
 *  the jwt arg which the screen binds via closure). The gateway resolves with a
 *  structured terminal payload — typed `unknown` here so the triage subsystem
 *  stays decoupled from the gateway module's concrete payload types. */
export type ChatStreamFn = (
  request: ChatRequest,
  handlers: ChatStreamHandlers,
) => Promise<unknown>;

/** Raw resolved value of a chat stream (concluded/follow-up payload or text),
 *  cast + normalized by the L3 engine before the orchestrator parses it. */
export interface ChatStreamResult {
  text?: string;
  mode?: LlmMode;
  level?: string;
  rationale?: string;
  specialtyHint?: string | null;
  followUpFeature?: string | null;
  [k: string]: unknown;
}

/** Raw output of one L3 classification, before parsing (§8.2). */
export interface L3Response {
  /** Raw model text (may be fenced JSON); the orchestrator parses it. */
  text: string;
  /** Which backend produced it → becomes TriageResult.llmMode. */
  mode: LlmMode;
}

/** The L3 engine contract. Both GatewayL3Engine (this subsystem) and the
 *  HybridL3Engine (@/models) implement it. */
export interface L3Engine {
  /** Optional live token sink, set by the screen to drive the typing UI. */
  onToken?: (chunk: string) => void;
  /** Run one L3 turn. Throws GatewayUnavailableError when the gateway is down. */
  classify(request: ChatRequest): Promise<L3Response>;
}

/** The structured decision the L3 model is asked to emit as JSON (§8.2). */
export interface L3Decision {
  action: 'ask' | 'conclude';
  question: string | null;
  level: UrgencyLevel | null;
  specialtyHint: string | null;
  rationale: string | null;
}
