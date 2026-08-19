// Demo-mode canned responses. When ENV.DEMO_BYPASS is on there is no Django
// backend running, so useDjangoApi().request() short-circuits to these instead
// of hitting the network (which would hang/401 and leave every data screen
// stuck on a spinner). OFF by default; never used in a real build.
import type {
  AllergyDto,
  AppointmentDto,
  DoctorDto,
  DoctorMatchDto,
  HealthRecordDto,
  InventoryItemDto,
  LabResultDto,
  MedicationDto,
  Me,
  Paginated,
  PatientDto,
  PrescriptionDto,
  SaleDto,
  SalesSummaryDto,
  SlotDto,
  TriageSummaryDto,
  VideoTokenDto,
} from './types';
import type { AdminStats, AdminUser, TriageSessionRow } from './admin';

const paginate = <T>(results: T[]): Paginated<T> => ({
  count: results.length,
  next: null,
  previous: null,
  results,
});

const doctorA: DoctorDto = {
  id: 1, name: 'Dr. Alexander Bennett', speciality: 'Cardiology',
  hospitalName: 'Metro General Hospital', city: 'Metropolis', pincode: '100001',
  rating: '4.8', status: 'available',
};
const doctorB: DoctorDto = {
  id: 2, name: 'Dr. Sara Lehner', speciality: 'General Medicine',
  hospitalName: 'Riverside Clinic', city: 'Metropolis', pincode: '100002',
  rating: '4.6', status: 'available',
};

const slots: SlotDto[] = [
  { id: 11, date: '2026-07-15', startTime: '09:00', endTime: '09:30', startsAt: '2026-07-15T09:00:00Z', endsAt: '2026-07-15T09:30:00Z', status: 'free' },
  { id: 12, date: '2026-07-15', startTime: '09:30', endTime: '10:00', startsAt: '2026-07-15T09:30:00Z', endsAt: '2026-07-15T10:00:00Z', status: 'free' },
  { id: 13, date: '2026-07-15', startTime: '10:00', endTime: '10:30', startsAt: '2026-07-15T10:00:00Z', endsAt: '2026-07-15T10:30:00Z', status: 'booked' },
];

const matches: DoctorMatchDto[] = [
  { ...doctorA, nextFreeSlot: { slotId: 11, startsAt: '2026-07-15T09:00:00Z', endsAt: '2026-07-15T09:30:00Z' } },
  { ...doctorB, nextFreeSlot: { slotId: 21, startsAt: '2026-07-15T11:00:00Z', endsAt: '2026-07-15T11:30:00Z' } },
];

const triageSummary: TriageSummaryDto = {
  sessionUuid: 'demo-sess-1', level: 'YELLOW',
  rationale: 'Persistent fever for 3 days with mild cough.',
  specialtyHint: 'General Medicine', createdAt: '2026-07-14T08:30:00Z',
};

const appts: AppointmentDto[] = [
  { id: 1, kind: 'scheduled', status: 'booked', channelName: 'arogya-appt-1', createdAt: '2026-07-14T08:00:00Z', doctor: doctorA, slot: slots[0], patientName: 'Ravi Menon', triageSummary,
    triageTranscript: [ { role: 'patient', text: 'I have chest tightness.' }, { role: 'assistant', text: 'How long has it lasted?' } ] },
  { id: 2, kind: 'scheduled', status: 'booked', channelName: 'arogya-appt-2', createdAt: '2026-07-13T14:00:00Z', doctor: doctorB, slot: slots[1], patientName: 'Sara Kapoor', triageSummary: null },
  { id: 3, kind: 'instant_video', status: 'completed', channelName: 'arogya-appt-3', createdAt: '2026-07-10T10:00:00Z', doctor: doctorA, slot: null, patientName: 'Tom Alvarez', triageSummary: null },
];

const me: Me = { id: 0, name: 'Demo User', email: 'demo@demo.local', role: 'patient', clerkId: 'demo_user', initials: 'DU' };

const stats: AdminStats = {
  triageLevels: { RED: 4, YELLOW: 12, GREEN: 23, BLUE: 7 },
  redFlagCount: 4,
  layerUsage: { L1: 9, L2: 15, L3: 20, fallback: 2 },
  bookings: { total: 18, booked: 11, completed: 6, cancelled: 1 },
  fillRate: 0.86,
};

