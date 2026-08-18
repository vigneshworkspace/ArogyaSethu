// L2 tree adapter (job-2 §8). The real ML decision tree is out of scope; this
// module ships only the stub adapter, which always reports confidence 0 so the
// orchestrator falls through to L3. When a real tree model is downloaded,
// modelManager.getTreeAdapter() supplies a drop-in replacement of the same
// TreeAdapter shape.

import type { FeatureMap, UrgencyLevel } from './types';

/** One L2 prediction. `confidence` in 0..1; the stub always returns 0. */
export interface TreePrediction {
  confidence: number;
  level: UrgencyLevel | null;
  specialtyHint: string | null;
  /** True when produced by the stub (no real model bundled). */
  stub: boolean;
}

/** The L2 tree adapter contract. */
export interface TreeAdapter {
  readonly version: string;
  classify(features: FeatureMap): TreePrediction;
}

/**
 * Create the L2 stub adapter. It never has enough confidence to conclude
 * (confidence 0), so every session falls through to the L3 engine.
 */
export function createTreeAdapter(): TreeAdapter {
  return {
    version: '0.0.0-stub',
    classify(_features: FeatureMap): TreePrediction {
      return { confidence: 0, level: null, specialtyHint: null, stub: true };
    },
  };
}
