// Demo "AI report analysis" engine for the Check-my-Report flow. Deterministic:
// the file name is hashed to one of a few self-consistent analysis templates so
// the same report always reads the same, and different files look distinct.
// stub:true → the result surface shows a DemoBadge (never mistaken for real AI).
import type { UrgencyLevel } from '@/theme/urgency';

export type Finding = { label: string; value: string; flag: UrgencyLevel };

export type ReportAnalysis = {
  reportName: string;
  kind: string;
  level: UrgencyLevel; // overall urgency
  headline: string;
  summary: string;
  findings: Finding[];
  recommendation: string;
  specialtyHint: string;
  stub: boolean;
};

type Template = Omit<ReportAnalysis, 'reportName' | 'stub'>;

const TEMPLATES: Template[] = [
  {
    kind: 'Blood panel',
    level: 'YELLOW',
    headline: 'Mostly normal, one value to watch',
    summary:
      'Your complete blood count is largely within range. Hemoglobin and platelets look healthy; fasting glucose is mildly elevated and worth a follow-up.',
    findings: [
      { label: 'Hemoglobin', value: '13.6 g/dL (normal)', flag: 'GREEN' },
      { label: 'Fasting glucose', value: '112 mg/dL (slightly high)', flag: 'YELLOW' },
      { label: 'WBC count', value: '7.2 ×10⁹/L (normal)', flag: 'GREEN' },
      { label: 'Platelets', value: '250 ×10⁹/L (normal)', flag: 'GREEN' },
    ],
    recommendation:
      'No urgent action. Recheck fasting glucose in 6–8 weeks and reduce refined sugar. Discuss with a physician if it stays above 110.',
    specialtyHint: 'General Physician',
  },
  {
    kind: 'Chest X-ray',
    level: 'GREEN',
    headline: 'No acute abnormality detected',
    summary:
      'Lung fields are clear with no focal consolidation, effusion or mass. Heart size is normal. The screen found nothing that needs urgent attention.',
    findings: [
      { label: 'Lung fields', value: 'Clear, no consolidation', flag: 'GREEN' },
      { label: 'Heart size', value: 'Normal (CTR < 0.5)', flag: 'GREEN' },
      { label: 'Pleural space', value: 'No effusion', flag: 'GREEN' },
    ],
    recommendation:
      'No follow-up imaging needed. If you have a persistent cough or breathlessness, book a consult so a doctor can review symptoms alongside this.',
    specialtyHint: 'Pulmonologist',
  },
  {
    kind: 'Lipid & liver profile',
    level: 'RED',
    headline: 'Needs a doctor’s review soon',
    summary:
      'LDL cholesterol and ALT are both above the reference range. This pattern warrants a clinical review to rule out metabolic or liver strain.',
    findings: [
      { label: 'LDL cholesterol', value: '182 mg/dL (high)', flag: 'RED' },
      { label: 'HDL cholesterol', value: '38 mg/dL (low)', flag: 'YELLOW' },
      { label: 'ALT (SGPT)', value: '68 U/L (high)', flag: 'RED' },
      { label: 'Bilirubin', value: '0.9 mg/dL (normal)', flag: 'GREEN' },
    ],
    recommendation:
      'Book a consultation within a week. Bring this report; a doctor may repeat the panel and review diet, alcohol and medication.',
    specialtyHint: 'Internal Medicine',
  },
];

function hash(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i += 1) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h;
}

export function analyzeReport(reportName: string): ReportAnalysis {
  const tpl = TEMPLATES[hash(reportName) % TEMPLATES.length];
  return { ...tpl, reportName, stub: true };
}
