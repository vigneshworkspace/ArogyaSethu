// L1 red-flag matcher (job-2 §8.3). The rules are loaded from the generated
// YAML constant (single source of truth — synced from app/assets/rules/
// redflags.v1.yaml by scripts/sync-rules.mjs), so editing the YAML + resyncing
// is the only way to change the on-device emergency rules.

import { load } from 'js-yaml';

import { REDFLAGS_YAML } from './redflags.generated';

/** A single red-flag rule. Matches when the utterance contains any `any`
 *  phrase, AND — when `withAny` is present — also one of those phrases. */
export interface RedFlagRule {
  id: string;
  any: string[];
  withAny?: string[];
}

interface RawRule {
  id: string;
  any?: string[];
  with_any?: string[];
}
interface RawDoc {
  version?: number;
  rules?: RawRule[];
}

function loadRules(): RedFlagRule[] {
  const doc = (load(REDFLAGS_YAML) ?? {}) as RawDoc;
  return (doc.rules ?? []).map((r) => ({
    id: r.id,
    any: r.any ?? [],
    ...(r.with_any ? { withAny: r.with_any } : {}),
  }));
}

/** The default rule set (parsed from the generated YAML). */
export const DEFAULT_RULES: RedFlagRule[] = loadRules();

function normalize(text: string): string {
  return text.toLowerCase();
}

/**
 * Match a patient utterance against the red-flag rules (§8.3). Returns the id
 * of the first matching rule, or null. Case-insensitive substring matching —
 * runs fully on-device with no network.
 */
export function matchRedFlag(
  text: string,
  rules: RedFlagRule[] = DEFAULT_RULES,
): string | null {
  const hay = normalize(text);
  for (const rule of rules) {
    const anyHit = rule.any.some((phrase) => hay.includes(normalize(phrase)));
    if (!anyHit) continue;
    if (rule.withAny && rule.withAny.length > 0) {
      const withHit = rule.withAny.some((phrase) => hay.includes(normalize(phrase)));
      if (!withHit) continue;
    }
    return rule.id;
  }
  return null;
}