const users: AdminUser[] = [
  { id: 1, name: 'Ravi Menon', email: 'ravi@demo.local', role: 'patient', clerkId: 'demo_p1', dateJoined: '2026-06-01T00:00:00Z' },
  { id: 2, name: 'Dr. Alexander Bennett', email: 'bennett@demo.local', role: 'doctor', clerkId: 'demo_d1', dateJoined: '2026-05-20T00:00:00Z' },
  { id: 3, name: 'Vihaa Pharmacy', email: 'pharmacy@demo.local', role: 'pharmacy', clerkId: 'demo_ph1', dateJoined: '2026-05-15T00:00:00Z' },
  { id: 4, name: 'Admin User', email: 'admin@demo.local', role: 'admin', clerkId: 'demo_a1', dateJoined: '2026-05-01T00:00:00Z' },
];

const triageRows: TriageSessionRow[] = [
  { sessionUuid: 'demo-sess-1', level: 'YELLOW', layerUsed: 'L3', usedStub: false, redFlagHit: null, createdAt: '2026-07-14T08:30:00Z' },
  { sessionUuid: 'demo-sess-2', level: 'RED', layerUsed: 'L1', usedStub: false, redFlagHit: 'RF-03', createdAt: '2026-07-14T07:10:00Z' },
  { sessionUuid: 'demo-sess-3', level: 'GREEN', layerUsed: 'L2', usedStub: true, redFlagHit: null, createdAt: '2026-07-13T18:45:00Z' },
];

// --- Clinical records -------------------------------------------------------
// Sample rows so the doctor patient list + patient Health Records screens render
// their populated state offline. Deliberately marked DEMO (MRN prefix,
// *.demo.local emails) so a screenshot can never be mistaken for real clinical
// data; screens still show <DemoBadge/> over them.
const patients: PatientDto[] = [
  { id: 1, name: 'Asha Rane', mrn: 'DEMO-0001', age: 34, gender: 'female', location: 'Metropolis', phone: '9000000001', email: 'asha@demo.local' },
  { id: 2, name: 'Ravi Menon', mrn: 'DEMO-0002', age: 52, gender: 'male', location: 'Riverside', phone: '9000000002', email: 'ravi@demo.local' },
  { id: 3, name: 'Sara Kapoor', mrn: 'DEMO-0003', age: 27, gender: 'female', location: 'Metropolis', phone: '9000000003', email: 'sara@demo.local' },
];

const healthRecords: HealthRecordDto[] = [
  { id: 1, patient: 1, visitDate: '2026-07-02', visitType: 'Follow-up', provider: 'Dr. Alexander Bennett', diagnosis: 'Hypertension, controlled', summary: 'Blood pressure improved on current dose. Review in 3 months.' },
  { id: 2, patient: 1, visitDate: '2026-04-18', visitType: 'Consultation', provider: 'Dr. Sara Lehner', diagnosis: 'Iron-deficiency anaemia', summary: 'Started oral iron; advised dietary changes.' },
];

const medications: MedicationDto[] = [
  { id: 1, patient: 1, name: 'Amlodipine', dosage: '5 mg', frequency: 'Once daily', prescribedBy: 'Dr. Alexander Bennett', active: true },
  { id: 2, patient: 1, name: 'Ferrous sulfate', dosage: '200 mg', frequency: 'Twice daily', prescribedBy: 'Dr. Sara Lehner', active: true },
  { id: 3, patient: 1, name: 'Amoxicillin', dosage: '500 mg', frequency: 'Three times daily', prescribedBy: 'Dr. Sara Lehner', active: false },
];

const allergies: AllergyDto[] = [
  { id: 1, patient: 1, allergen: 'Penicillin', reaction: 'Rash', severity: 'moderate' },
  { id: 2, patient: 1, allergen: 'Dust mites', reaction: 'Sneezing, watery eyes', severity: 'mild' },
];

const labResults: LabResultDto[] = [
  { id: 1, patient: 1, testName: 'Haemoglobin', value: '10.2', unit: 'g/dL', referenceRange: '12.0–15.5', resultDate: '2026-07-01', abnormal: true },
  { id: 2, patient: 1, testName: 'Fasting glucose', value: '92', unit: 'mg/dL', referenceRange: '70–99', resultDate: '2026-07-01', abnormal: false },
];

