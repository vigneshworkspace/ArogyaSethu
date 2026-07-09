import React, { useState } from 'react';
import { Icons } from '../ui/Icons';
import { View } from '../../types';

interface RiskScreenerProps {
    t?: any;
    setActiveView?: (view: View) => void;
}

type Disease = 'diabetes' | 'heart' | 'liver' | 'kidney' | 'lungs';

interface PredictionResult {
    prediction: string;
    raw: number;
    confidence: number | null;
    risk_level: string | null;
    disclaimer: string;
}

// ── Disease metadata ──────────────────────────────────────────────────
const DISEASES: { key: Disease; label: string; icon: keyof typeof Icons; color: string; bg: string; tagline: string }[] = [
    { key: 'diabetes', label: 'Diabetes', icon: 'drop', color: 'var(--amber)', bg: 'var(--amber-soft)', tagline: 'Blood sugar & metabolic risk' },
    { key: 'heart', label: 'Heart Disease', icon: 'heart', color: 'var(--rose)', bg: 'var(--rose-soft)', tagline: 'Cardiac health screening' },
    { key: 'liver', label: 'Liver Disease', icon: 'flask', color: 'var(--green)', bg: 'var(--green-soft)', tagline: 'Liver function analysis' },
    { key: 'kidney', label: 'Kidney Disease', icon: 'activity', color: 'var(--primary)', bg: 'var(--primary-soft)', tagline: 'Renal function screening' },
    { key: 'lungs', label: 'Respiratory', icon: 'lungs', color: 'var(--ink-2)', bg: 'var(--surface-2)', tagline: 'Lung & respiratory health' },
];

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
        { key: 'direct_bilirubin', label: 'Direct Bilirubin', type: 'float', min: 0, max: 50 },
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

const API_BASE = import.meta.env.VITE_API_URL ?? 'http://localhost:8000/v1';

async function runPrediction(disease: Disease, formData: Record<string, number>): Promise<PredictionResult> {
    const token = localStorage.getItem('access_token');
    const res = await fetch(`${API_BASE}/predict/${disease}`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify(formData),
    });
    if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail ?? `Prediction failed (${res.status})`);
    }
    return res.json();
}

// Risk level → palette + icon. Single lookup shared by the gauge and the
// result banner (was a ternary copy-pasted three times).
const riskTheme = (level: string | null): { color: string; bg: string; icon: 'alert' | 'shield' } => {
    if (level === 'High') return { color: 'var(--rose)', bg: 'var(--rose-soft)', icon: 'alert' };
    if (level === 'Moderate') return { color: 'var(--amber)', bg: 'var(--amber-soft)', icon: 'alert' };
    return { color: 'var(--green)', bg: 'var(--green-soft)', icon: 'shield' };
};

