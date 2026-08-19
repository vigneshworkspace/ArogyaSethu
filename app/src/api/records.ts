// Health-records API client — the four patient-scoped clinical endpoints
// (`/api/health-records/`, `/api/medications/`, `/api/allergies/`,
// `/api/lab-results/`, PRD §11.2). Routed through useDjangoApi().request so
// DEMO_BYPASS serves them from src/api/demoData.ts.
//
// Server-side RBAC: a patient sees only their own rows, a doctor sees rows for
// patients they share a consultation with, a pharmacy account sees none. An
// empty array is a legitimate answer ("No records yet"), never an error.
//
// Filter query params are the DRF filterset names and stay snake/lower-case
// (`patient`, `active`, `abnormal`, `severity`) — the camelCase parser rewrites
// JSON bodies, NOT the query string.
//
// All four lists are DRF-paginated on the wire; `.results` is unwrapped here
// (same as src/api/admin.ts) so screens work with plain arrays.
import { useCallback } from 'react';

import { useDjangoApi } from './django';
import type {
  AllergyDto,
  AllergySeverity,
  HealthRecordDto,
  LabResultDto,
  MedicationDto,
  Paginated,
} from './types';

/** Every list of a patient's records, as one screen payload. */
export interface HealthRecordsBundle {
  visits: HealthRecordDto[];
  medications: MedicationDto[];
  allergies: AllergyDto[];
  labResults: LabResultDto[];
}

// Same shape as the module-private helper in doctors.ts (kept private there, so
// not importable). No URL lib on RN — encodeURIComponent only.
function queryString(pairs: Record<string, string | undefined>): string {
  const parts = Object.entries(pairs)
    .filter((entry): entry is [string, string] => Boolean(entry[1]))
    .map(([key, value]) => `${key}=${encodeURIComponent(value)}`);
  return parts.length ? `?${parts.join('&')}` : '';
}

/** `?patient=` is only needed when a doctor reads someone else's records; a
 *  patient's own rows are already the whole RBAC scope. */
const patientParam = (patientId?: number): string | undefined =>
  patientId === undefined ? undefined : String(patientId);

export function useHealthRecordsApi() {
  const { request } = useDjangoApi();

  /** Visit / encounter history, newest visit first (server ordering). */
  const listHealthRecords = useCallback(
    async (patientId?: number): Promise<HealthRecordDto[]> =>
      (
        await request<Paginated<HealthRecordDto>>(
          `/api/health-records/${queryString({ patient: patientParam(patientId) })}`,
        )
      ).results,
    [request],
  );

  /** Prescribed medications. `active` filters current vs. discontinued. */
  const listMedications = useCallback(
    async (options: { patientId?: number; active?: boolean } = {}): Promise<MedicationDto[]> =>
      (
        await request<Paginated<MedicationDto>>(
          `/api/medications/${queryString({
            patient: patientParam(options.patientId),
            active: options.active === undefined ? undefined : String(options.active),
          })}`,
        )
      ).results,
    [request],
  );

  const listAllergies = useCallback(
    async (
      options: { patientId?: number; severity?: AllergySeverity } = {},
    ): Promise<AllergyDto[]> =>
      (
        await request<Paginated<AllergyDto>>(
          `/api/allergies/${queryString({
            patient: patientParam(options.patientId),
            severity: options.severity,
          })}`,
        )
      ).results,
    [request],
  );

  /** Lab results, newest result date first. `abnormal` filters flagged rows. */
  const listLabResults = useCallback(
    async (options: { patientId?: number; abnormal?: boolean } = {}): Promise<LabResultDto[]> =>
      (
        await request<Paginated<LabResultDto>>(
          `/api/lab-results/${queryString({
            patient: patientParam(options.patientId),
            abnormal: options.abnormal === undefined ? undefined : String(options.abnormal),
          })}`,
        )
      ).results,
    [request],
  );

  /**
   * All four lists in parallel for a single Health Records screen. Rejects as
   * soon as any one request fails (Promise.all), so the screen renders ONE
   * error state rather than four partly-loaded sections that could read as a
   * complete record when it is not.
   */
  const getHealthRecordsBundle = useCallback(
    async (patientId?: number): Promise<HealthRecordsBundle> => {
      const [visits, medications, allergies, labResults] = await Promise.all([
        listHealthRecords(patientId),
        listMedications({ patientId }),
        listAllergies({ patientId }),
        listLabResults({ patientId }),
      ]);
      return { visits, medications, allergies, labResults };
    },
    [listHealthRecords, listMedications, listAllergies, listLabResults],
  );

  return {
    listHealthRecords,
    listMedications,
    listAllergies,
    listLabResults,
    getHealthRecordsBundle,
  };
}
