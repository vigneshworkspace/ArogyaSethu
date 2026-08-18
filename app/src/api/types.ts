// Shared Django REST DTOs + the ApiError transport error, in camelCase to match
// the backend's global djangorestframework-camel-case renderer (PRD §11.2). Every
// api-client module (django/useMe/demoData/admin/appointments/doctors/video)
// imports its wire shapes from here so there is one source of truth per contract.

/** Triage urgency levels (PRD §8). Mirrors `@/theme/urgency`'s union exactly. */
export type UrgencyLevel = 'RED' | 'YELLOW' | 'GREEN' | 'BLUE';

/**
 * Transport-level error thrown by `useDjangoApi().request` and friends. Screens
 * branch on `status` (e.g. 409/400/403/503) and render `detail` verbatim;
 * `offline` distinguishes "device/network can't reach the server" from an HTTP
 * error the server actually returned (see `MeCard`, job-1 §Task 16).
 */
export class ApiError extends Error {
  readonly status: number;
  readonly detail: string;
  readonly offline: boolean;

  constructor(status: number, detail: string, offline = false) {
    super(detail);
    this.name = 'ApiError';
    this.status = status;
    this.detail = detail;
    this.offline = offline;
    // Restore the prototype chain so `instanceof ApiError` survives transpilation
    // to ES5/ES2015 targets (extending built-ins otherwise breaks it).
    Object.setPrototypeOf(this, ApiError.prototype);
  }
}

/** Authenticated user (`GET /api/auth/me/`, job-1 §Task 16). */
export interface Me {
  id: number;
  name: string;
  email: string;
  role: 'patient' | 'doctor' | 'pharmacy' | 'admin';
  /** Non-null once Clerk auto-provision / email-link has run. */
  clerkId: string | null;
  initials: string;
}

/** DRF default page envelope (`{count,next,previous,results}`). */
export interface Paginated<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

/** A bookable slot on a doctor's calendar (job-4 §Task 2). ISO strings are UTC. */
export interface SlotDto {
  id: number;
  /** Local calendar date `YYYY-MM-DD`. */
  date: string;
  /** Wall-clock start `HH:MM`. */
  startTime: string;
  /** Wall-clock end `HH:MM`. */
  endTime: string;
  /** UTC instant (with `Z`). */
  startsAt: string;
  /** UTC instant (with `Z`). */
  endsAt: string;
  status: 'free' | 'booked';
}

/** A doctor directory entry (job-4 §Task 2). `rating` is a decimal string. */
export interface DoctorDto {
  id: number;
  name: string;
  speciality: string;
  hospitalName: string;
  city: string;
  pincode: string;
  rating: string;
  status: string;
}

/** A ranked match result: a doctor plus their soonest free slot (or null). */
export interface DoctorMatchDto extends DoctorDto {
  nextFreeSlot: { slotId: number; startsAt: string; endsAt: string } | null;
}

/** Concluded-triage summary attached to an appointment (job-4 §Task 2). */
export interface TriageSummaryDto {
  sessionUuid: string;
  level: UrgencyLevel;
  rationale: string;
  specialtyHint: string | null;
  createdAt: string;
}

/** One line of a triage conversation transcript. */
export interface TranscriptTurn {
  role: 'patient' | 'assistant';
  text: string;
}

/** An appointment (job-4 §Task 2). `slot` is null for instant-video calls. */
export interface AppointmentDto {
  id: number;
  kind: 'scheduled' | 'instant_video';
  status: 'booked' | 'completed' | 'cancelled';
  /** Deterministic Agora channel, `arogya-appt-{id}`. */
  channelName: string;
  createdAt: string;
  doctor: DoctorMatchDto | DoctorDto;
  slot: SlotDto | null;
  patientName: string;
  triageSummary: TriageSummaryDto | null;
  /** Only present on the appointment DETAIL payload. */
  triageTranscript?: TranscriptTurn[] | null;
}

/** Agora RTC join credentials (`POST /api/video/token/`, job-4 §Task 7). */
export interface VideoTokenDto {
  appId: string;
  channelName: string;
  uid: number;
  token: string;
  /** Unix epoch seconds at which the token expires. */
  expireAt: number;
}
