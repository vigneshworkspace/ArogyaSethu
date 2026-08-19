// Prescription-queue API client (`/api/prescriptions/`, PRD §11.2). Routed
// through useDjangoApi().request so DEMO_BYPASS serves it from
// src/api/demoData.ts and 403/404 surface as typed ApiErrors.
//
// RBAC (core.permissions): list/retrieve/create require a doctor OR pharmacy
// account; fill/reject are pharmacy-only. A PATIENT account gets 403 on every
// call here — the backend has no patient-facing prescription endpoint, so a
// patient screen must not call this hook and must never claim otherwise.
//
// Queue scope caveat (demo-scale, server-side): the queryset is NOT scoped to
// the caller's own pharmacy, so every pharmacy account sees every prescription;
// `pharmacy` is also not stamped on create. Do not present the queue as
// "your pharmacy's queue only".
//
// The list is DRF-paginated on the wire; `.results` is unwrapped here (same as
// src/api/admin.ts) so screens work with plain arrays. Server ordering is FIFO
// (oldest first) — the queue order is a contract, callers must NOT re-sort.
import { useCallback } from 'react';

import { useDjangoApi } from './django';
import type { Paginated, PrescriptionDto, PrescriptionStatus } from './types';

/** Filters for `GET /api/prescriptions/`. `search` matches patient/medication/doctor. */
export interface PrescriptionFilters {
  status?: PrescriptionStatus;
  search?: string;
}

/**
 * Body for `POST /api/prescriptions/`. `doctorName` is NOT derived from the
 * authenticated user server-side — pass it explicitly or the row is filed with
 * a blank prescriber.
 */
export interface NewPrescriptionInput {
  patientName: string;
  medication: string;
  quantity: number;
  /** Loose link to a clinical patient record — a STRING column, not a FK id. */
  patientId?: string;
  doctorName?: string;
  dosage?: string;
  instructions?: string;
}

// Same shape as the module-private helper in doctors.ts (kept private there, so
// not importable). No URL lib on RN — encodeURIComponent only.
function queryString(pairs: Record<string, string | undefined>): string {
  const parts = Object.entries(pairs)
    .filter((entry): entry is [string, string] => Boolean(entry[1]))
    .map(([key, value]) => `${key}=${encodeURIComponent(value)}`);
  return parts.length ? `?${parts.join('&')}` : '';
}

export function usePrescriptionsApi() {
  const { request } = useDjangoApi();

  /** The queue, FIFO. `listPrescriptions({ status: 'pending' })` is the
   *  pharmacy's open queue — there is no separate queue endpoint. */
  const listPrescriptions = useCallback(
    async (filters: PrescriptionFilters = {}): Promise<PrescriptionDto[]> =>
      (
        await request<Paginated<PrescriptionDto>>(
          `/api/prescriptions/${queryString({
            status: filters.status,
            search: filters.search,
          })}`,
        )
      ).results,
    [request],
  );

  const getPrescription = useCallback(
    (id: number | string) => request<PrescriptionDto>(`/api/prescriptions/${id}/`),
    [request],
  );

  /** File a new prescription into the queue (status defaults to `pending`). */
  const createPrescription = useCallback(
    (input: NewPrescriptionInput) =>
      request<PrescriptionDto>('/api/prescriptions/', {
        method: 'POST',
        body: JSON.stringify(input),
      }),
    [request],
  );

  /**
   * A refill is a NEW queue row copying an existing prescription — the backend
   * has no refill endpoint and a filled/rejected row is never reopened, so this
   * is a thin, honest wrapper over `POST /api/prescriptions/` (same RBAC:
   * doctor or pharmacy only). The returned row is a fresh `pending` record with
   * a new id, not the source row.
   */
  const refillPrescription = useCallback(
    (source: PrescriptionDto) =>
      createPrescription({
        patientName: source.patientName,
        medication: source.medication,
        quantity: source.quantity,
        patientId: source.patientId || undefined,
        doctorName: source.doctorName || undefined,
        dosage: source.dosage || undefined,
        instructions: source.instructions || undefined,
      }),
    [createPrescription],
  );

  /** Mark filled (pharmacy only). Does NOT decrement stock — billing the
   *  prescription through `createSale` in src/api/pharmacy.ts does that. */
  const fillPrescription = useCallback(
    (id: number | string) =>
      request<PrescriptionDto>(`/api/prescriptions/${id}/fill/`, { method: 'POST' }),
    [request],
  );

  const rejectPrescription = useCallback(
    (id: number | string) =>
      request<PrescriptionDto>(`/api/prescriptions/${id}/reject/`, { method: 'POST' }),
    [request],
  );

  return {
    listPrescriptions,
    getPrescription,
    createPrescription,
    refillPrescription,
    fillPrescription,
    rejectPrescription,
  };
}
