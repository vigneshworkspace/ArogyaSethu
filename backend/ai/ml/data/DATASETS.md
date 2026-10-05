# Risk-model training datasets

Raw datasets for the 5 tabular risk classifiers behind `ai/ml_mocks.py:predict_risk`.
Encoding + cleaning happens in the train pipeline (or, for NHANES, in `ai/ml/prep_nhanes.py`).

Frontend feature contract lives in `components/patient/RiskScreener.tsx` (`FORM_FIELDS`).
API sends `{key: number}`; trained model must consume those exact keys.

## Current sources (2026-08-10 upgrade)

Diabetes and liver moved to CDC NHANES cohorts with objective clinical targets
(prepped by `python -m ai.ml.prep_nhanes` from `nhanes/<year>/*.xpt`, fetched from
`wwwn.cdc.gov/Nchs/Data/Nhanes/Public/<year>/DataFiles/`):

| Disease | Training file | Rows | Positive | Target |
|---|---|---|---|---|
| Diabetes | `nhanes_diabetes.csv` (2013–Mar 2020 cycles) | 18,652 | 19.6% | HbA1c ≥ 6.5% or FPG ≥ 126 mg/dL or on insulin/pills; ambiguous self-report-only diabetics dropped |
| Liver | `nhanes_liver.csv` (2017–Mar 2020) | 7,247 | 42.7% | FibroScan steatosis: median CAP ≥ 274 dB/m (Eddowes 2019) |
| Heart | `uci_45/processed.cleveland.data` | 303 | — | col 14 (0–4 → binarize >0=1), UCI #45 Cleveland |
| Kidney | `uci_336/.../chronic_kidney_disease_full.arff` | 400 | — | `class` (ckd/notckd → 1/0), UCI #336 |
| Lungs | `lung_cancer_survey.csv` | 309 | — | `LUNG_CANCER` (YES/NO → 1/0), Kaggle survey mirror |

Planned next (see repo TODO / session notes): heart → Framingham teaching dataset
(BioLINCC, user download), kidney → NHANES 2015–2018 KDIGO labels (raw files already
in `nhanes/` — needs BPX exam files + leakage-safe feature cut: no serum creatinine,
no urine albumin), lungs → PLCO baseline questionnaire (CDAS DUA pending).

## Legacy sources (retired 2026-08-10)

| Disease | Raw file | Rows | Why retired |
|---|---|---|---|
| Diabetes | `diabetes_brfss2015.csv` (UCI #891 BRFSS 2015) | 253,680 | Self-reported "told you have diabetes" label measures healthcare access, not biochemistry; precision 0.25 at recall 0.89 |
| Liver | `uci_225/Indian Liver Patient Dataset (ILPD).csv` (UCI #225) | 583 | Inverted 71% positive balance → specificity 0.27; vague "liver patient" label |

## Source URLs
- Heart: https://archive.ics.uci.edu/static/public/45/heart+disease.zip
- Liver: https://archive.ics.uci.edu/static/public/225/ilpd+indian+liver+patient+dataset.zip
- Kidney: https://archive.ics.uci.edu/static/public/336/chronic+kidney+disease.zip
- Diabetes: https://archive.ics.uci.edu/static/public/891/data.csv (via UCI API id=891)
- Lungs: https://raw.githubusercontent.com/ShinjiniShome/lung_cancer_survey_dataviz/main/Lung%20Cancer%20Survey.csv
  (origin: https://www.kaggle.com/datasets/mysarahmadbhat/lung-cancer)

## Per-disease gotchas
- **NHANES (diabetes/liver, and kidney later)**: XPT (SAS transport) format, read with
  pandas in `prep_nhanes.py` only — serving stays numpy. Answer codes 1=yes 2=no
  7=refused 9=don't know → 7/9 become NaN. CDC serves HTTP 200 HTML on bad URLs —
  validate the `HEADER RECORD` magic after download. `RIDAGEYR` topcoded at 80.
  NHANES BIOPRO has no direct bilirubin → liver contract dropped that feature.
- **Heart**: `processed.cleveland.data` has NO header. 13 features + target, order matches
  RiskScreener heart fields. `ca`/`thal` have `?` nulls → impute median/mode.
- **Kidney**: ARFF format (@attribute headers + @data body). Numeric cols stored as text
  with whitespace/`?` → strip + cast. Heavy missing → KNN impute. Nominal cols
  (rbc/pc/... normal|abnormal, htn/dm/... yes|no) → 0/1 per RiskScreener mapping.
- **Lungs**: header present. Survey (symptoms), NOT imaging — screening only. Cols use
  YES/NO and 1/2; remap to 0/1. Target YES/NO → 1/0. ~87% positive → PR-AUC headline.

## Not committed
`*.zip` / `*.rar` archives are download artifacts — delete after extraction, keep the
extracted data files. Large CSVs (diabetes) may warrant `.gitignore` if repo size matters.
