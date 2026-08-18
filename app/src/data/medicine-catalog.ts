// Mock medicine catalog for the doctor "Prescribe" builder. This is the single
// source the in-screen medicine picker searches over, so line items and the
// picker always agree on name / form / category.

export type MedicineForm =
  | 'Capsule'
  | 'Tablet'
  | 'Syrup'
  | 'Injection'
  | 'Inhaler'
  | 'Sachet';

export type CatalogMedicine = {
  id: string;
  name: string;
  form: MedicineForm;
  category: string;
};

export const medicineCatalog: CatalogMedicine[] = [
  { id: 'amoxicillin-500', name: 'Amoxicillin 500mg', form: 'Capsule', category: 'Antibiotic' },
  { id: 'paracetamol-650', name: 'Paracetamol 650mg', form: 'Tablet', category: 'Analgesic' },
  { id: 'cetirizine-10', name: 'Cetirizine 10mg', form: 'Tablet', category: 'Antihistamine' },
  { id: 'metformin-500', name: 'Metformin 500mg', form: 'Tablet', category: 'Antidiabetic' },
  { id: 'atorvastatin-20', name: 'Atorvastatin 20mg', form: 'Tablet', category: 'Statin' },
  { id: 'amlodipine-5', name: 'Amlodipine 5mg', form: 'Tablet', category: 'Antihypertensive' },
  { id: 'azithromycin-500', name: 'Azithromycin 500mg', form: 'Tablet', category: 'Antibiotic' },
  { id: 'ibuprofen-400', name: 'Ibuprofen 400mg', form: 'Tablet', category: 'Analgesic' },
  { id: 'omeprazole-20', name: 'Omeprazole 20mg', form: 'Capsule', category: 'Antacid (PPI)' },
  { id: 'salbutamol-inhaler', name: 'Salbutamol Inhaler', form: 'Inhaler', category: 'Bronchodilator' },
  { id: 'ors-sachet', name: 'ORS Sachet', form: 'Sachet', category: 'Rehydration' },
  { id: 'vitamin-d3', name: 'Vitamin D3 60000 IU', form: 'Sachet', category: 'Supplement' },
  { id: 'insulin', name: 'Insulin (Human)', form: 'Injection', category: 'Antidiabetic' },
  { id: 'losartan-50', name: 'Losartan 50mg', form: 'Tablet', category: 'Antihypertensive' },
  { id: 'ambroxol-syrup', name: 'Ambroxol Syrup 30mg', form: 'Syrup', category: 'Mucolytic' },
];

// Sensible default line item when the builder opens or "+ Add medicine" is used.
export const defaultMedicine: CatalogMedicine = medicineCatalog[0];
