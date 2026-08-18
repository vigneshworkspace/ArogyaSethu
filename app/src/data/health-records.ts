// Demo data for the patient Health Records screen (design frame "12 · Health
// Records"). The Django backend exposes real health-records/medications/
// allergies/lab-results endpoints, but the app runs in DEMO_BYPASS (offline, no
// auth), so — like doctor-profile.ts and patient-more.ts — this is a static
// demo layer. Swap for useDjangoApi() reads when the SPA is wired to the API.
import type { UrgencyLevel } from '@/theme/urgency';

export type Vital = { key: string; label: string; value: string; unit: string };

export const patientSummary = {
  age: 34,
  sex: 'Female',
  bloodGroup: 'O+',
  height: '165 cm',
  weight: '61 kg',
  bmi: '22.4',
};

export const vitals: Vital[] = [
  { key: 'bp', label: 'Blood Pressure', value: '118/76', unit: 'mmHg' },
  { key: 'hr', label: 'Heart Rate', value: '72', unit: 'bpm' },
  { key: 'spo2', label: 'SpO₂', value: '98', unit: '%' },
  { key: 'temp', label: 'Temperature', value: '36.8', unit: '°C' },
];

export type MedicationRecord = {
  id: string;
  name: string;
  dosage: string;
  schedule: string;
  since: string;
  active: boolean;
};

export const medications: MedicationRecord[] = [
  { id: 'm1', name: 'Metformin 500mg', dosage: '1 tablet', schedule: 'Twice daily · after meals', since: 'Since Jan 2025', active: true },
  { id: 'm2', name: 'Vitamin D3 1000 IU', dosage: '1 capsule', schedule: 'Once weekly', since: 'Since Feb 2026', active: true },
  { id: 'm3', name: 'Amoxicillin 500mg', dosage: '1 tablet', schedule: '3× daily · 7 days', since: 'Completed Mar 2026', active: false },
];

export type AllergySeverity = 'high' | 'moderate' | 'low';

// Severity → shared urgency palette so allergy chips read like the rest of app.
export const allergySeverityLevel: Record<AllergySeverity, UrgencyLevel> = {
  high: 'RED',
  moderate: 'YELLOW',
  low: 'GREEN',
};

export type AllergyRecord = { id: string; name: string; reaction: string; severity: AllergySeverity };

export const allergies: AllergyRecord[] = [
  { id: 'a1', name: 'Penicillin', reaction: 'Rash, swelling', severity: 'high' },
  { id: 'a2', name: 'Pollen', reaction: 'Sneezing, watery eyes', severity: 'moderate' },
  { id: 'a3', name: 'Lactose', reaction: 'Mild bloating', severity: 'low' },
];

export type ConditionRecord = { id: string; name: string; since: string; status: string };

export const conditions: ConditionRecord[] = [
  { id: 'c1', name: 'Type 2 Diabetes', since: 'Diagnosed 2024', status: 'Managed' },
  { id: 'c2', name: 'Seasonal Asthma', since: 'Diagnosed 2019', status: 'Stable' },
];

export type LabFlag = 'normal' | 'high' | 'low';

export const labFlagLevel: Record<LabFlag, UrgencyLevel> = {
  normal: 'GREEN',
  high: 'RED',
  low: 'YELLOW',
};

export type LabResult = {
  id: string;
  name: string;
  value: string;
  range: string;
  flag: LabFlag;
  date: string;
};

export const labResults: LabResult[] = [
  { id: 'l1', name: 'HbA1c', value: '6.8 %', range: '4.0 – 5.6 %', flag: 'high', date: '10 Mar 2026' },
  { id: 'l2', name: 'Hemoglobin', value: '13.4 g/dL', range: '12.0 – 15.5 g/dL', flag: 'normal', date: '10 Mar 2026' },
  { id: 'l3', name: 'Vitamin D', value: '22 ng/mL', range: '30 – 100 ng/mL', flag: 'low', date: '2 Feb 2026' },
  { id: 'l4', name: 'Total Cholesterol', value: '178 mg/dL', range: '< 200 mg/dL', flag: 'normal', date: '2 Feb 2026' },
];
