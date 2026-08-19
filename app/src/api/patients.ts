// Patients API client (`/api/patients/`, PRD §11.2). All calls go through
// useDjangoApi().request so DEMO_BYPASS serves them from src/api/demoData.ts and
// 403/404 surface as typed ApiErrors.
//
// The endpoint is RBAC-scoped server-side, so a caller never filters by role
// itself: a doctor sees only patients they share a consultation with, a patient
// sees only their own record, a pharmacy account sees an empty list. An empty
// array is therefore a legitimate answer (no consultations yet) and must render
// as an honest empty state, not an error.
//
// The list is DRF-paginated on the wire; `.results` is unwrapped here (same as
// src/api/admin.ts) so screens work with plain arrays.
import { useCallback } from 'react';

import { useDjangoApi } from './django';
import type { Paginated, PatientDto } from './types';

// Same shape as the module-private helper in doctors.ts (kept private there, so
// not importable). No URL lib on RN — encodeURIComponent only.
function queryString(pairs: Record<string, string | undefined>): string {
  const parts = Object.entries(pairs)
    .filter((entry): entry is [string, string] => Boolean(entry[1]))
    .map(([key, value]) => `${key}=${encodeURIComponent(value)}`);
  return parts.length ? `?${parts.join('&')}` : '';
}

export function usePatientsApi() {
  const { request } = useDjangoApi();

  /** Patient directory visible to the caller. `search` matches name/MRN/location. */
  const listPatients = useCallback(
    async (search?: string): Promise<PatientDto[]> =>
      (await request<Paginated<PatientDto>>(`/api/patients/${queryString({ search })}`))
        .results,
    [request],
  );

  /** One patient record. 404 when the id is outside the caller's RBAC scope. */
  const getPatient = useCallback(
    (id: number | string) => request<PatientDto>(`/api/patients/${id}/`),
    [request],
  );

  return { listPatients, getPatient };
}
