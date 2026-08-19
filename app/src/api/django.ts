// Typed Django REST client (PRD §5.2, contract frozen for later jobs).
//
// Hook-based so `getToken` comes from Clerk context. Every request mints a
// fresh short-lived JWT from the `backend` JWT template — NEVER cache the JWT
// in app code (Clerk template tokens expire in ~60 s; getToken refreshes).
// Later jobs add endpoint functions to the returned client.
//
// This module also owns the ONE hook-free POST used by the offline outboxes
// (`postQueued` below). They cannot call `request` — a queue flush runs outside
// React, so it has no hook context — but they must still send a bearer, or
// Django's global IsAuthenticated rejects every row forever. `TokenGetter` is
// the seam: the caller (a screen / the root layout) closes over Clerk's
// getToken and hands it down.
import { useCallback } from 'react';
import { useAuth } from '@clerk/clerk-expo';

import { ENV } from '@/config/env';
import type { TriageResult } from '@/triage/types';
import { ApiError, Me } from './types';

/** Body for POST /api/triage-sessions/ (camelCase wire, §8.5 → §11.1). */
export interface TriageSessionBody {
  sessionUuid: string;
  level: TriageResult['level'];
  rationale: string;
  specialtyHint: string | null;
  layerUsed: TriageResult['layerUsed'];
  redFlagHit: string | null;
  usedStub: boolean;
  llmMode: TriageResult['llmMode'];
  transcript: { role: string; text: string }[];
  coughResult: unknown | null;
}

/** Map a concluded TriageResult onto the Django upsert body (§8.5). */
export function triageResultToBody(result: TriageResult): TriageSessionBody {
  return {
    sessionUuid: result.sessionId,
    level: result.level,
    rationale: result.rationale,
    specialtyHint: result.specialtyHint,
    layerUsed: result.layerUsed,
    redFlagHit: result.redFlagHit,
    usedStub: result.usedStub,
    llmMode: result.llmMode,
    transcript: result.transcript,
    coughResult: null,
  };
}

/**
 * Mints a bearer for a hook-free queued POST. Supplied by the caller so the
 * outbox modules stay React-free; resolves `null` when nobody is signed in.
 * A call site wraps Clerk: `() => getToken({ template: 'backend' })` (§5.2).
 */
export type TokenGetter = () => Promise<string | null>;

/**
 * What the queue should do with a row after one delivery attempt.
 *   delivered — the server has it (2xx, or 409 "someone already claimed it").
 *   retry     — transient (no network, 5xx, 401 before sign-in, 408, 429).
 *   rejected  — the server refuses THIS payload (other 4xx); re-sending the
 *               identical bytes can never succeed, so the row is dead-lettered.
 */
export type QueuedPostOutcome = 'delivered' | 'retry' | 'rejected';

export interface QueuedPostResult {
  outcome: QueuedPostOutcome;
  /** HTTP status observed, or 0 when the request never reached the server. */
  status: number;
}

/**
 * POST one queued outbox row. Never throws — the queue branches on `outcome`.
 *
 * When `getToken` yields a token the request carries `Authorization: Bearer`,
 * which is what makes an outbox row deliverable at all. When it is absent or
 * resolves null the request goes out unauthenticated (the pre-auth behaviour,
 * still meaningful under DEMO_BYPASS); against a real Django that is a 401,
 * classified `retry` so the row survives until a session exists.
 */
export async function postQueued(
  endpoint: string,
  payload: unknown,
  getToken?: TokenGetter,
): Promise<QueuedPostResult> {
  // Demo mode: no live backend — treat as delivered so the queue never wedges.
  if (ENV.DEMO_BYPASS) return { outcome: 'delivered', status: 200 };

  let token: string | null = null;
  if (getToken) {
    try {
      token = await getToken();
    } catch {
      token = null; // token mint failed → same handling as signed-out
    }
  }

  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;

  let res: Response;
  try {
    res = await fetch(`${ENV.DJANGO_URL}${endpoint}`, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
    });
  } catch {
    return { outcome: 'retry', status: 0 };
  }

  if (res.ok || res.status === 409) return { outcome: 'delivered', status: res.status };
  const transient =
    res.status === 401 || res.status === 408 || res.status === 429 || res.status >= 500;
  return { outcome: transient ? 'retry' : 'rejected', status: res.status };
}

// Stable no-op token getter for DEMO_BYPASS. Must be module-level: an inline
// arrow would be a new identity every render, invalidating request/useCallback
// chains downstream and looping any useEffect that depends on them.
const DEMO_GET_TOKEN = async (_opts?: { template?: string }): Promise<string | null> => null;

export function useDjangoApi() {
  // DEMO_BYPASS runs with no ClerkProvider mounted, so useAuth() would throw.
  // Constant env flag → stable hook order for the session.
  const { getToken } = ENV.DEMO_BYPASS ? { getToken: DEMO_GET_TOKEN } : useAuth();

  const request = useCallback(
    async <T>(path: string, init: RequestInit = {}): Promise<T> => {
      // Demo bypass: no backend running — serve canned data so screens render.
      if (ENV.DEMO_BYPASS) {
        const { demoResponse } = await import('./demoData');
        const data = demoResponse(path, (init.method as string) ?? 'GET');
        if (data === null) throw new ApiError(404, `No demo data for ${path}`);
        return data as T;
      }
      let token: string | null = null;
      try {
        token = await getToken({ template: 'backend' }); // §5.2
      } catch {
        throw new ApiError(0, 'No network — sign-in token unavailable', true);
      }
      if (!token) throw new ApiError(401, 'Not signed in');

      let res: Response;
      try {
        res = await fetch(`${ENV.DJANGO_URL}${path}`, {
          ...init,
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
            ...init.headers,
          },
        });
      } catch {
        throw new ApiError(0, 'Network request failed', true);
      }

      if (!res.ok) {
        const body = await res.json().catch(() => ({}) as Record<string, unknown>);
        const detail =
          typeof body.detail === 'string' ? body.detail : `HTTP ${res.status}`;
        throw new ApiError(res.status, detail);
      }
      return res.json() as Promise<T>;
    },
    [getToken],
  );

  const postTriageSession = useCallback(
    (result: TriageResult) =>
      // 200 (idempotent re-POST) and 201 both count as success; `request`
      // resolves for any 2xx and throws otherwise.
      request<TriageSessionBody>('/api/triage-sessions/', {
        method: 'POST',
        body: JSON.stringify(triageResultToBody(result)),
      }),
    [request],
  );

  return {
    request,
    getMe: () => request<Me>('/api/auth/me/'),
    postTriageSession,
  };
}
