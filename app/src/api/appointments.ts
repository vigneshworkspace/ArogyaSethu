// Appointments API client (job-4 §Task 6/13). Booking, listing, detail and
// cancel — all routed through useDjangoApi().request so DEMO_BYPASS serves them
// offline from src/api/demoData.ts and 409/400/403 surface as typed ApiErrors.
import { useCallback } from 'react';

import { useDjangoApi } from './django';
import type { AppointmentDto, Paginated } from './types';

/** Body for `POST /api/appointments/`. `slotId` is omitted for instant video. */
export interface BookAppointmentInput {
  doctorId: number;
  slotId?: number;
  kind: 'scheduled' | 'instant_video';
  triageSessionUuid?: string;
}

export function useAppointmentsApi() {
  const { request } = useDjangoApi();

  const bookAppointment = useCallback(
    (input: BookAppointmentInput) =>
      request<AppointmentDto>('/api/appointments/', {
        method: 'POST',
        body: JSON.stringify(input),
      }),
    [request],
  );

  const listAppointments = useCallback(
    () => request<Paginated<AppointmentDto>>('/api/appointments/'),
    [request],
  );

  const getAppointment = useCallback(
    (id: number | string) => request<AppointmentDto>(`/api/appointments/${id}/`),
    [request],
  );

  const cancelAppointment = useCallback(
    (id: number | string) =>
      request<AppointmentDto>(`/api/appointments/${id}/cancel/`, { method: 'POST' }),
    [request],
  );

  return { bookAppointment, listAppointments, getAppointment, cancelAppointment };
}
