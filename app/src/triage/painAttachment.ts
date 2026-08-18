// Store for pain points placed on the 3D body (Pain Area screen) awaiting
// attachment to the next triage session. Mirrors coughAttachment.ts: triage
// peeks the points, shows an "attached" chip, and clears them on conclusion.
// Compact payload only (region + level + coords) — never the GLB model.
//
// Unlike coughAttachment this is PERSISTED (localStorage on web, in-memory
// elsewhere — see lib/persist.ts). A module-scoped variable loses every marked
// point the moment the user navigates away from Pain Area, backgrounds the app
// or reloads, which reads as "the app didn't save what I marked".
//
// ponytail: persist.ts is a best-effort key/value store, not SQLite. Pain points
// are a handful of numbers held for minutes; if a device has no localStorage the
// in-memory fallback still covers the navigate-away case, which is the one that
// actually bites. Move to expo-sqlite only if these ever need to outlive a
// process, e.g. once they sync to the backend through sync/outbox.ts.

import { getJson, removeItem, setJson } from '@/lib/persist';

import type { PainPoint } from '@/components/BodyModel3D.shared';

const STORAGE_KEY = 'triage.painPoints';

/** Flat shape carried into triage (and, later, to the doctor). */
export interface AttachedPainPoint {
  region: string;
  levelLabel: string;
  level: number;
  x: number;
  y: number;
  z: number;
}

/** Full editor state for the Pain Area screen (markers keep their normal). */
export function loadPainPoints(): PainPoint[] {
  return getJson<PainPoint[]>(STORAGE_KEY, []);
}

/** Persist the editor state. Called on every add/remove/clear. */
export function savePainPoints(points: PainPoint[]): void {
  if (points.length === 0) {
    removeItem(STORAGE_KEY);
    return;
  }
  setJson(STORAGE_KEY, points);
}

/** Read the pending points in the flat triage shape, or null if none. */
export function peekPendingPain(): AttachedPainPoint[] | null {
  const points = loadPainPoints();
  if (points.length === 0) return null;
  return points.map((p) => ({
    region: p.region,
    levelLabel: p.levelLabel,
    level: p.level,
    x: p.point.x,
    y: p.point.y,
    z: p.point.z,
  }));
}

/** Drop pending pain points (call once carried into a session). */
export function clearPendingPain(): void {
  removeItem(STORAGE_KEY);
}
