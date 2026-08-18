// L2 tree manifest + feature extraction (job-2 §8). The stub manifest is parsed
// from the generated JSON constant (single source of truth — synced from
// app/assets/models/triage-tree.stub-manifest.v1.json). Feature extraction turns
// a free-text utterance into the manifest's feature vector so both the L2 tree
// and the L3 request carry structured signal.

import { TRIAGE_TREE_STUB_MANIFEST_JSON } from './manifest.generated';
import type { FeatureMap } from './types';

export type FeatureEncoding = 'bool' | 'number';

/** The tree model manifest (input schema + question/synonym metadata). */
export interface TriageManifest {
  slot: string;
  name: string;
  version: string;
  files: string[];
  minRamMb: number;
  input: {
    featureOrder: string[];
    encodings: Record<string, FeatureEncoding>;
  };
  labels: Record<string, unknown>;
  questionText: Record<string, string>;
  synonyms: Record<string, string[]>;
}

/** The bundled stub manifest (parsed from the generated JSON). */
export const STUB_MANIFEST: TriageManifest = JSON.parse(
  TRIAGE_TREE_STUB_MANIFEST_JSON,
) as TriageManifest;

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

/** Parse a duration in days from phrases like "for 3 days" / "2 weeks" / "a month". */
function extractDurationDays(hay: string): number | null {
  const m = hay.match(/(\d+)\s*(day|days|week|weeks|month|months)\b/);
  if (m) {
    const n = Number(m[1]);
    const unit = m[2];
    if (unit.startsWith('week')) return n * 7;
    if (unit.startsWith('month')) return n * 30;
    return n;
  }
  const a = hay.match(/\ba\s+(day|week|month)\b/);
  if (a) {
    if (a[1] === 'week') return 7;
    if (a[1] === 'month') return 30;
    return 1;
  }
  return null;
}

/** Parse a 0–10 pain severity from phrases like "8/10" / "pain is 7" / "severity 9". */
function extractPainSeverity(hay: string): number | null {
  let m = hay.match(/(\d{1,2})\s*(?:\/|\s*out\s+of\s*)\s*10\b/);
  if (m) return clamp(Number(m[1]), 0, 10);
  m = hay.match(/\b(?:pain|severity|hurts?|ache|sore)\b[^0-9]{0,15}(\d{1,2})\b/);
  if (m) return clamp(Number(m[1]), 0, 10);
  return null;
}

function extractNumberFor(feature: string, hay: string): number | null {
  if (feature === 'duration_days') return extractDurationDays(hay);
  if (feature === 'pain_severity') return extractPainSeverity(hay);
  return null;
}

/**
 * Extract manifest features from a free-text utterance (§8). Boolean features
 * flip true when any synonym appears; numeric features are pulled from known
 * patterns. Features accumulate across turns — a value is never downgraded, so
 * pass the prior FeatureMap in.
 */
export function extractFeatures(
  manifest: TriageManifest,
  text: string,
  prior: FeatureMap = {},
): FeatureMap {
  const hay = text.toLowerCase();
  const out: FeatureMap = { ...prior };

  for (const feature of manifest.input.featureOrder) {
    const encoding = manifest.input.encodings[feature];
    if (encoding === 'bool') {
      const synonyms = manifest.synonyms[feature] ?? [feature.replace(/_/g, ' ')];
      if (synonyms.some((s) => hay.includes(s.toLowerCase()))) {
        out[feature] = true;
      }
    } else if (encoding === 'number') {
      const value = extractNumberFor(feature, hay);
      if (value !== null) out[feature] = value;
    }
  }

  return out;
}