// ── Risk gauge ────────────────────────────────────────────────────────
const RiskGauge: React.FC<{ pct: number; level: string | null }> = ({ pct, level }) => {
    const { color, bg } = riskTheme(level);
    const r = 54, circ = 2 * Math.PI * r;
    const offset = circ - (pct / 100) * circ;
    return (
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12 }}>
            <div style={{ position: 'relative', width: 130, height: 130 }}>
                <svg width={130} height={130} viewBox="0 0 130 130">
                    <circle cx={65} cy={65} r={r} fill="none" stroke="var(--surface-2)" strokeWidth={12} />
                    <circle
                        cx={65} cy={65} r={r} fill="none"
                        stroke={color} strokeWidth={12}
                        strokeDasharray={circ} strokeDashoffset={offset}
                        strokeLinecap="round"
                        style={{ transform: 'rotate(-90deg)', transformOrigin: '65px 65px', transition: 'stroke-dashoffset 0.8s ease' }}
                    />
                </svg>
                <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
                    <span style={{ fontSize: 24, fontWeight: 700, color }}>{pct}%</span>
                    <span style={{ fontSize: 11, color: 'var(--ink-3)', fontWeight: 500 }}>confidence</span>
                </div>
            </div>
            <span style={{ padding: '4px 14px', borderRadius: 99, background: bg, color, fontWeight: 600, fontSize: 13 }}>
                {level ?? 'Unknown'} Risk
            </span>
        </div>
    );
};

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
                <p className="page-sub">Powered by real XGBoost clinical models. Not a substitute for professional diagnosis.</p>
            </div>

            {!activeDx && (
                <div className="bento">
                    {DISEASES.map(d => {
                        const I = Icons[d.icon] as React.FC<any>;
                        return (
                            <div
                                key={d.key}
                                className="b4 card panel"
                                style={{ cursor: 'pointer', transition: 'transform .15s, box-shadow .15s' }}
                                onClick={() => selectDisease(d.key)}
                                onMouseEnter={e => { (e.currentTarget as HTMLElement).style.transform = 'translateY(-3px)'; }}
                                onMouseLeave={e => { (e.currentTarget as HTMLElement).style.transform = ''; }}
                            >
                                <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 12 }}>
                                    <div className="ph-icon" style={{ background: d.bg, color: d.color, width: 44, height: 44, borderRadius: 'var(--r)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                        <I size={22} />
                                    </div>
                                    <div>
                                        <div style={{ fontWeight: 700, fontSize: 16, color: 'var(--ink)' }}>{d.label}</div>
                                        <div style={{ fontSize: 12, color: 'var(--ink-3)' }}>{d.tagline}</div>
                                    </div>
                                </div>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: d.color, fontSize: 13, fontWeight: 600 }}>
                                    <span>Run screening</span>
                                    <Icons.arrow size={14} />
                                </div>
                            </div>
                        );
                    })}

                    {/* Info card */}
                    <div className="b12 card panel" style={{ background: 'var(--primary-soft)', border: '1px solid rgba(85,62,208,.15)' }}>
                        <div style={{ display: 'flex', gap: 16, alignItems: 'flex-start' }}>
                            <div style={{ padding: 10, borderRadius: 'var(--r)', background: 'var(--primary)', color: '#fff', flexShrink: 0 }}>
                                <Icons.shield size={20} />
                            </div>
                            <div>
                                <div style={{ fontWeight: 700, color: 'var(--primary)', marginBottom: 4 }}>About these models</div>
                                <div style={{ color: 'var(--ink-2)', fontSize: 13, lineHeight: 1.6 }}>
                                    These screens use XGBoost classifiers trained on clinical datasets: diabetes (AUC 0.83), heart (AUC 0.85), liver (AUC 0.98), lungs (AUC 0.93). Results indicate statistical risk patterns — always follow up with a licensed clinician.
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {activeDx && !result && (
                <div className="card panel" style={{ maxWidth: 720 }}>
                    <div className="panel-head">
                        <div className="ph-icon" style={{ background: meta!.bg, color: meta!.color }}>
                            {React.createElement(Icons[meta!.icon] as React.FC<any>, { size: 18 })}
                        </div>
                        <h3>{meta!.label} Screening</h3>
                        <button className="btn btn-ghost" style={{ marginLeft: 'auto', fontSize: 13 }} onClick={back}>
                            <span style={{ display: 'inline-flex', transform: 'rotate(90deg)' }}><Icons.chevron size={14} /></span> Back
                        </button>
                    </div>

                    <div className="panel-body">
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: 16, marginBottom: 24 }}>
                            {fields.map(f => (
                                <div key={f.key} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                                    <label style={{ fontSize: 12, fontWeight: 600, color: 'var(--ink-2)', textTransform: 'uppercase', letterSpacing: '.04em' }}>
                                        {f.label}
                                        {f.help && <span style={{ fontWeight: 400, textTransform: 'none', letterSpacing: 0, color: 'var(--ink-3)', marginLeft: 4 }}>({f.help})</span>}
                                    </label>
                                    {f.options ? (
                                        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                                            {f.options.map(o => (
                                                <button
                                                    key={o.v}
                                                    onClick={() => handleChange(f.key, String(o.v))}
                                                    style={{
                                                        padding: '6px 14px', borderRadius: 8, fontSize: 13, fontWeight: 500, cursor: 'pointer',
                                                        border: formData[f.key] === String(o.v) ? `2px solid ${meta!.color}` : '1.5px solid var(--border)',
                                                        background: formData[f.key] === String(o.v) ? meta!.bg : 'var(--surface)',
                                                        color: formData[f.key] === String(o.v) ? meta!.color : 'var(--ink-2)',
                                                        transition: 'all .12s',
                                                    }}
                                                >
                                                    {o.l}
                                                </button>
                                            ))}
                                        </div>
                                    ) : (
                                        <input
                                            type="number"
                                            step={f.type === 'float' ? 'any' : 1}
                                            min={f.min}
                                            max={f.max}
                                            value={formData[f.key] ?? ''}
                                            onChange={e => handleChange(f.key, e.target.value)}
                                            placeholder={f.min !== undefined ? `${f.min} – ${f.max}` : ''}
                                            style={{
                                                padding: '8px 12px', borderRadius: 8, fontSize: 14,
                                                border: '1.5px solid var(--border)', background: 'var(--surface)',
                                                color: 'var(--ink)', outline: 'none', width: '100%',
                                            }}
                                        />
                                    )}
                                </div>
                            ))}
                        </div>

                        {error && (
                            <div style={{ padding: '10px 14px', borderRadius: 8, background: 'var(--rose-soft)', color: 'var(--rose)', fontSize: 13, marginBottom: 16, display: 'flex', alignItems: 'center', gap: 8 }}>
                                <Icons.alert size={15} /> {error}
                            </div>
                        )}

                        <div style={{ display: 'flex', gap: 12 }}>
                            <button className="btn btn-ghost" onClick={back}>Cancel</button>
                            <button
                                className="btn btn-primary"
                                onClick={handleSubmit}
                                disabled={loading || !allFilled}
                                style={{ opacity: loading || !allFilled ? 0.6 : 1, pointerEvents: loading || !allFilled ? 'none' : 'auto' }}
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
                </div>
            )}

            {result && activeDx && (
                <div className="bento">
                    {/* Result banner */}
                    <div className="b8 card panel">
                        <div className="panel-head">
                            <div className="ph-icon" style={{ background: meta!.bg, color: meta!.color }}>
                                {React.createElement(Icons[meta!.icon] as React.FC<any>, { size: 18 })}
                            </div>
                            <h3>{meta!.label} Result</h3>
                        </div>
                        <div style={{ display: 'flex', gap: 32, alignItems: 'flex-start', flexWrap: 'wrap' }}>
                            {result.confidence !== null && (
                                <RiskGauge pct={Math.round(result.confidence)} level={result.risk_level} />
                            )}
                            <div style={{ flex: 1, minWidth: 200 }}>
                                <div style={{
                                    fontSize: 22, fontWeight: 700, color: 'var(--ink)', marginBottom: 8,
                                }}>
                                    {result.prediction}
                                </div>
                                {result.risk_level && (
                                    <div style={{
                                        display: 'inline-flex', alignItems: 'center', gap: 6, padding: '4px 12px',
                                        borderRadius: 99, marginBottom: 16,
                                        background: riskTheme(result.risk_level).bg,
                                        color: riskTheme(result.risk_level).color,
                                        fontWeight: 600, fontSize: 13,
                                    }}>
                                        {riskTheme(result.risk_level).icon === 'shield' ? <Icons.shield size={13} /> : <Icons.alert size={13} />}
                                        {result.risk_level} Risk Level
                                    </div>
                                )}
                                <div style={{ padding: '12px 16px', borderRadius: 10, background: 'var(--surface-2)', color: 'var(--ink-2)', fontSize: 12, lineHeight: 1.6 }}>
                                    <strong>Clinical note:</strong> {result.disclaimer}
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Action panel */}
                    <div className="b4 card panel">
                        <div className="panel-head">
                            <div className="ph-icon"><Icons.arrow size={18} /></div>
                            <h3>Next Steps</h3>
                        </div>
                        <div className="panel-body">
                            <button className="qa-link" onClick={() => { back(); }}>
                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}><Icons.activity size={15} /> Screen another disease</span>
                                <Icons.chevron size={15} />
                            </button>
                            <button className="qa-link" onClick={() => setActiveView?.(View.FindDoctor)}>
                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}><Icons.stethoscope size={15} /> Find a doctor</span>
                                <Icons.chevron size={15} />
                            </button>
                            <button className="qa-link" onClick={() => setActiveView?.(View.MedChat)}>
                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}><Icons.chat size={15} /> Ask MedChat AI</span>
                                <Icons.chevron size={15} />
                            </button>
                        </div>
                    </div>
                </div>
            )}

            <style>{`
                @keyframes spin { to { transform: rotate(360deg); } }
            `}</style>
        </div>
    );
};