// --- Pharmacy ---------------------------------------------------------------
const prescriptions: PrescriptionDto[] = [
  { id: 1, patientName: 'Asha Rane', patientId: '1', doctorName: 'Dr. Alexander Bennett', medication: 'Amlodipine 5 mg', dosage: '1 tablet', quantity: 30, instructions: 'Once daily after breakfast.', status: 'pending', createdAt: '2026-07-14T09:10:00Z' },
  { id: 2, patientName: 'Ravi Menon', patientId: '2', doctorName: 'Dr. Sara Lehner', medication: 'Metformin 500 mg', dosage: '1 tablet', quantity: 60, instructions: 'Twice daily with meals.', status: 'pending', createdAt: '2026-07-14T10:25:00Z' },
  { id: 3, patientName: 'Sara Kapoor', patientId: '3', doctorName: 'Dr. Sara Lehner', medication: 'Paracetamol 650 mg', dosage: '1 tablet', quantity: 10, instructions: 'As needed for fever.', status: 'filled', createdAt: '2026-07-12T16:40:00Z' },
];

const inventory: InventoryItemDto[] = [
  { id: 1, name: 'Amlodipine 5 mg', brand: 'Generic', category: 'Cardiovascular', quantity: 120, price: '18.50', gstPercent: '12.00', lowStockThreshold: 40, isLowStock: false },
  { id: 2, name: 'Metformin 500 mg', brand: 'Generic', category: 'Diabetes', quantity: 25, price: '24.00', gstPercent: '12.00', lowStockThreshold: 30, isLowStock: true },
  { id: 3, name: 'Paracetamol 650 mg', brand: 'Generic', category: 'Analgesic', quantity: 8, price: '12.00', gstPercent: '12.00', lowStockThreshold: 20, isLowStock: true },
  { id: 4, name: 'ORS sachet', brand: 'Generic', category: 'Rehydration', quantity: 0, price: '9.00', gstPercent: '5.00', lowStockThreshold: 25, isLowStock: true },
];

const sales: SaleDto[] = [
  { id: 1, billNumber: 'INV-DEMO-00001', pharmacy: 1, pharmacyName: 'Demo Pharmacy', prescription: 3, customerName: 'Sara Kapoor', customerPhone: '9000000003', paymentMode: 'upi',
    subtotal: '120.00', taxTotal: '14.40', discount: '0.00', grandTotal: '134.40', createdAt: '2026-07-12T16:45:00Z',
    items: [{ id: 1, inventoryItem: 3, itemName: 'Paracetamol 650 mg', qty: 10, unitPrice: '12.00', gstPercent: '12.00', lineTotal: '134.40' }] },
  { id: 2, billNumber: 'INV-DEMO-00002', pharmacy: 1, pharmacyName: 'Demo Pharmacy', prescription: null, customerName: 'Walk-in', customerPhone: '', paymentMode: 'cash',
    subtotal: '37.00', taxTotal: '4.44', discount: '1.44', grandTotal: '40.00', createdAt: '2026-07-14T11:05:00Z',
    items: [{ id: 2, inventoryItem: 1, itemName: 'Amlodipine 5 mg', qty: 2, unitPrice: '18.50', gstPercent: '12.00', lineTotal: '41.44' }] },
];

const salesSummary: SalesSummaryDto = { count: sales.length, revenue: '174.40' };

// POST echoes. demoResponse() never sees the request body, so a created row is
// returned as a neutral placeholder rather than a fixture that would show the
// wrong name back to whoever just typed one.
const createdPrescription: PrescriptionDto = {
  id: 99, patientName: 'New demo prescription', patientId: '', doctorName: '', medication: '—',
  dosage: '', quantity: 1, instructions: '', status: 'pending', createdAt: '2026-07-14T12:00:00Z',
};
const createdInventoryItem: InventoryItemDto = {
  id: 99, name: 'New demo item', brand: '', category: '', quantity: 0,
  price: '0.00', gstPercent: '12.00', lowStockThreshold: 0, isLowStock: true,
};
const createdSale: SaleDto = { ...sales[1], id: 99, billNumber: 'INV-DEMO-00099' };

