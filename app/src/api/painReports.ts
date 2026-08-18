// Pain-report client for the points marked on the 3D body (Pain Area screen).
//
// POST /api/pain-reports/ with {"points": [...], "note": ""} → 201. Contract
// frozen (§11.1); coords only, never the GLB model or a screenshot.
// usePainReportsApi() goes through useDjangoApi().request, so it inherits the
// DEMO_BYPASS short-circuit (see src/api/demoData.ts) and works offline in demo.
//
// persistPainReport() is the offline-capable path triage uses on conclusion: it
// mirrors persistTriageSession() in src/sync/outbox.ts exactly — same
// deliver-or-durably-queue contract, same "2xx or 409 means the server has it"
// rule, same dedupe-by-key so a retry can never stack duplicates. The queue
// lives here rather than in sync/outbox.ts because that module's row type is
// triage-specific; flushPainReports() is called next to its flush() from the
// app-init effect in app/_layout.tsx.
import { useCallback } from 'react';

import { ENV } from '@/config/env';
import { getJson, setJson } from '@/lib/persist';
import type { AttachedPainPoint } from '@/triage/painAttachment';
import { useDjangoApi } from './django';

const QUEUE_KEY = 'outbox:pain-reports';
const PAIN_ENDPOINT = '/api/pain-reports/';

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

function readQueue(): PainOutboxRow[] {
  return getJson<PainOutboxRow[]>(QUEUE_KEY, []);
}

function writeQueue(rows: PainOutboxRow[]): void {
  setJson<PainOutboxRow[]>(QUEUE_KEY, rows);
}

/** Number of pain reports still waiting to sync. */
export async function getUnsyncedPainCount(): Promise<number> {
  return readQueue().length;
}

async function postRow(row: PainOutboxRow): Promise<boolean> {
  // Demo mode: no live backend — treat as delivered so the queue stays empty.
  if (ENV.DEMO_BYPASS) return true;
  try {
    const res = await fetch(`${ENV.DJANGO_URL}${row.endpoint}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(row.payload),
    });
    // 2xx (created/idempotent update) or 409 (duplicate) → server has it (§14).
    return res.ok || res.status === 409;
  } catch {
    return false;
  }
}

/**
 * Persist the pain points marked for a triage session. Resolves when delivered
 * (or in demo), rejects when it had to be queued for later sync — so the screen
 * can keep the points and show the same "not saved yet — retry" affordance it
 * already shows for the session itself. Idempotent per `sessionUuid`.
 */
export async function persistPainReport(
  sessionUuid: string,
  points: AttachedPainPoint[],
  note = '',
): Promise<void> {
  const row: PainOutboxRow = {
    id: `${sessionUuid}:${Date.now()}`,
    endpoint: PAIN_ENDPOINT,
    sessionUuid,
    payload: { points, note },
    attempts: 0,
    createdAt: new Date().toISOString(),
  };

  const delivered = await postRow(row);
  const current = readQueue();
  // Drop any earlier queued attempt for this same session (dedupe by uuid).
  const withoutThis = current.filter((r) => r.sessionUuid !== row.sessionUuid);

  if (delivered) {
    if (withoutThis.length !== current.length) writeQueue(withoutThis);
    return;
  }

  writeQueue([...withoutThis, { ...row, attempts: 1 }]);
  throw new Error('pain report queued for later sync');
}

/** Attempt to deliver every queued row; keeps (and increments) the ones that fail. */
export async function flushPainReports(): Promise<void> {
  const rows = readQueue();
  if (rows.length === 0) return;
  const remaining: PainOutboxRow[] = [];
  for (const row of rows) {
    // eslint-disable-next-line no-await-in-loop -- sequential keeps ordering/idempotency simple
    const ok = await postRow(row);
    if (!ok) remaining.push({ ...row, attempts: row.attempts + 1 });
  }
  writeQueue(remaining);
}
