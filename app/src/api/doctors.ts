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

// ---------------------------------------------------------------------------
// Speciality vocabulary — ONE place, because three layers disagree.
//
// `GET /api/doctors/match/?speciality=` filters EXACT (clinical/views.py
// `filter(speciality=...)`), the directory is seeded with values like
// "General Practitioner" / "Orthopedic Surgeon", and the triage layers emit
// their own words ("General Physician", "Orthopedic", "Pulmonologist", "ENT").
// Sending a hint through unmapped returns zero doctors, which reads as "no
// doctors" instead of "wrong word" — so every hint is funnelled through
// canonicalSpeciality() before it reaches a query string.
// ---------------------------------------------------------------------------

/** The seeded directory vocabulary (backend seed_demo.py). Used for the filter
 *  chips and as the default `known` set for {@link canonicalSpeciality}. */
export const DOCTOR_SPECIALITIES = [
  'General Practitioner',
  'Cardiologist',
  'Neurologist',
  'Pediatrician',
  'Dermatologist',
  'Orthopedic Surgeon',
  'Oncologist',
  'Gastroenterologist',
] as const;

/** Words that mean the same speciality but share no prefix, so the morphology
 *  rule below cannot connect them ("physician" ≠ "practitioner"). One row per
 *  speciality; a hint and a directory value match when they land on the row. */
const SYNONYMS: readonly (readonly string[])[] = [
  ['general', 'family', 'primary', 'physician', 'practitioner', 'internal', 'medicine', 'gp'],
  ['cardio', 'heart', 'cardiac'],
  ['neuro', 'brain', 'nerve'],
  ['pediatr', 'paediatr', 'child', 'infant'],
  ['derm', 'skin'],
  ['ortho', 'bone', 'joint', 'fracture', 'musculoskeletal'],
  ['onco', 'cancer', 'tumour', 'tumor'],
  ['gastro', 'stomach', 'digest', 'bowel'],
  ['pulmo', 'lung', 'respiratory', 'chest'],
  ['ent', 'otolaryng', 'ear', 'nose', 'throat'],
  ['gyn', 'obstetric', 'maternity'],
  ['psych', 'mental'],
  ['ophthal', 'eye', 'optom'],
  ['uro', 'kidney', 'renal', 'nephro'],
  ['endocrin', 'diabet', 'thyroid'],
];

/** Lowercase word tokens — digits/punctuation are separators. */
function tokens(value: string): string[] {
  return value.toLowerCase().split(/[^a-z]+/).filter(Boolean);
}

/** True when two tokens share a ≥6-char prefix ("cardiology"/"cardiologist",
 *  "orthopedic"/"orthopedics"). Catches -ology/-ologist morphology with no
 *  table to maintain. */
function sameStem(a: string, b: string): boolean {
  const n = Math.min(a.length, b.length, 6);
  return n === 6 && a.slice(0, 6) === b.slice(0, 6);
}

/** The synonym rows a set of tokens touches (by token prefix, never substring —
 *  "gastroenterologist" must not count as an "ent" hit). */
function synonymRows(words: string[]): Set<number> {
  const hit = new Set<number>();
  SYNONYMS.forEach((row, i) => {
    if (row.some((stem) => words.some((w) => w.startsWith(stem)))) hit.add(i);
  });
  return hit;
}

/**
 * Resolve a free-text speciality hint to a value the backend actually holds, or
 * `null` when the directory has nothing like it.
 *
 * `null` is a real answer and callers must honour it: query WITHOUT a speciality
 * filter and say so, rather than sending an unmatched word and rendering the
 * resulting empty list as "no doctors". Pass `known` (the specialities actually
 * seen in a response) so the mapping tracks the live directory instead of the
 * seed list.
 */
export function canonicalSpeciality(
  raw: string,
  known: readonly string[] = DOCTOR_SPECIALITIES,
): string | null {
  const query = raw.trim();
  if (!query) return null;

  const exact = known.find((k) => k.toLowerCase() === query.toLowerCase());
  if (exact) return exact;

  const words = tokens(query);
  if (words.length === 0) return null;

  const stemmed = known.find((k) => tokens(k).some((kw) => words.some((w) => sameStem(kw, w))));
  if (stemmed) return stemmed;

  const rows = synonymRows(words);
  if (rows.size === 0) return null;
  return known.find((k) => [...synonymRows(tokens(k))].some((i) => rows.has(i))) ?? null;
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
