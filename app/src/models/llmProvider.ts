// L3 (chat-triage) LLM provider contract (job-5 §9.3, Task 10).
//
// The triage orchestrator holds a provider and calls its `chat`. The hybrid engine
// (hybridL3Engine.ts) re-resolves which concrete backend answers each call:
//   - `gemini`         → online, via the gateway
//   - `medgemma-local` → offline + consented + MedGemma downloaded
//   - `none`           → offline with no usable model / consent declined (L1+L2 only)

import type { LlmChat } from './types';

/** Per-session offline-AI consent — NOT persisted across sessions (§9.3). */
export interface ConsentState {
  granted: boolean;
  declined: boolean;
}

export type L3Mode = 'gemini' | 'medgemma-local' | 'none';

/** A resolved provider: which backend answered + the frozen chat fn to call. */
export interface L3Provider {
  mode: L3Mode;
  chat: LlmChat;
}

/** Anything that can answer an L3 turn via the frozen LlmChat contract. */
export interface LlmProvider {
  chat: LlmChat;
}

/**
 * Thrown by the hybrid engine's `chat` when the resolved mode is `none` (offline
 * with no usable MedGemma, or consent declined). The orchestrator catches this and
 * runs L1/L2-only, preserving `levelFloor` and showing the "connect to internet for
 * full analysis" message (§9.3, Task 10).
 */
export class L3UnavailableError extends Error {
  readonly mode: L3Mode;
  constructor(mode: L3Mode = 'none', message = 'No L3 provider available offline') {
    super(message);
    this.name = 'L3UnavailableError';
    this.mode = mode;
  }
}
