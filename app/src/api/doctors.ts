// Doctors API client (job-4 §Task 6/11/12). Match/list, doctor detail and slot
// windows — routed through useDjangoApi().request (DEMO_BYPASS serves them from
// src/api/demoData.ts). Server ranking of `matchDoctors` is a contract: callers
// must NOT re-sort. Query strings are built with encodeURIComponent (no URL lib).
import { useCallback } from 'react';

import { useDjangoApi } from './django';
import type { DoctorDto, DoctorMatchDto, SlotDto } from './types';

/** Filters for `GET /api/doctors/match/`. Empty fields are omitted from the URL. */
export interface MatchDoctorsParams {
  speciality?: string;
  city?: string;
  pincode?: string;
}

function queryString(pairs: Record<string, string | undefined>): string {
  const parts = Object.entries(pairs)
    .filter((entry): entry is [string, string] => Boolean(entry[1]))
    .map(([key, value]) => `${key}=${encodeURIComponent(value)}`);
  return parts.length ? `?${parts.join('&')}` : '';
}

export function useDoctorsApi() {
  const { request } = useDjangoApi();

  const matchDoctors = useCallback(
    (params: MatchDoctorsParams = {}) =>
      request<DoctorMatchDto[]>(
        `/api/doctors/match/${queryString({
          speciality: params.speciality,
          city: params.city,
          pincode: params.pincode,
        })}`,
      ),
    [request],
  );

  const getDoctor = useCallback(
    (id: number | string) => request<DoctorDto>(`/api/doctors/${id}/`),
    [request],
  );

  const getSlots = useCallback(
    (id: number | string, from: string, to: string) =>
      request<SlotDto[]>(`/api/doctors/${id}/slots/${queryString({ from, to })}`),
    [request],
  );

  return { matchDoctors, getDoctor, getSlots };
}
