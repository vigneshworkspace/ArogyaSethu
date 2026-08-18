// Admin API client (PRD §11.2, §5.5; job-6 §Task 11). All calls go through
// useDjangoApi().request so DEMO_BYPASS serves them from src/api/demoData.ts.
// The user list and triage log are DRF-paginated on the wire; this hook unwraps
// `.results` so screens work with plain arrays.
import { useCallback } from 'react';

import { useDjangoApi } from './django';
import type { Paginated, UrgencyLevel } from './types';

// Re-exported so admin screens can `import { ..., type UrgencyLevel } from '@/api/admin'`.
export type { UrgencyLevel } from './types';

/** Aggregate dashboard counts (`GET /api/admin/stats/`). */
export interface AdminStats {
  triageLevels: Record<UrgencyLevel, number>;
  redFlagCount: number;
  layerUsage: Record<'L1' | 'L2' | 'L3' | 'fallback', number>;
  bookings: { total: number; booked: number; completed: number; cancelled: number };
  /** Prescriptions filled / total; null when there are no prescriptions yet. */
  fillRate: number | null;
}

/** A user row for the admin user-management screen (`GET /api/admin/users/`). */
export interface AdminUser {
  id: number;
  name: string;
  email: string;
  role: string;
  /** Null for users that never signed in through Clerk. */
  clerkId: string | null;
  dateJoined: string;
}

/** A triage-session row for the admin triage log (`GET /api/triage-sessions/`). */
export interface TriageSessionRow {
  sessionUuid: string;
  level: UrgencyLevel;
  layerUsed: 'L1' | 'L2' | 'L3' | 'fallback';
  usedStub: boolean;
  redFlagHit: string | null;
  createdAt: string;
}

export function useAdminApi() {
  const { request } = useDjangoApi();

  const getAdminStats = useCallback(
    () => request<AdminStats>('/api/admin/stats/'),
    [request],
  );

  const listUsers = useCallback(
    async (): Promise<AdminUser[]> =>
      (await request<Paginated<AdminUser>>('/api/admin/users/')).results,
    [request],
  );

  const setUserRole = useCallback(
    (userId: number, role: string) =>
      request<AdminUser>(`/api/admin/users/${userId}/role/`, {
        method: 'POST',
        body: JSON.stringify({ role }),
      }),
    [request],
  );

  const listTriageSessions = useCallback(
    async (): Promise<TriageSessionRow[]> =>
      (await request<Paginated<TriageSessionRow>>('/api/triage-sessions/')).results,
    [request],
  );

  return { getAdminStats, listUsers, setUserRole, listTriageSessions };
}
