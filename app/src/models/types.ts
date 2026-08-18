// On-device model subsystem — FROZEN contract types (job-5 plan §9.1/§9.2/§9.3, D7).
//
// This is the single source of truth shared by the four adapters, the model
// manager, the Settings/Admin status boards, and the clinical tool screens.
// Every adapter result carries `stub: boolean` + `modelVersion: string` so a
// demo/stub output can never be visually mistaken for a real inference (§17.4).

export type SlotId = 'triage-tree' | 'xray-swin' | 'cough-hear' | 'llm-medgemma';

/**
 * Per-slot lifecycle state machine (job-5 §9.1).
 * `pct` is in [0, 1]; `minRamMb` is the device RAM gate threshold.
 */
export type SlotState =
  | { kind: 'stub' } // no artifact published in index.json (demo mode)
  | { kind: 'not-downloaded' }
  | { kind: 'downloading'; pct: number } // pct in [0, 1]
  | { kind: 'downloaded' }
  | { kind: 'loaded' }
  | { kind: 'unsupported'; minRamMb: number }; // device below minRamMb

export interface ManifestFile {
  url: string;
  sha256: string;
  bytes: number;
}

/** Triage-tree feature encodings — frozen shape (Open Q6). */
export type FeatureEncoding =
  | { type: 'binary'; missing?: number }
  | { type: 'numeric'; min?: number; max?: number; missing?: number }
  | { type: 'categorical'; values: Record<string, number>; missing?: number };

export interface Manifest {
  slot: SlotId;
  name: string;
  version: string;
  files: ManifestFile[];
  minRamMb: number;
  /** Slot-specific input spec, validated per slot (see adapters). */
  input?: Record<string, unknown>;
  labels?: Record<string, unknown>;
  questionText?: Record<string, string>; // triage-tree only
  synonyms?: Record<string, string[]>; // triage-tree only
}

export type UrgencyLevel = 'RED' | 'YELLOW' | 'GREEN' | 'BLUE';

// ---- Frozen adapter result types (§9.2) ------------------------------------

export interface TreePrediction {
  levelProbs: Record<UrgencyLevel, number>;
  followUpFeature: string | null;
  stub: boolean;
  modelVersion: string;
}

export interface XrayResult {
  label: string;
  probabilities: Record<string, number>;
  modelVersion: string;
  stub: boolean;
}

export interface CoughResult {
  riskIndicators: Record<string, number>;
  modelVersion: string;
  stub: boolean;
}

/**
 * Frozen L3 chat contract (§9.2). `role` maps patient/assistant turns; the
 * function returns the raw model text (JSON parsing/retry is the orchestrator's).
 */
export type LlmChat = (
  systemPrompt: string,
  messages: { role: 'patient' | 'assistant'; text: string }[],
) => Promise<string>;

// ---- Adapter interfaces ----------------------------------------------------

export interface TreeAdapter {
  predict(features: Record<string, string | number | boolean>): Promise<TreePrediction>;
  questionTextFor(featureKey: string): string | undefined;
  synonymsFor(featureKey: string): string[];
}

export interface XrayAdapter {
  predict(imageUri: string): Promise<XrayResult>;
}

export interface CoughAdapter {
  predict(audioUri: string): Promise<CoughResult>;
}

// ---- Status surface (Settings §7 / Admin board §9.4) -----------------------

export interface ModelStatus {
  slot: SlotId;
  name: string;
  version: string | null;
  state: SlotState;
  stub: boolean;
}
