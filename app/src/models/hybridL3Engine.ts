// Hybrid L3 engine (job-5 Task 10). The triage orchestrator calls this as its L3
// provider. It re-resolves the concrete backend on EVERY call, so toggling airplane
// mode mid-triage transparently switches Gemini (online) ↔ on-device MedGemma
// (offline + consented) without losing transcript, floor, or question count.
//
// The triage screen constructs it with the Gemini gateway engine + a consent getter.

import * as Network from 'expo-network';

import type { LlmChat } from './types';
import {
  L3UnavailableError,
  type ConsentState,
  type L3Provider,
  type LlmProvider,
} from './llmProvider';
import { modelManager } from './manager';

export interface HybridL3EngineOptions {
  /** Online L3 backend (Gemini via the gateway). Speaks the frozen LlmChat contract. */
  gateway: LlmProvider;
  /** Reads the current per-session consent state for the offline model. */
  getConsent: () => ConsentState;
}

export class HybridL3Engine implements LlmProvider {
  private readonly gateway: LlmProvider;
  private readonly getConsent: () => ConsentState;

  constructor(opts: HybridL3EngineOptions) {
    this.gateway = opts.gateway;
    this.getConsent = opts.getConsent;
  }

  private static async isOnline(): Promise<boolean> {
    try {
      const state = await Network.getNetworkStateAsync();
      return state.isConnected !== false && state.isInternetReachable !== false;
    } catch {
      // Best-effort: if detection fails, assume online (the gateway call will
      // itself fail-fast and the orchestrator handles that path).
      return true;
    }
  }

  /** Decide which backend answers THIS call — re-evaluated every time (§9.3). */
  async resolveProvider(): Promise<L3Provider> {
    if (await HybridL3Engine.isOnline()) {
      return { mode: 'gemini', chat: this.gateway.chat };
    }

    const consent = this.getConsent();
    const med = modelManager.getSlotState('llm-medgemma').kind;
    const usable = med === 'downloaded' || med === 'loaded';
    if (usable && consent.granted) {
      await modelManager.loadMedGemma();
      return { mode: 'medgemma-local', chat: modelManager.getMedGemmaChat() };
    }

    // Offline with no usable model or consent not granted → orchestrator runs
    // L1/L2-only. Signal that by throwing when actually invoked.
    return {
      mode: 'none',
      chat: async () => {
        throw new L3UnavailableError('none');
      },
    };
  }

  /** Frozen LlmChat entry the orchestrator calls; delegates to the resolved backend. */
  chat: LlmChat = async (systemPrompt, messages) => {
    const provider = await this.resolveProvider();
    return provider.chat(systemPrompt, messages);
  };
}
