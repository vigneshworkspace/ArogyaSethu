// L3 engine backed by the AI gateway's SSE chat stream (job-2 §8). The actual
// chatStream fn from @/api/gateway is injected at the screen (it needs a
// per-call JWT minted from Clerk), keeping this class free of auth/network
// wiring and trivially testable.
//
// THE DECISION COMES FROM THE `result` FRAME, NEVER FROM THE PROSE.
// gateway/main.py streams `token` frames carrying the USER-FACING sentence and
// then exactly one `result` frame carrying the structured verdict
// ({level, rationale, followUpQuestion, specialtyHint, usedStub, ...} — see
// eval/run_eval.py, the reference client). This engine used to read `raw.text`,
// a key the result frame does not have, and fell back to the concatenated prose;
// the orchestrator then found no JSON in that prose and concluded a canned
// YELLOW, silently downgrading every RED. So: the prose goes to `onToken` for
// the typing bubble ONLY, and the frame is handed to the orchestrator verbatim
// (re-serialized as the §8.4 JSON its parser already speaks).

import type {
  ChatRequest,
  ChatStreamFn,
  ChatStreamHandlers,
  L3Engine,
  L3Response,
  LlmMode,
} from './types';

/** Thrown when the L3 gateway is unreachable or unusable. The orchestrator
 *  catches it, rolls the turn back, and the screen offers Retry. */
export class GatewayUnavailableError extends Error {
  constructor(message = 'gateway unavailable') {
    super(message);
    this.name = 'GatewayUnavailableError';
    // Restore the prototype chain for `instanceof` after transpilation.
    Object.setPrototypeOf(this, GatewayUnavailableError.prototype);
  }
}

const LEVELS = ['RED', 'YELLOW', 'GREEN', 'BLUE'];

/**
 * Is this a result frame the orchestrator can act on? §12: the terminal frame is
 * "either {followUpQuestion} or the concluded TriageResult" — mirrors
 * classify_result_payload() in eval/run_eval.py. Anything else (a bare `{}`, an
 * unknown shape) is a protocol failure, NOT a verdict.
 */
function isUsableFrame(payload: unknown): payload is Record<string, unknown> {
  if (!payload || typeof payload !== 'object') return false;
  const obj = payload as Record<string, unknown>;
  const question = obj.followUpQuestion;
  if (typeof question === 'string' && question.trim()) return true;
  return typeof obj.level === 'string' && LEVELS.includes(obj.level.toUpperCase());
}

export class GatewayL3Engine implements L3Engine {
  /** Set by the screen to stream tokens into the typing UI. */
  onToken?: (chunk: string) => void;

  private readonly streamFn: ChatStreamFn;

  constructor(streamFn: ChatStreamFn) {
    this.streamFn = streamFn;
  }

  async classify(request: ChatRequest): Promise<L3Response> {
    let frame: unknown;
    const handlers: ChatStreamHandlers = {
      // Prose is UX only — it drives the live typing bubble and is thrown away.
      onToken: (chunk) => this.onToken?.(chunk),
      onResult: (payload) => {
        frame = payload;
      },
    };

    let resolved: unknown;
    try {
      resolved = await this.streamFn(request, handlers);
    } catch (err) {
      if (err instanceof GatewayUnavailableError) throw err;
      throw new GatewayUnavailableError(err instanceof Error ? err.message : String(err));
    }

    // chatStream both fires onResult and resolves with the same payload; accept
    // either so an injected stub that only does one of the two still works.
    const payload = frame ?? resolved;
    if (!isUsableFrame(payload)) {
      // A stream that ended without a usable verdict is a failure, not a YELLOW.
      // Rolling the turn back and offering Retry is honest; inventing a level is
      // not — and under-triage is the one failure mode that can kill someone.
      throw new GatewayUnavailableError('gateway returned no usable result frame');
    }

    // The orchestrator parses the §8.4 JSON schema, which is exactly this frame's
    // shape, so hand it over as-is rather than inventing a second contract.
    const mode: LlmMode = 'cloud';
    return { text: JSON.stringify(payload), mode };
  }
}
