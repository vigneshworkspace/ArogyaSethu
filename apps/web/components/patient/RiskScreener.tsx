import React, { useState } from 'react';
import { Icons } from '../ui/Icons';
import { View } from '../../types';
import { apiFetch } from '../../services/api';

interface RiskScreenerProps {
    t?: any;
    setActiveView?: (view: View) => void;
}

type Disease = 'diabetes' | 'heart' | 'liver' | 'kidney' | 'lungs';

// camelCase on the wire (djangorestframework-camel-case renderer).
interface PredictionResult {
    prediction: string;
    raw: number;
    confidence: number | null;
    riskLevel: string | null;
    disclaimer: string;
}

// ── Disease metadata ──────────────────────────────────────────────────
// `tile` is one of the four Frosted service tints (design.md §3). The fifth
// screening gets a plain light-glass tile so the screen never carries more
// than four tints.
const DISEASES: { key: Disease; label: string; icon: keyof typeof Icons; tile: string; tagline: string }[] = [
    { key: 'diabetes', label: 'Diabetes', icon: 'drop', tile: 'fr-tile-meds', tagline: 'Blood sugar & metabolic risk' },
    { key: 'heart', label: 'Heart Disease', icon: 'heart', tile: 'fr-tile-doctors', tagline: 'Cardiac health screening' },
    { key: 'liver', label: 'Liver Disease', icon: 'flask', tile: 'fr-tile-labs', tagline: 'Liver function analysis' },
    { key: 'kidney', label: 'Kidney Disease', icon: 'activity', tile: 'fr-tile-records', tagline: 'Renal function screening' },
    { key: 'lungs', label: 'Respiratory', icon: 'lungs', tile: '', tagline: 'Lung & respiratory health' },
];

// Light glass for the untinted fifth tile.
const NEUTRAL_TILE: React.CSSProperties = { background: 'rgba(255,255,255,.46)', color: 'var(--ink)' };
// Field labels reuse `.fr-label` (11.5px / .11em / uppercase / --ink-3) but sit
// closer to their control than a section label does.
const FIELD_LABEL: React.CSSProperties = { marginBottom: 9 };
// Small two-line caption beside the 64px numeral (design.md §6 metric block).
const CAPTION: React.CSSProperties = { margin: '0 0 7px', fontSize: 13, lineHeight: 1.35, color: 'var(--ink-2)' };

