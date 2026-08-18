// Demo-mode canned responses. When ENV.DEMO_BYPASS is on there is no Django
// backend running, so useDjangoApi().request() short-circuits to these instead
// of hitting the network (which would hang/401 and leave every data screen
// stuck on a spinner). OFF by default; never used in a real build.
import type {
  AppointmentDto,
  DoctorDto,
  DoctorMatchDto,
  Me,
  Paginated,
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
