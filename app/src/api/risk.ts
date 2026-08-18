// Risk-prediction client for the multi-disease Risk Screener.
//
// POST /api/predict/{disease}/ with the clinical features and get back a
// camelCase risk result. Goes through useDjangoApi().request, so it inherits the
// DEMO_BYPASS short-circuit (see src/api/demoData.ts) and works offline in demo.
import { useCallback } from 'react';

import { useDjangoApi } from './django';

/** camelCase wire shape returned by POST /api/predict/{disease}/. */
export interface RiskResult {
  disease: string;
  /** Probability in the 0..1 range. */
  risk: number;
  level: 'low' | 'moderate' | 'high';
  /** Human-readable drivers of the score, most important first. */
  topFactors: string[];
  modelVersion: string;
  /** True when served by the canned/stub model rather than a real one. */
  stub: boolean;
}

/** Feature values submitted for a prediction (numbers or yes/no flags). */
export type RiskFeatures = Record<string, number | boolean>;

export function useRiskApi() {
  const { request } = useDjangoApi();

  const predict = useCallback(
    (disease: string, features: RiskFeatures) =>
      request<RiskResult>(`/api/predict/${disease}/`, {
        method: 'POST',
        body: JSON.stringify({ features }),
      }),
    [request],
  );

  return { predict };
}