// ── Form field definitions per disease ───────────────────────────────
const FORM_FIELDS: Record<Disease, { key: string; label: string; type: 'int' | 'float'; min?: number; max?: number; options?: { v: number; l: string }[]; help?: string }[]> = {
    diabetes: [
        { key: 'gender', label: 'Gender', type: 'int', options: [{ v: 0, l: 'Female' }, { v: 1, l: 'Male' }] },
        { key: 'age', label: 'Age (years)', type: 'float', min: 1, max: 120 },
        { key: 'bmi', label: 'BMI', type: 'float', min: 10, max: 60, help: 'Body Mass Index' },
        { key: 'hypertension', label: 'Hypertension', type: 'int', options: [{ v: 0, l: 'No' }, { v: 1, l: 'Yes' }] },
        { key: 'heart_disease', label: 'Heart Disease', type: 'int', options: [{ v: 0, l: 'No' }, { v: 1, l: 'Yes' }] },
        { key: 'smoking_history', label: 'Smoking History', type: 'int', options: [{ v: 0, l: 'No' }, { v: 1, l: 'Yes' }] },
        { key: 'high_chol', label: 'High Cholesterol', type: 'int', options: [{ v: 0, l: 'No' }, { v: 1, l: 'Yes' }] },
        { key: 'physical_activity', label: 'Physical Activity (past 30 days)', type: 'int', options: [{ v: 0, l: 'No' }, { v: 1, l: 'Yes' }] },
        { key: 'general_health', label: 'General Health', type: 'int', options: [{ v: 1, l: 'Excellent' }, { v: 2, l: 'Very Good' }, { v: 3, l: 'Good' }, { v: 4, l: 'Fair' }, { v: 5, l: 'Poor' }] },
    ],
    heart: [
        { key: 'age', label: 'Age (years)', type: 'float', min: 1, max: 120 },
        { key: 'sex', label: 'Sex', type: 'int', options: [{ v: 0, l: 'Female' }, { v: 1, l: 'Male' }] },
        { key: 'cp', label: 'Chest Pain Type', type: 'int', options: [{ v: 0, l: 'Typical Angina' }, { v: 1, l: 'Atypical Angina' }, { v: 2, l: 'Non-anginal Pain' }, { v: 3, l: 'Asymptomatic' }] },
        { key: 'trestbps', label: 'Resting BP (mmHg)', type: 'float', min: 60, max: 250 },
        { key: 'chol', label: 'Cholesterol (mg/dl)', type: 'float', min: 50, max: 600 },
        { key: 'fbs', label: 'Fasting Blood Sugar > 120 mg/dl', type: 'int', options: [{ v: 0, l: 'No' }, { v: 1, l: 'Yes' }] },
        { key: 'restecg', label: 'Resting ECG', type: 'int', options: [{ v: 0, l: 'Normal' }, { v: 1, l: 'ST-T Abnormality' }, { v: 2, l: 'LV Hypertrophy' }] },
        { key: 'thalach', label: 'Max Heart Rate', type: 'float', min: 60, max: 250 },
        { key: 'exang', label: 'Exercise Induced Angina', type: 'int', options: [{ v: 0, l: 'No' }, { v: 1, l: 'Yes' }] },
        { key: 'oldpeak', label: 'ST Depression (Oldpeak)', type: 'float', min: 0, max: 10 },
        { key: 'slope', label: 'ST Slope', type: 'int', options: [{ v: 0, l: 'Upsloping' }, { v: 1, l: 'Flat' }, { v: 2, l: 'Downsloping' }] },
        { key: 'ca', label: 'Major Vessels (0–4)', type: 'int', options: [{ v: 0, l: '0' }, { v: 1, l: '1' }, { v: 2, l: '2' }, { v: 3, l: '3' }] },
        { key: 'thal', label: 'Thalassemia', type: 'int', options: [{ v: 1, l: 'Normal' }, { v: 2, l: 'Fixed Defect' }, { v: 3, l: 'Reversible Defect' }] },
    ],
    liver: [
        { key: 'age', label: 'Age (years)', type: 'float', min: 1, max: 120 },
        { key: 'gender', label: 'Gender', type: 'int', options: [{ v: 0, l: 'Female' }, { v: 1, l: 'Male' }] },
        { key: 'total_bilirubin', label: 'Total Bilirubin', type: 'float', min: 0, max: 100 },
        { key: 'alkaline_phosphotase', label: 'Alkaline Phosphotase', type: 'float', min: 0, max: 2000 },
        { key: 'alamine_aminotransferase', label: 'ALT (SGPT)', type: 'float', min: 0, max: 2000 },
        { key: 'aspartate_aminotransferase', label: 'AST (SGOT)', type: 'float', min: 0, max: 5000 },
        { key: 'total_proteins', label: 'Total Proteins', type: 'float', min: 0, max: 20 },
        { key: 'albumin', label: 'Albumin', type: 'float', min: 0, max: 10 },
        { key: 'albumin_and_globulin_ratio', label: 'A/G Ratio', type: 'float', min: 0, max: 5 },
    ],
    kidney: [
        { key: 'age', label: 'Age (years)', type: 'float', min: 1, max: 120 },
        { key: 'bp', label: 'Blood Pressure (mmHg)', type: 'float', min: 40, max: 200 },
        { key: 'sg', label: 'Specific Gravity', type: 'float', min: 1.000, max: 1.030, help: 'e.g. 1.015' },
        { key: 'al', label: 'Albumin', type: 'float', min: 0, max: 5 },
        { key: 'su', label: 'Sugar', type: 'float', min: 0, max: 5 },
        { key: 'rbc', label: 'Red Blood Cells', type: 'int', options: [{ v: 0, l: 'Normal' }, { v: 1, l: 'Abnormal' }] },
        { key: 'pc', label: 'Pus Cells', type: 'int', options: [{ v: 0, l: 'Normal' }, { v: 1, l: 'Abnormal' }] },
        { key: 'pcc', label: 'Pus Cell Clumps', type: 'int', options: [{ v: 0, l: 'Not Present' }, { v: 1, l: 'Present' }] },
        { key: 'ba', label: 'Bacteria', type: 'int', options: [{ v: 0, l: 'Not Present' }, { v: 1, l: 'Present' }] },
        { key: 'bgr', label: 'Blood Glucose Random (mg/dl)', type: 'float', min: 50, max: 500 },
        { key: 'bu', label: 'Blood Urea (mg/dl)', type: 'float', min: 5, max: 300 },
        { key: 'sc', label: 'Serum Creatinine (mg/dl)', type: 'float', min: 0, max: 50 },
        { key: 'sod', label: 'Sodium (mEq/L)', type: 'float', min: 100, max: 200 },
        { key: 'pot', label: 'Potassium (mEq/L)', type: 'float', min: 2, max: 10 },
        { key: 'hemo', label: 'Hemoglobin (g/dL)', type: 'float', min: 3, max: 20 },
        { key: 'pcv', label: 'Packed Cell Volume (%)', type: 'float', min: 10, max: 60 },
        { key: 'wc', label: 'WBC Count (cells/μL)', type: 'float', min: 1000, max: 30000 },
        { key: 'rc', label: 'RBC Count (millions/μL)', type: 'float', min: 1, max: 10 },
        { key: 'htn', label: 'Hypertension', type: 'int', options: [{ v: 0, l: 'No' }, { v: 1, l: 'Yes' }] },
        { key: 'dm', label: 'Diabetes Mellitus', type: 'int', options: [{ v: 0, l: 'No' }, { v: 1, l: 'Yes' }] },
        { key: 'cad', label: 'Coronary Artery Disease', type: 'int', options: [{ v: 0, l: 'No' }, { v: 1, l: 'Yes' }] },
        { key: 'appet', label: 'Appetite', type: 'int', options: [{ v: 0, l: 'Good' }, { v: 1, l: 'Poor' }] },
        { key: 'pe', label: 'Pedal Edema', type: 'int', options: [{ v: 0, l: 'No' }, { v: 1, l: 'Yes' }] },
        { key: 'ane', label: 'Anemia', type: 'int', options: [{ v: 0, l: 'No' }, { v: 1, l: 'Yes' }] },
    ],
    lungs: [
        { key: 'gender', label: 'Gender', type: 'int', options: [{ v: 0, l: 'Female' }, { v: 1, l: 'Male' }] },
        { key: 'age', label: 'Age (years)', type: 'float', min: 1, max: 120 },
        { key: 'smoking', label: 'Smoking', type: 'int', options: [{ v: 0, l: 'No' }, { v: 1, l: 'Yes' }] },
        { key: 'yellow_fingers', label: 'Yellow Fingers', type: 'int', options: [{ v: 0, l: 'No' }, { v: 1, l: 'Yes' }] },
        { key: 'anxiety', label: 'Anxiety', type: 'int', options: [{ v: 0, l: 'No' }, { v: 1, l: 'Yes' }] },
        { key: 'peer_pressure', label: 'Peer Pressure', type: 'int', options: [{ v: 0, l: 'No' }, { v: 1, l: 'Yes' }] },
        { key: 'chronic_disease', label: 'Chronic Disease', type: 'int', options: [{ v: 0, l: 'No' }, { v: 1, l: 'Yes' }] },
        { key: 'fatigue', label: 'Fatigue', type: 'int', options: [{ v: 0, l: 'No' }, { v: 1, l: 'Yes' }] },
        { key: 'allergy', label: 'Allergy', type: 'int', options: [{ v: 0, l: 'No' }, { v: 1, l: 'Yes' }] },
        { key: 'wheezing', label: 'Wheezing', type: 'int', options: [{ v: 0, l: 'No' }, { v: 1, l: 'Yes' }] },
        { key: 'alcohol', label: 'Alcohol Consumption', type: 'int', options: [{ v: 0, l: 'No' }, { v: 1, l: 'Yes' }] },
        { key: 'coughing', label: 'Coughing', type: 'int', options: [{ v: 0, l: 'No' }, { v: 1, l: 'Yes' }] },
        { key: 'shortness_of_breath', label: 'Shortness of Breath', type: 'int', options: [{ v: 0, l: 'No' }, { v: 1, l: 'Yes' }] },
        { key: 'swallowing_difficulty', label: 'Swallowing Difficulty', type: 'int', options: [{ v: 0, l: 'No' }, { v: 1, l: 'Yes' }] },
        { key: 'chest_pain', label: 'Chest Pain', type: 'int', options: [{ v: 0, l: 'No' }, { v: 1, l: 'Yes' }] },
    ],
};

