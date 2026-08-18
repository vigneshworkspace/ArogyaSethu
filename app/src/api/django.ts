// Typed Django REST client (PRD §5.2, contract frozen for later jobs).
//
// Hook-based so `getToken` comes from Clerk context. Every request mints a
// fresh short-lived JWT from the `backend` JWT template — NEVER cache the JWT
// in app code (Clerk template tokens expire in ~60 s; getToken refreshes).
// Later jobs add endpoint functions to the returned client.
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
