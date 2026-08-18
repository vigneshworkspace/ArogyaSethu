// Field definitions for the multi-disease Risk Screener (app/(patient)/risk.tsx).
// Each disease is a small tabular form of clinical inputs. Kept as data (not JSX)
// so the screen stays a thin renderer and new diseases/fields are a one-line edit.
// These are illustrative demo inputs, NOT a validated clinical model.

export type RiskDisease = 'diabetes' | 'heart' | 'liver' | 'kidney' | 'lungs';

export type RiskFieldType = 'number' | 'boolean';

export interface RiskField {
  key: string;
  label: string;
  type: RiskFieldType;
  unit?: string;
  placeholder?: string;
  /** Default value: string for number fields, boolean for toggles. */
  default: string | boolean;
}

export interface RiskFormDef {
  disease: RiskDisease;
  /** Short tab label. */
  label: string;
  /** Longer descriptive title shown above the form. */
  title: string;
  fields: RiskField[];
}

export const riskForms: RiskFormDef[] = [
  {
    disease: 'diabetes',
    label: 'Diabetes',
    title: 'Diabetes risk',
    fields: [
      { key: 'age', label: 'Age', type: 'number', unit: 'yrs', placeholder: '45', default: '45' },
      { key: 'bmi', label: 'BMI', type: 'number', unit: 'kg/m²', placeholder: '27', default: '27' },
      { key: 'glucose', label: 'Fasting glucose', type: 'number', unit: 'mg/dL', placeholder: '110', default: '110' },
      { key: 'bloodPressure', label: 'Blood pressure', type: 'number', unit: 'mmHg', placeholder: '130', default: '130' },
      { key: 'familyHistory', label: 'Family history of diabetes', type: 'boolean', default: false },
    ],
  },
  {
    disease: 'heart',
    label: 'Heart',
    title: 'Heart disease risk',
    fields: [
      { key: 'age', label: 'Age', type: 'number', unit: 'yrs', placeholder: '50', default: '50' },
      { key: 'cholesterol', label: 'Total cholesterol', type: 'number', unit: 'mg/dL', placeholder: '210', default: '210' },
      { key: 'bloodPressure', label: 'Systolic BP', type: 'number', unit: 'mmHg', placeholder: '135', default: '135' },
      { key: 'smoker', label: 'Currently smokes', type: 'boolean', default: false },
      { key: 'chestPain', label: 'Chest pain on exertion', type: 'boolean', default: false },
    ],
  },
  {
    disease: 'liver',
    label: 'Liver',
    title: 'Liver disease risk',
    fields: [
      { key: 'age', label: 'Age', type: 'number', unit: 'yrs', placeholder: '48', default: '48' },
      { key: 'bilirubin', label: 'Total bilirubin', type: 'number', unit: 'mg/dL', placeholder: '1.1', default: '1.1' },
      { key: 'alkalinePhosphatase', label: 'Alkaline phosphatase', type: 'number', unit: 'IU/L', placeholder: '190', default: '190' },
      { key: 'albumin', label: 'Albumin', type: 'number', unit: 'g/dL', placeholder: '3.8', default: '3.8' },
      { key: 'alcoholUse', label: 'Regular alcohol use', type: 'boolean', default: false },
    ],
  },
  {
    disease: 'kidney',
    label: 'Kidney',
    title: 'Kidney disease risk',
    fields: [
      { key: 'age', label: 'Age', type: 'number', unit: 'yrs', placeholder: '52', default: '52' },
      { key: 'bloodPressure', label: 'Blood pressure', type: 'number', unit: 'mmHg', placeholder: '140', default: '140' },
      { key: 'serumCreatinine', label: 'Serum creatinine', type: 'number', unit: 'mg/dL', placeholder: '1.2', default: '1.2' },
      { key: 'hemoglobin', label: 'Hemoglobin', type: 'number', unit: 'g/dL', placeholder: '13', default: '13' },
      { key: 'diabetic', label: 'Diabetic', type: 'boolean', default: false },
    ],
  },
  {
    disease: 'lungs',
    label: 'Lungs',
    title: 'Lung disease risk',
    fields: [
      { key: 'age', label: 'Age', type: 'number', unit: 'yrs', placeholder: '55', default: '55' },
      { key: 'packYears', label: 'Smoking pack-years', type: 'number', unit: 'pk-yr', placeholder: '10', default: '10' },
      { key: 'coughWeeks', label: 'Persistent cough', type: 'number', unit: 'wks', placeholder: '2', default: '2' },
      { key: 'smoker', label: 'Currently smokes', type: 'boolean', default: false },
      { key: 'breathlessness', label: 'Breathlessness on exertion', type: 'boolean', default: false },
    ],
  },
];

export const riskFormFor = (disease: RiskDisease): RiskFormDef =>
  riskForms.find((f) => f.disease === disease) ?? riskForms[0];