// appId is deliberately EMPTY: a fake App ID would make useAgoraCall attempt a
// join that no real Agora project can accept, and the SDK failure is opaque.
// Empty makes resolveJoinConfig() return null, so the call screen shows its
// static design with "video calling is not configured" — the correct demo state.
const videoToken: VideoTokenDto = { appId: '', channelName: 'arogya-appt-1', uid: 0, token: '', expireAt: 4102444800 };

/** Return canned data for a path/method, or null if unmapped (caller 404s). */
export function demoResponse(path: string, method: string): unknown {
  const p = path.split('?')[0];
  const m = method.toUpperCase();

  if (p === '/api/auth/me/') return me;
  if (p === '/api/admin/stats/') return stats;
  if (p === '/api/admin/users/') return paginate(users);
  if (/^\/api\/admin\/users\/[^/]+\/role\/$/.test(p)) return users[0];

  if (p === '/api/appointments/') return m === 'POST' ? appts[0] : paginate(appts);
  if (/^\/api\/appointments\/[^/]+\/cancel\/$/.test(p)) return { ...appts[0], status: 'cancelled' };
  if (/^\/api\/appointments\/[^/]+\/$/.test(p)) return appts[0];

  if (p === '/api/doctors/match/') return matches;
  if (/^\/api\/doctors\/[^/]+\/slots\/$/.test(p)) return slots;
  if (/^\/api\/doctors\/[^/]+\/$/.test(p)) return doctorA;

  if (p === '/api/patients/') return paginate(patients);
  if (/^\/api\/patients\/[^/]+\/$/.test(p)) return patients[0];

  if (p === '/api/health-records/') return paginate(healthRecords);
  if (p === '/api/medications/') return paginate(medications);
  if (p === '/api/allergies/') return paginate(allergies);
  if (p === '/api/lab-results/') return paginate(labResults);

  if (p === '/api/prescriptions/') return m === 'POST' ? createdPrescription : paginate(prescriptions);
  if (/^\/api\/prescriptions\/[^/]+\/fill\/$/.test(p)) return { ...prescriptions[0], status: 'filled' };
  if (/^\/api\/prescriptions\/[^/]+\/reject\/$/.test(p)) return { ...prescriptions[0], status: 'rejected' };
  if (/^\/api\/prescriptions\/[^/]+\/$/.test(p)) return prescriptions[0];

  // low-stock/ must be matched before the generic /api/inventory/{id}/ detail.
  if (p === '/api/inventory/low-stock/') return paginate(inventory.filter((i) => i.isLowStock));
  if (p === '/api/inventory/') return m === 'POST' ? createdInventoryItem : paginate(inventory);
  if (/^\/api\/inventory\/[^/]+\/$/.test(p)) return inventory[0];

  // summary/ must be matched before the generic /api/sales/{id}/ detail.
  if (p === '/api/sales/summary/') return salesSummary;
  if (p === '/api/sales/') return m === 'POST' ? createdSale : paginate(sales);
  if (/^\/api\/sales\/[^/]+\/$/.test(p)) return sales[0];

  // Multi-disease risk screener (RiskScreener). No ML backend in demo, so return
  // a plausible canned prediction keyed on the disease from the path.
  if (/^\/api\/predict\/[^/]+\/$/.test(p) && m === 'POST') {
    const disease = p.split('/')[3];
    return {
      disease,
      risk: 0.42,
      level: 'moderate',
      topFactors: ['Elevated BMI', 'Family history'],
      modelVersion: 'stub-1',
      stub: true,
    };
  }

  if (p === '/api/triage-sessions/') return m === 'POST' ? { ok: true } : paginate(triageRows);
  // Pain points marked on the 3D body (Pain Area → triage). Echo the created
  // report so the demo build gets a plausible 201 instead of a 404.
  if (p === '/api/pain-reports/') return m === 'POST' ? { points: [], note: '' } : paginate([]);
  // On-device X-ray screening (Task 11): metadata-only save. In demo there is
  // no backend, so acknowledge the POST so Save shows its confirmation offline.
  if (p === '/api/xray-screenings/') return m === 'POST' ? { ok: true } : paginate([]);
  if (p === '/api/video/token/') return videoToken;

  return null;
}
