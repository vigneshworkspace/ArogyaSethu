export type LevelColor = { chipbg: string; chipfg: string; dot: string };
export const levelPalette: Record<string, LevelColor> = {
  RED: { chipbg: '#FCE8E8', chipfg: '#D23B3B', dot: '#E5484D' },
  YELLOW: { chipbg: '#FFF3E0', chipfg: '#C77700', dot: '#E8A81E' },
  GREEN: { chipbg: '#E6F4EA', chipfg: '#1E7B3C', dot: '#1E7B3C' },
  BLUE: { chipbg: '#E7F0FF', chipfg: '#093095', dot: '#2C6ED6' },
  'No triage': { chipbg: '#EEF1FB', chipfg: '#8A8FA3', dot: '#C7CEDE' },
};

export type Appointment = { time: string; patient: string; initials: string; level: string; rationale: string; video: boolean; inWindow: boolean } & LevelColor;
export const doctorToday: Appointment[] = [
  { time: '9:00 AM', patient: 'Ravi Menon', initials: 'RM', level: 'RED', rationale: 'Chest pain radiating to left arm', video: true, inWindow: true },
  { time: '9:30 AM', patient: 'Sara Kapoor', initials: 'SK', level: 'YELLOW', rationale: 'Persistent fever, 3 days', video: false, inWindow: false },
  { time: '10:15 AM', patient: 'Tom Alvarez', initials: 'TA', level: 'GREEN', rationale: 'Seasonal allergy follow-up', video: true, inWindow: false },
  { time: '11:00 AM', patient: 'Nadia Rahman', initials: 'NR', level: 'No triage', rationale: 'No triage completed', video: false, inWindow: false },
].map(a => ({ ...a, ...levelPalette[a.level] }));

export type XrayBar = { label: string; pct: number; top: boolean; w: string; bar: string; val: string; valfg: string };
export const xrayBars: XrayBar[] = [
  { label: 'Pneumonia', pct: 68, top: true },
  { label: 'Pleural effusion', pct: 16, top: false },
  { label: 'Normal', pct: 11, top: false },
  { label: 'Nodule', pct: 5, top: false },
].map(b => ({ ...b, w: b.pct + '%', bar: b.top ? '#093095' : '#9AB0E8', val: b.pct + '%', valfg: b.top ? '#093095' : '#8A8FA3' }));

export type PharmacyOption = { name: string; dist: string; stock: string; status: string };
export const pharmacyOptions: PharmacyOption[] = [
  { name: 'Vihaa Pharmacy', dist: '1.2 km', stock: 'In stock', status: 'ok' },
  { name: 'MedPlus Care', dist: '2.4 km', stock: 'Low · 4 left', status: 'low' },
  { name: 'CarePharm', dist: '3.1 km', stock: 'Out of stock', status: 'out' },
];
export const pharmacyStatusPalette: Record<string, { bg: string; fg: string; border: string }> = {
  ok: { bg: '#E6F4EA', fg: '#1E7B3C', border: '#093095' },
  low: { bg: '#FFF3E0', fg: '#C77700', border: '#EEF1FB' },
  out: { bg: '#FCE8E8', fg: '#D23B3B', border: '#EEF1FB' },
};

export type Patient = { name: string; initials: string; last: string; note: string };
export const myPatients: Patient[] = [
  { name: 'Ravi Menon', initials: 'RM', last: 'Today', note: 'Cardiac review · follow-up' },
  { name: 'Sara Kapoor', initials: 'SK', last: '2 days ago', note: 'Viral fever' },
  { name: 'Tom Alvarez', initials: 'TA', last: '1 week ago', note: 'Allergic rhinitis' },
  { name: 'Priya Nair', initials: 'PN', last: '2 weeks ago', note: 'Hypertension · stable' },
  { name: 'Daniel Cho', initials: 'DC', last: '1 month ago', note: 'Post-op check' },
];

export type QueueItem = { med: string; qty: string; patient: string; doctor: string; time: string; prio: string } & LevelColor;
export const prescriptionQueue: QueueItem[] = [
  { med: 'Amoxicillin 500mg', qty: '×21', patient: 'Ravi Menon', doctor: 'Dr. Bennett', time: '10:02 AM', prio: 'RED' },
  { med: 'Paracetamol 650mg', qty: '×20', patient: 'Sara Kapoor', doctor: 'Dr. Bennett', time: '9:41 AM', prio: 'YELLOW' },
  { med: 'Cetirizine 10mg', qty: '×14', patient: 'Tom Alvarez', doctor: 'Dr. Lehner', time: 'Yesterday', prio: 'GREEN' },
].map(q => ({ ...q, ...levelPalette[q.prio] }));

export type InventoryItem = { name: string; cat: string; qty: number; low: boolean; qtyfg: string };
export const inventory: InventoryItem[] = [
  { name: 'Amoxicillin 500mg', cat: 'Antibiotic', qty: 128, low: false },
  { name: 'Paracetamol 650mg', cat: 'Analgesic', qty: 340, low: false },
  { name: 'Cetirizine 10mg', cat: 'Antihistamine', qty: 8, low: true },
  { name: 'Metformin 500mg', cat: 'Antidiabetic', qty: 5, low: true },
  { name: 'Atorvastatin 20mg', cat: 'Statin', qty: 76, low: false },
].map(i => ({ ...i, qtyfg: i.low ? '#D23B3B' : '#051B54' }));

export type ModelStatus = { name: string; ver: string; status: string };
export const modelStatuses: ModelStatus[] = [
  { name: 'triage-tree', ver: 'v1.2', status: 'Loaded' },
  { name: 'xray-swin', ver: 'v0.9', status: 'Downloading 64%' },
  { name: 'cough-hear', ver: 'v1.0', status: 'Downloaded' },
  { name: 'medgemma-2b', ver: 'v0.4', status: 'Stub' },
];
export function modelStatusColors(status: string): { chipBg: string; chipFg: string } {
  if (status === 'Loaded') return { chipBg: '#E6F4EA', chipFg: '#1E7B3C' };
  if (status === 'Downloaded') return { chipBg: '#E7F0FF', chipFg: '#093095' };
  if (status === 'Stub') return { chipBg: '#FFF3E0', chipFg: '#C77700' };
  if (status.startsWith('Download')) return { chipBg: '#FFF3E0', chipFg: '#C77700' };
  return { chipBg: '#EEF1FB', chipFg: '#5B6070' };
}
