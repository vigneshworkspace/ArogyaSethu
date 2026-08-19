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

// ---------------------------------------------------------------------------
// Clinical records (`/api/patients/`, `/api/health-records/`,
// `/api/medications/`, `/api/allergies/`, `/api/lab-results/` — PRD §11.2).
// Every list endpoint is RBAC-scoped and DRF-paginated (`Paginated<T>`); the
// clients in api/patients.ts + api/records.ts unwrap `.results`.
// ---------------------------------------------------------------------------

/** A patient directory record. Blank-not-null strings arrive as `''`. */
export interface PatientDto {
  id: number;
  name: string;
  /** Medical record number, unique. */
  mrn: string;
  age: number;
  gender: string;
  location: string;
  phone: string;
  email: string;
}

/** A visit / encounter entry in a patient's history. */
export interface HealthRecordDto {
  id: number;
  /** Owning `PatientDto.id`. */
  patient: number;
  /** Calendar date `YYYY-MM-DD`. */
  visitDate: string;
  visitType: string;
  provider: string;
  diagnosis: string;
  summary: string;
}

/** A prescribed medication on a patient's chart. */
export interface MedicationDto {
  id: number;
  patient: number;
  name: string;
  dosage: string;
  frequency: string;
  prescribedBy: string;
  /** False once discontinued — the row is kept, not deleted. */
  active: boolean;
}

export type AllergySeverity = 'mild' | 'moderate' | 'severe';

export interface AllergyDto {
  id: number;
  patient: number;
  allergen: string;
  reaction: string;
  severity: AllergySeverity;
}

/** A lab result. `value` is a STRING column (holds "negative", "12.4", …). */
export interface LabResultDto {
  id: number;
  patient: number;
  testName: string;
  value: string;
  unit: string;
  referenceRange: string;
  /** Calendar date `YYYY-MM-DD`. */
  resultDate: string;
  /** Server-flagged out-of-range result. */
  abnormal: boolean;
}

// ---------------------------------------------------------------------------
// Pharmacy (`/api/prescriptions/`, `/api/inventory/`, `/api/sales/` — §11.2 /
// §23.3). DRF renders every Decimal as a STRING: money fields below are decimal
// strings on purpose — do NOT retype them as numbers.
// ---------------------------------------------------------------------------

export type PrescriptionStatus = 'pending' | 'filled' | 'rejected';

/** A prescription in the pharmacy queue (server ordering is FIFO). */
export interface PrescriptionDto {
  id: number;
  patientName: string;
  /** Loose link to a clinical patient record — a STRING column, not a FK id;
   *  `''` when unlinked. */
  patientId: string;
  doctorName: string;
  medication: string;
  dosage: string;
  quantity: number;
  instructions: string;
  status: PrescriptionStatus;
  createdAt: string;
}

/** A stock line in a pharmacy's inventory. */
export interface InventoryItemDto {
  id: number;
  name: string;
  brand: string;
  category: string;
  quantity: number;
  /** Decimal string, e.g. "45.00". */
  price: string;
  /** Decimal string, e.g. "12.00". */
  gstPercent: string;
  lowStockThreshold: number;
  /** Server-computed `quantity <= lowStockThreshold`. */
  isLowStock: boolean;
}

export type PaymentMode = 'cash' | 'upi' | 'card';

/** One billed line. Name/price/GST are snapshots taken at sale time. */
export interface SaleItemDto {
  id: number;
  /** `InventoryItemDto.id` this line was billed from. */
  inventoryItem: number;
  itemName: string;
  qty: number;
  unitPrice: string;
  gstPercent: string;
  lineTotal: string;
}

/** An immutable point-of-sale bill (§23.2 — no update/delete endpoint). */
export interface SaleDto {
  id: number;
  /** `INV-{pharmacyId}-{seq:05d}`. */
  billNumber: string;
  pharmacy: number;
  pharmacyName: string;
  /** Linked prescription id, or null for a walk-in sale. */
  prescription: number | null;
  customerName: string;
  customerPhone: string;
  paymentMode: PaymentMode;
  subtotal: string;
  taxTotal: string;
  discount: string;
  grandTotal: string;
  createdAt: string;
  items: SaleItemDto[];
}

/** Aggregate bill count + revenue (`GET /api/sales/summary/`). Pagination-safe. */
export interface SalesSummaryDto {
  count: number;
  /** Decimal string, e.g. "1840.50". */
  revenue: string;
}
