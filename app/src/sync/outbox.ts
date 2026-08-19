// Offline outbox for triage sessions (§14).
//
// On conclusion a triage screen calls persistTriageSession(result, cough):
//   - online  → POST /api/triage-sessions/ (idempotent upsert by sessionUuid).
//   - offline / server unreachable → the session is durably queued (deduped by
//     sessionUuid) and the call rejects so the screen shows "not saved — retry".
// Settings surfaces the pending count and a manual Retry (retryFailed()).
//
// Demo-safe: under ENV.DEMO_BYPASS there is no live Django, so a post is treated
// as delivered and the queue never wedges. Persistence uses src/lib/persist.ts
// (survived) instead of expo-sqlite so it works with no native module. Payloads
// are built with the frozen wire mapper from src/api/django.ts — D5 holds: only
// triage metadata + the cough result object (never audio) is ever sent.

import { triageResultToBody, type TriageSessionBody } from '@/api/django';
import { ENV } from '@/config/env';
import { getJson, setJson } from '@/lib/persist';
import type { AttachedCoughResult } from '@/triage/coughAttachment';
import type { TriageResult } from '@/triage/types';

const QUEUE_KEY = 'outbox:triage-sessions';
const TRIAGE_ENDPOINT = '/api/triage-sessions/';
// Django applies IsAuthenticated globally, so an unauthenticated POST 401s and the
// row would requeue forever. Callers pass a token getter; rows that exhaust this
// many attempts are dropped rather than retried until the end of time.
const MAX_ATTEMPTS = 8;

/** Mints a Clerk bearer for the queued POST. Clerk owns the session, so the token
 *  must be fetched at delivery time, never stored on the row. */
export type TokenGetter = () => Promise<string | null>;

export interface OutboxRow {
  id: string;
  endpoint: string;
  sessionUuid: string; // server upsert key → makes retries idempotent
  payload: TriageSessionBody;
  attempts: number;
  createdAt: string;
}

type Listener = () => void;
const listeners = new Set<Listener>();

function notify(): void {
  listeners.forEach((l) => {
    try {
      l();
    } catch {
      /* a bad subscriber must never break the queue */
    }
  });
}

/** Subscribe to queue mutations (Settings counter). Returns an unsubscribe fn. */
export function subscribeOutbox(cb: Listener): () => void {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

function readQueue(): OutboxRow[] {
  return getJson<OutboxRow[]>(QUEUE_KEY, []);
}

function writeQueue(rows: OutboxRow[]): void {
  setJson<OutboxRow[]>(QUEUE_KEY, rows);
  notify();
}

/** Number of triage sessions still waiting to sync. */
export async function getUnsyncedCount(): Promise<number> {
  return readQueue().length;
}

async function postRow(row: OutboxRow, getToken?: TokenGetter): Promise<boolean> {
  // Demo mode: no live backend — treat as delivered so the outbox stays empty.
  if (ENV.DEMO_BYPASS) return true;
  try {
    const token = getToken ? await getToken().catch(() => null) : null;
    const res = await fetch(`${ENV.DJANGO_URL}${row.endpoint}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(row.payload),
    });
    // 2xx (created/idempotent update) or 409 (duplicate) → server has it (§14).
    return res.ok || res.status === 409;
  } catch {
    return false;
  }
}

/**
 * Persist a concluded triage session. Resolves when delivered (or in demo),
 * rejects when it had to be queued for later sync (so the UI can show the
 * "not saved yet — retry" affordance). Idempotent per sessionUuid.
 */
export async function persistTriageSession(
  result: TriageResult,
  cough: AttachedCoughResult | null,
  getToken?: TokenGetter,
): Promise<void> {
  const payload: TriageSessionBody = { ...triageResultToBody(result), coughResult: cough };
  const row: OutboxRow = {
    id: `${result.sessionId}:${Date.now()}`,
    endpoint: TRIAGE_ENDPOINT,
    sessionUuid: result.sessionId,
    payload,
    attempts: 0,
    createdAt: new Date().toISOString(),
  };

  const delivered = await postRow(row, getToken);
  const current = readQueue();
  // Drop any earlier queued attempt for this same session (dedupe by uuid).
  const withoutThis = current.filter((r) => r.sessionUuid !== row.sessionUuid);

  if (delivered) {
    if (withoutThis.length !== current.length) writeQueue(withoutThis);
    return;
  }

  writeQueue([...withoutThis, { ...row, attempts: 1 }]);
  throw new Error('triage session queued for later sync');
}

/**
 * Attempt to deliver every queued row; keeps (and increments) the ones that fail.
 * A row that has failed MAX_ATTEMPTS times is dropped — without a cap a row the
 * server will never accept (malformed payload, revoked account) requeues forever
 * and the Settings counter only ever grows.
 */
export async function flush(getToken?: TokenGetter): Promise<void> {
  const rows = readQueue();
  if (rows.length === 0) return;
  const remaining: OutboxRow[] = [];
  for (const row of rows) {
    // eslint-disable-next-line no-await-in-loop -- sequential keeps ordering/idempotency simple
    const ok = await postRow(row, getToken);
    if (!ok && row.attempts + 1 < MAX_ATTEMPTS) {
      remaining.push({ ...row, attempts: row.attempts + 1 });
    }
  }
  writeQueue(remaining);
}

/** Reset attempt counters and re-flush (Settings "Retry"). */
export async function retryFailed(getToken?: TokenGetter): Promise<void> {
  const rows = readQueue();
  if (rows.length > 0) writeQueue(rows.map((r) => ({ ...r, attempts: 0 })));
  await flush(getToken);
}