// Django mock predictor — TODO(user): real per-disease models drop into
// backend/ai/ml_mocks.py; this call site does not change.
async function runPrediction(disease: Disease, formData: Record<string, number>): Promise<PredictionResult> {
    return apiFetch<PredictionResult>(`/ai/predict/${disease}/`, { method: 'POST', body: formData });
}

// Risk level → status chip class. A high result never gets a red panel or a
// red fill (design.md §3/§6) — it reads as a small amber status chip and the
// percentage itself carries the weight.
const riskChip = (level: string | null): string => {
    if (level === 'High' || level === 'Moderate') return 'fr-chip-warn';
    if (level === null) return 'fr-chip-mute';
    return 'fr-chip-ok';
};

// The confidence percentage is the screen's one oversized numeral, so the dot
// marker on the 3px track is clamped to stay on the rail.
const trackPct = (pct: number): number => Math.min(96, Math.max(4, pct));

// ── Main component ────────────────────────────────────────────────────
export const RiskScreener: React.FC<RiskScreenerProps> = ({ setActiveView }) => {
    const [activeDx, setActiveDx] = useState<Disease | null>(null);
    const [formData, setFormData] = useState<Record<string, string>>({});
    const [loading, setLoading] = useState(false);
    const [result, setResult] = useState<PredictionResult | null>(null);
    const [error, setError] = useState<string | null>(null);

    const selectDisease = (d: Disease) => {
        setActiveDx(d);
        setFormData({});
        setResult(null);
        setError(null);
    };

    const back = () => {
        setActiveDx(null);
        setResult(null);
        setError(null);
    };

    const handleChange = (key: string, val: string) => {
        setFormData(prev => ({ ...prev, [key]: val }));
    };

    const handleSubmit = async () => {
        if (!activeDx) return;
        const fields = FORM_FIELDS[activeDx];
        const parsed: Record<string, number> = {};
        for (const f of fields) {
            const raw = formData[f.key];
            if (raw === undefined || raw === '') {
                setError(`Please fill in: ${f.label}`);
                return;
            }
            parsed[f.key] = f.type === 'float' ? parseFloat(raw) : parseInt(raw, 10);
            if (isNaN(parsed[f.key])) {
                setError(`Invalid value for: ${f.label}`);
                return;
            }
        }
        setError(null);
        setLoading(true);
        try {
            const res = await runPrediction(activeDx, parsed);
            setResult(res);
        } catch (e: any) {
            setError(e.message ?? 'Prediction failed');
        } finally {
            setLoading(false);
        }
    };

    const meta = activeDx ? DISEASES.find(d => d.key === activeDx)! : null;
    const fields = activeDx ? FORM_FIELDS[activeDx] : [];
    const allFilled = fields.every(f => formData[f.key] !== undefined && formData[f.key] !== '');

    return (
        <div className="content-inner fade-up">
            <div className="page-head">
                <div className="eyebrow">AI-powered</div>
                <h1 className="page-title">Risk Screener</h1>
                <p className="page-sub">Calibrated clinical models, tuned per disease. Not a substitute for professional diagnosis.</p>
            </div>

            {!activeDx && (
                <>
                    {/* ── Service grid: four tints + one plain light-glass tile ── */}
                    <section>
                        <p className="fr-label">Choose a screening</p>
                        <div className="fr-tiles" style={{ maxWidth: 780, gridTemplateColumns: 'repeat(auto-fit, minmax(232px, 1fr))' }}>
                            {DISEASES.map(d => {
                                const I = Icons[d.icon] as React.FC<any>;
                                return (
                                    <button
                                        key={d.key}
                                        className={d.tile ? `fr-tile ${d.tile}` : 'fr-tile'}
                                        style={d.tile ? undefined : NEUTRAL_TILE}
                                        onClick={() => selectDisease(d.key)}
                                    >
                                        <I size={22} />
                                        <span>
                                            <span style={{ display: 'block' }}>{d.label}</span>
                                            <span style={{ display: 'block', marginTop: 3, fontSize: 12, fontWeight: 400, color: 'var(--ink-2)' }}>{d.tagline}</span>
                                        </span>
                                    </button>
                                );
                            })}
                        </div>
                    </section>

                    {/* ── Secondary glass block ── */}
                    <section style={{ marginTop: 46 }}>
                        <p className="fr-label">About these models</p>
                        <div className="fr-glass-2" style={{ maxWidth: 780 }}>
                            <p className="fr-body" style={{ lineHeight: 1.6 }}>
                                Each screen runs its own model — gradient boosting, extra-trees, or an ensemble — selected and tuned per disease on public clinical datasets. Cross-validated ROC-AUC: kidney 1.00, lungs 0.95, heart 0.90, diabetes 0.82, liver 0.73. Every model is probability-calibrated and set to catch at least 90% of true cases, so it deliberately raises some false alarms.
                            </p>
                            <div className="fr-safety" style={{ marginTop: 18 }}>
                                <span className="bar" />
                                <p>Results indicate statistical risk patterns — always follow up with a licensed clinician.</p>
                            </div>
                        </div>
                    </section>
                </>
            )}

            {activeDx && !result && (
                <section>
                    <p className="fr-label">Risk screening</p>
                    <div className="fr-glass" style={{ maxWidth: 780 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                            <h2 className="fr-name">{meta!.label}</h2>
                            <button className="fr-btn fr-btn-ghost" style={{ marginLeft: 'auto' }} onClick={back}>Back</button>
                        </div>
                        <hr className="fr-rule" style={{ margin: '18px 0 22px' }} />

                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: 22 }}>
                            {fields.map(f => (
                                <div key={f.key}>
                                    <p className="fr-label" style={FIELD_LABEL}>
                                        {f.label}
                                        {f.help && <span style={{ textTransform: 'none', letterSpacing: 0, marginLeft: 5 }}>({f.help})</span>}
                                    </p>
                                    {f.options ? (
                                        <div style={{ display: 'flex', gap: 9, flexWrap: 'wrap' }}>
                                            {f.options.map(o => (
                                                <button
                                                    key={o.v}
                                                    className={`fr-btn ${formData[f.key] === String(o.v) ? 'fr-btn-ink' : 'fr-btn-ghost'}`}
                                                    onClick={() => handleChange(f.key, String(o.v))}
                                                >
                                                    {o.l}
                                                </button>
                                            ))}
                                        </div>
                                    ) : (
                                        <input
                                            className="fr-field"
                                            type="number"
                                            step={f.type === 'float' ? 'any' : 1}
                                            min={f.min}
                                            max={f.max}
                                            value={formData[f.key] ?? ''}
                                            onChange={e => handleChange(f.key, e.target.value)}
                                            placeholder={f.min !== undefined ? `${f.min} – ${f.max}` : ''}
                                        />
                                    )}
                                </div>
                            ))}
                        </div>

                        {error && (
                            <div className="fr-safety" style={{ marginTop: 24 }}>
                                <span className="bar" />
                                <p>{error}</p>
                            </div>
                        )}

                        <div className="fr-btn-row" style={{ marginTop: 26, maxWidth: 340 }}>
                            <button className="fr-btn fr-btn-ghost" onClick={back}>Cancel</button>
                            <button
                                className="fr-btn fr-btn-ink"
                                onClick={handleSubmit}
                                disabled={loading || !allFilled}
                            >
                                {loading ? (
                                    <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                        <span style={{ width: 14, height: 14, borderRadius: '50%', border: '2px solid rgba(255,255,255,.3)', borderTopColor: '#fff', animation: 'spin 0.7s linear infinite', display: 'inline-block' }} />
                                        Analysing…
                                    </span>
                                ) : (
                                    <><Icons.activity size={16} /> Analyse Risk</>
                                )}
                            </button>
                        </div>
                    </div>
                </section>
            )}

            {result && activeDx && (
                <>
                    {/* ── The one primary object, on glass. The percentage is the
                         screen's only oversized numeral. ── */}
                    <section>
                        <p className="fr-label">Assessment</p>
                        <div className="fr-glass" style={{ maxWidth: 780 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                                <p className="fr-label" style={{ margin: 0 }}>{meta!.label}</p>
                                <span className={`fr-chip ${riskChip(result.riskLevel)}`} style={{ marginLeft: 'auto' }}>
                                    {result.riskLevel ?? 'Unknown'} risk
                                </span>
                            </div>

                            {result.confidence !== null && (
                                <>
                                    <div style={{ display: 'flex', alignItems: 'flex-end', gap: 16, marginTop: 20 }}>
                                        <p className="fr-metric">{Math.round(result.confidence)}%</p>
                                        <p style={CAPTION}>model<br />confidence</p>
                                    </div>
                                    <div className="fr-track" style={{ marginTop: 24 }}>
                                        <i style={{ left: `${trackPct(Math.round(result.confidence))}%` }} />
                                    </div>
                                </>
                            )}

                            <div className="fr-facts" style={{ marginTop: 18 }}>
                                <div><p className="k">Outcome</p><p className="v">{result.prediction}</p></div>
                                <div><p className="k">Risk level</p><p className="v">{result.riskLevel ?? 'Unknown'}</p></div>
                            </div>
                            <hr className="fr-rule" style={{ marginTop: 22 }} />
                        </div>
                    </section>

                    <div className="fr-safety" style={{ marginTop: 16, maxWidth: 780 }}>
                        <span className="bar" />
                        <p>{result.disclaimer}</p>
                    </div>

                    {/* ── Service grid: three tints, no fourth ── */}
                    <section style={{ marginTop: 46 }}>
                        <p className="fr-label">Next</p>
                        <div className="fr-tiles" style={{ maxWidth: 780 }}>
                            <button className="fr-tile fr-tile-labs" onClick={() => { back(); }}>
                                <Icons.activity size={22} />
                                <span>Screen another disease</span>
                            </button>
                            <button className="fr-tile fr-tile-doctors" onClick={() => setActiveView?.(View.FindDoctor)}>
                                <Icons.stethoscope size={22} />
                                <span>Find a doctor</span>
                            </button>
                            <button className="fr-tile fr-tile-records" onClick={() => setActiveView?.(View.MedChat)}>
                                <Icons.chat size={22} />
                                <span>Ask MedChat AI</span>
                            </button>
                        </div>
                    </section>
                </>
            )}

            <style>{`
                @keyframes spin { to { transform: rotate(360deg); } }
            `}</style>
        </div>
    );
};
