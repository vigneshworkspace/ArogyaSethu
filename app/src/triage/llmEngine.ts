// L3 engine backed by the AI gateway's SSE chat stream (job-2 §8). The actual
// chatStream fn from @/api/gateway is injected at the screen (it needs a
// per-call JWT minted from Clerk), keeping this class free of auth/network
// wiring and trivially testable.

import type {
  ChatRequest,
  ChatStreamFn,
  ChatStreamHandlers,
  ChatStreamResult,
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

export class GatewayL3Engine implements L3Engine {
  /** Set by the screen to stream tokens into the typing UI. */
  onToken?: (chunk: string) => void;

  private readonly streamFn: ChatStreamFn;

  constructor(streamFn: ChatStreamFn) {
    this.streamFn = streamFn;
  }

  async classify(request: ChatRequest): Promise<L3Response> {
    let streamed = '';
    const handlers: ChatStreamHandlers = {
      onToken: (chunk) => {
        streamed += chunk;
        this.onToken?.(chunk);
      },
    };

    let raw: ChatStreamResult | undefined;
    try {
      raw = (await this.streamFn(request, handlers)) as ChatStreamResult | undefined;
    } catch (err) {
      if (err instanceof GatewayUnavailableError) throw err;
      throw new GatewayUnavailableError(err instanceof Error ? err.message : String(err));
    }

    // Prefer an explicit final text from the gateway, else the streamed tokens.
    const finalText =
      raw && typeof raw.text === 'string' && raw.text.length > 0 ? raw.text : streamed;

    const mode: LlmMode = 'cloud';
    return { text: finalText, mode };
  }
}
