// Module-scoped store for a cough screening result awaiting attachment to the
// next triage session (job-2 §8.5). The cough screen calls setPendingCough
// after an on-device analysis and navigates to triage; the triage screen peeks
// it on conclusion and clears it once persisted. Metadata only — raw audio is
// NEVER stored here (D5 privacy).

/** The cough-screen result attached to a triage session (metadata only). */
export interface AttachedCoughResult {
  coughResultId: string;
  riskIndicators: Record<string, number>;
  modelVersion: string;
  stub: boolean;
  createdAt: string;
}

let pending: AttachedCoughResult | null = null;

/** Stash a cough result to attach to the next triage session. */
export function setPendingCough(result: AttachedCoughResult): void {
  pending = result;
}

/** Read the pending cough result without consuming it. */
export function peekPendingCough(): AttachedCoughResult | null {
  return pending;
}

/** Drop the pending cough result (call after it is persisted). */
export function clearPendingCough(): void {
  pending = null;
}
