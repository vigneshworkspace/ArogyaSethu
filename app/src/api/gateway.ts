// AI Gateway client (PRD §12; job-2 §Task 15). The gateway is a SEPARATE service
// from Django (EXPO_PUBLIC_GATEWAY_URL), so these calls do NOT go through
// useDjangoApi() — chat streams over SSE and /health is a plain fetch.
//
// `chatStream` opens `POST /v1/chat/stream`, forwards each `event: token`
// (`data: {"text": "..."}`) to `handlers.onToken`, and both fires
// `handlers.onResult` with — and resolves to — the single terminal
// `event: result` payload. Callers discriminate that payload on
// `'level' in payload` (concluded TriageResult vs. a follow-up question). Any
// network / HTTP / SSE failure — or 30 s of silence — rejects with GatewayError;
// the triage L3 engine translates that into its own GatewayUnavailableError.
//
// WHICH HALF OF THE STREAM MEANS WHAT. The `token` frames are the user-facing
// SENTENCE (the follow-up question, or the rationale) and exist for the live
// typing bubble — they are display text, nothing more. The `result` frame is the
// only authoritative output: level, rationale, specialtyHint, layerUsed, usedStub.
// A caller that infers a verdict from the prose is wrong, and a caller that
// ignores the frame silently loses a RED. eval/run_eval.py is the reference
// client for this contract.
import EventSource from 'react-native-sse';

import { ENV } from '@/config/env';
import type { UrgencyLevel } from './types';

/** One message in the chat history sent to the gateway. */
export interface ChatMessage {
  role: string;
  text: string;
}

/** Request body for `POST /v1/chat/stream` (camelCase wire, §12). */
export interface ChatRequest {
  sessionId: string;
  messages: ChatMessage[];
  features: Record<string, string | number | boolean>;
  /** Client-proposed urgency floor; the server only ever raises it. */
  levelFloor: UrgencyLevel | null;
}

/** Terminal payload when triage concluded (has a `level`). */
export interface ChatConcludedPayload {
  level: UrgencyLevel;
  layerUsed: 'L1' | 'L2' | 'L3' | 'fallback';
  rationale: string;
  specialtyHint: string | null;
  redFlagHit: string | null;
  /** True when the gateway's canned fallback answered, not a model (§17.4). */
  usedStub: boolean;
  /**
   * The gateway's own backend label. NOT `@/triage/types`' LlmMode — that is the
   * app-side `cloud | local | none`; the gateway speaks
   * `gemini | medgemma-local | none` (gateway/triage/schemas.py). Do not assign
   * one to the other without mapping.
   */
  llmMode: 'gemini' | 'medgemma-local' | 'none';
  sessionId: string;
}

/** Terminal payload when the turn continues with a follow-up question. */
export interface ChatFollowUpPayload {
  followUpQuestion: string;
}

/** The single `event: result` payload; discriminated on `'level' in payload`. */
export type ChatResultPayload = ChatConcludedPayload | ChatFollowUpPayload;

/**
 * Streaming callbacks. Both are optional, but a caller that skips BOTH `onResult`
 * and the resolved value has thrown the verdict away — see the header note.
 */
export interface ChatStreamHandlers {
  /** Display text for the live typing bubble. Never a decision input. */
  onToken?: (text: string) => void;
  /** The authoritative terminal payload. Also the promise's resolved value. */
  onResult?: (payload: ChatResultPayload) => void;
}

/** Raised on any gateway transport failure (network, HTTP, SSE, timeout). */
export class GatewayError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'GatewayError';
    Object.setPrototypeOf(this, GatewayError.prototype);
  }
}

/** Reject the stream if no event arrives for this long (§Task 15). */
const IDLE_TIMEOUT_MS = 30_000;

/**
 * Stream a chat turn from the gateway. Resolves with the terminal result payload;
 * rejects with {@link GatewayError} on any failure.
 */
export function chatStream(
  req: ChatRequest,
  jwt: string,
  handlers: ChatStreamHandlers = {},
): Promise<ChatResultPayload> {
  return new Promise<ChatResultPayload>((resolve, reject) => {
    const source = new EventSource<'token' | 'result'>(
      `${ENV.GATEWAY_URL}/v1/chat/stream`,
      {
        method: 'POST',
        headers: {
          // An empty jwt (DEMO_BYPASS has no Clerk session) would send the header
          // as a bare "Bearer" once HTTP strips the trailing space, which the
          // gateway rejects with 401. Send an explicit anonymous marker instead —
          // the gateway only checks for the Bearer prefix in dev.
          Authorization: `Bearer ${jwt || 'anonymous'}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(req),
        // No auto-reconnect: a single turn is one request/stream.
        pollingInterval: 0,
      },
    );

    let settled = false;
    let idleTimer: ReturnType<typeof setTimeout> | undefined;

    const teardown = () => {
      if (idleTimer) clearTimeout(idleTimer);
      source.removeAllEventListeners();
      source.close();
    };

    const fail = (message: string) => {
      if (settled) return;
      settled = true;
      teardown();
      reject(new GatewayError(message));
    };

    const succeed = (payload: ChatResultPayload) => {
      if (settled) return;
      settled = true;
      teardown();
      handlers.onResult?.(payload);
      resolve(payload);
    };

    const bumpIdle = () => {
      if (idleTimer) clearTimeout(idleTimer);
      idleTimer = setTimeout(() => fail('gateway timeout'), IDLE_TIMEOUT_MS);
    };
    bumpIdle();

    source.addEventListener('token', (event) => {
      if (event.data == null) return;
      bumpIdle();
      try {
        const parsed = JSON.parse(event.data) as { text?: unknown };
        if (typeof parsed.text === 'string') handlers.onToken?.(parsed.text);
      } catch {
        // Ignore a malformed token frame; the result frame is authoritative.
      }
    });

    source.addEventListener('result', (event) => {
      if (event.data == null) {
        fail('empty result frame');
        return;
      }
      try {
        succeed(JSON.parse(event.data) as ChatResultPayload);
      } catch {
        fail('malformed result frame');
      }
    });

    source.addEventListener('error', (event) => {
      fail('message' in event ? event.message : 'gateway connection error');
    });
  });
}

/** Slot health reported by the gateway's `GET /health` (job-2 §Task 10). */
export interface GatewayHealth {
  status?: string;
  /** Per-slot state, e.g. `{ gemini: 'ok', tree: 'stub', ... }`. */
  slots: Record<string, string>;
}

/** Fetch the gateway's health/slot report. Throws {@link GatewayError} on failure. */
export async function getGatewayHealth(): Promise<GatewayHealth> {
  let res: Response;
  try {
    res = await fetch(`${ENV.GATEWAY_URL}/health`);
  } catch {
    throw new GatewayError('gateway unreachable');
  }
  if (!res.ok) throw new GatewayError(`gateway health HTTP ${res.status}`);
  return res.json() as Promise<GatewayHealth>;
}
