// Pain-report client for the points marked on the 3D body (Pain Area screen).
//
// POST /api/pain-reports/ with {"points": [...], "note": ""} → 201. Contract
// frozen (§11.1); coords only, never the GLB model or a screenshot. The endpoint
// is real (backend/clinical/views.py PainReportViewSet) and stamps
// `user=request.user` on create, so a bearer is MANDATORY — an unauthenticated
// POST is a permanent 401, never a saved report.
// usePainReportsApi() goes through useDjangoApi().request, so it inherits both
// the bearer and the DEMO_BYPASS short-circuit (see src/api/demoData.ts).
//
// persistPainReport() is the offline-capable path triage uses on conclusion: it
// mirrors persistTriageSession() in src/sync/outbox.ts exactly — same
// deliver-or-durably-queue contract, same `postQueued` transport (so both send
// the same Authorization header), same dedupe-by-key so a retry can never stack
// duplicates, same attempt cap / dead-letter so a doomed row cannot loop.
// The queue lives here rather than in sync/outbox.ts because that module's row
// type is triage-specific; flushPainReports() is called next to its flush() from
// the app-init effect in app/_layout.tsx.
//
// Import direction is one-way: sync/outbox.ts imports the counters + subscriber
// below so Settings' single "unsynced" figure covers pain rows too. This module
// must therefore NEVER import from sync/outbox.ts (that would be a cycle).
//
// TODO(job): persistPainReport() has no caller yet — the triage screen still
// drops the marked points via clearPendingPain() on conclusion. Until that call
// site lands, flushPainReports() legitimately flushes an empty queue.
import { useCallback } from 'react';

import { getJson, setJson } from '@/lib/persist';
import type { AttachedPainPoint } from '@/triage/painAttachment';
import { postQueued, useDjangoApi, type TokenGetter } from './django';

const QUEUE_KEY = 'outbox:pain-reports';
const PAIN_ENDPOINT = '/api/pain-reports/';

/** Give up on a row after this many failed deliveries (see OutboxRow.dead). */
const MAX_ATTEMPTS = 8;

/** camelCase wire body for POST /api/pain-reports/. */
export interface PainReportBody {
  points: AttachedPainPoint[];
  note: string;
}

interface PainOutboxRow {
  id: string;
  endpoint: string;
  /** Dedupe key: the triage session these points were marked for (§14). */
  sessionUuid: string;
  payload: PainReportBody;
  attempts: number;
  createdAt: string;
  /** Delivery abandoned (cap hit, or the server rejected the payload). Skipped
   *  by flushPainReports() forever; revived by retryFailedPainReports(). Still
   *  counted as unsynced — an abandoned row must never look like a success. */
  dead?: boolean;
  /** Last status seen (0 = the request never reached the server). */
  lastStatus?: number;
}

export function usePainReportsApi() {
  const { request } = useDjangoApi();

  const postPainReport = useCallback(
    (points: AttachedPainPoint[], note = '') =>
      request<PainReportBody>(PAIN_ENDPOINT, {
        method: 'POST',
        body: JSON.stringify({ points, note } satisfies PainReportBody),
      }),
    [request],
  );

  return { postPainReport };
}

// ---- Offline queue (mirrors src/sync/outbox.ts) -----------------------------

type Listener = () => void;
const listeners = new Set<Listener>();

/** Subscribe to pain-queue mutations. sync/outbox.ts chains its own subscribers
 *  onto this so the Settings counter reacts to pain rows as well. */
export function subscribePainOutbox(cb: Listener): () => void {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

function readQueue(): PainOutboxRow[] {
  return getJson<PainOutboxRow[]>(QUEUE_KEY, []);
}

function writeQueue(rows: PainOutboxRow[]): void {
  setJson<PainOutboxRow[]>(QUEUE_KEY, rows);
  listeners.forEach((l) => {
    try {
      l();
    } catch {
      /* a bad subscriber must never break the queue */
    }
  });
}

/** Number of pain reports still waiting to sync (dead-lettered rows included —
 *  they are unsynced, and hiding them would fake a success). */
export async function getUnsyncedPainCount(): Promise<number> {
  return readQueue().length;
}

/** Of those, how many delivery has been abandoned on (needs a manual Retry). */
export async function getDeadPainCount(): Promise<number> {
  return readQueue().filter((r) => r.dead === true).length;
}

/** Apply one failed attempt to a row: count it, remember why, retire it once
 *  the cap is hit or the server rejected the payload outright. */
function settleFailure(
  row: PainOutboxRow,
  outcome: 'retry' | 'rejected',
  status: number,
): PainOutboxRow {
  const attempts = row.attempts + 1;
  return {
    ...row,
    attempts,
    lastStatus: status,
    dead: outcome === 'rejected' || attempts >= MAX_ATTEMPTS,
  };
}

/**
 * Persist the pain points marked for a triage session. Resolves when delivered
 * (or in demo), rejects when it had to be queued for later sync — so the screen
 * can keep the points and show the same "not saved yet — retry" affordance it
 * already shows for the session itself. Idempotent per `sessionUuid`.
 *
 * Pass `getToken` (Clerk, `backend` template) or the POST goes out with no
 * bearer and Django answers 401 — i.e. it can only ever queue.
 */
export async function persistPainReport(
  sessionUuid: string,
  points: AttachedPainPoint[],
  note = '',
  getToken?: TokenGetter,
): Promise<void> {
  const row: PainOutboxRow = {
    id: `${sessionUuid}:${Date.now()}`,
    endpoint: PAIN_ENDPOINT,
    sessionUuid,
    payload: { points, note },
    attempts: 0,
    createdAt: new Date().toISOString(),
  };

  const { outcome, status } = await postQueued(row.endpoint, row.payload, getToken);
  const current = readQueue();
  // Drop any earlier queued attempt for this same session (dedupe by uuid).
  const withoutThis = current.filter((r) => r.sessionUuid !== row.sessionUuid);

  if (outcome === 'delivered') {
    if (withoutThis.length !== current.length) writeQueue(withoutThis);
    return;
  }

  writeQueue([...withoutThis, settleFailure(row, outcome, status)]);
  throw new Error(`pain report queued for later sync (status ${status})`);
}

/** Attempt to deliver every live queued row; keeps (and counts) the ones that
 *  fail, and leaves dead-lettered rows untouched so they cannot loop. */
export async function flushPainReports(getToken?: TokenGetter): Promise<void> {
  const rows = readQueue();
  if (rows.every((r) => r.dead === true)) return; // nothing worth attempting
  const next: PainOutboxRow[] = [];
  for (const row of rows) {
    if (row.dead === true) {
      next.push(row);
      continue;
    }
    // eslint-disable-next-line no-await-in-loop -- sequential keeps ordering/idempotency simple
    const { outcome, status } = await postQueued(row.endpoint, row.payload, getToken);
    if (outcome === 'delivered') continue;
    next.push(settleFailure(row, outcome, status));
  }
  writeQueue(next);
}

/** Reset attempt counters (reviving dead-lettered rows) and re-flush. Driven by
 *  the Settings "Retry" button via sync/outbox.ts retryFailed(). */
export async function retryFailedPainReports(getToken?: TokenGetter): Promise<void> {
  const rows = readQueue();
  if (rows.length > 0) {
    writeQueue(rows.map((r) => ({ ...r, attempts: 0, dead: false })));
  }
  await flushPainReports(getToken);
}
