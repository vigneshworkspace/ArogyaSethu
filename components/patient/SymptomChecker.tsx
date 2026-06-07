import React, { useState } from 'react';
import { Icons } from '../ui/Icons';
import { View } from '../../types';

interface SymptomCheckerProps {
    t?: any;
    languageName?: string;
    setActiveView?: (view: View) => void;
}

interface Symptom {
    id: string;
    label: string;
    icon: keyof typeof Icons;
}

interface Condition {
    name: string;
    desc: string;
    pct: number;
}

const SYMPTOMS: Symptom[] = [
    { id: 'fever', label: 'Fever', icon: 'thermometer' },
    { id: 'cough', label: 'Cough', icon: 'message' },
    { id: 'headache', label: 'Headache', icon: 'alert' },
    { id: 'fatigue', label: 'Fatigue', icon: 'clock' },
    { id: 'sorethroat', label: 'Sore throat', icon: 'heart' },
    { id: 'nausea', label: 'Nausea', icon: 'flask' },
    { id: 'bodyache', label: 'Body aches', icon: 'user' },
    { id: 'breath', label: 'Shortness of breath', icon: 'shield' },
    { id: 'dizzy', label: 'Dizziness', icon: 'globe' },
];

function buildConditions(selected: string[], severity: string | null): Condition[] {
    const base: Condition[] = [];
    const has = (id: string) => selected.includes(id);
    if (has('fever') || has('cough') || has('sorethroat')) base.push({ name: 'Common cold or flu', desc: 'Viral upper-respiratory infection', pct: 72 });
    if (has('headache') || has('fatigue')) base.push({ name: 'Tension headache / fatigue', desc: 'Often stress or dehydration related', pct: 58 });
    if (has('nausea') || has('dizzy')) base.push({ name: 'Gastrointestinal upset', desc: 'May be diet or a mild viral cause', pct: 44 });
    if (has('breath')) base.push({ name: 'Respiratory concern', desc: 'Worth prompt medical evaluation', pct: 50 });
    if (has('bodyache')) base.push({ name: 'Viral myalgia', desc: 'Muscle aches accompanying infection', pct: 40 });
    if (!base.length) base.push({ name: 'Non-specific symptoms', desc: 'Monitor and rest; consult if persistent', pct: 35 });
    if (severity === 'severe') base.forEach((c) => { c.pct = Math.min(95, c.pct + 12); });
    return base.sort((a, b) => b.pct - a.pct).slice(0, 3);
}

export const SymptomChecker: React.FC<SymptomCheckerProps> = ({ setActiveView }) => {
    const [step, setStep] = useState(0);
    const [selected, setSelected] = useState<string[]>([]);
    const [severity, setSeverity] = useState<string | null>(null);
    const [duration, setDuration] = useState<string | null>(null);

    const toggle = (id: string) => setSelected((s) => s.includes(id) ? s.filter((x) => x !== id) : [...s, id]);
    const reset = () => { setStep(0); setSelected([]); setSeverity(null); setDuration(null); };

    const severities = [
        { key: 'mild', lvl: 'Mild', desc: 'Noticeable but manageable' },
        { key: 'moderate', lvl: 'Moderate', desc: 'Affecting daily activity' },
        { key: 'severe', lvl: 'Severe', desc: 'Hard to function' },
    ];
    const durations = [
        { key: '1', lvl: '< 1 day', desc: 'Just started' },
        { key: '3', lvl: '1–3 days', desc: 'A few days' },
        { key: '7', lvl: '4–7 days', desc: 'About a week' },
        { key: '8', lvl: '> 1 week', desc: 'Ongoing' },
    ];
    const urgent = severity === 'severe' || selected.includes('breath');
    const conditions = buildConditions(selected, severity);

    return (
        <div className="content-inner fade-up">
            <div className="page-head">
                <div className="eyebrow">Guided check</div>
                <h1 className="page-title">Symptom Checker</h1>
                <p className="page-sub">Answer a few questions for general guidance — not a diagnosis.</p>
            </div>

            <div className="card sc-card">
                <div className="sc-steps">{[0, 1, 2, 3].map((i) => <div key={i} className={`sc-step ${i <= step ? 'done' : ''}`} />)}</div>

                {step === 0 && (
                    <div className="fade-up">
                        <h2 className="sc-q">What are you experiencing?</h2>
                        <p className="sc-help">Select all symptoms that apply.</p>
                        <div className="sym-grid">{SYMPTOMS.map((s) => {
                            const I = Icons[s.icon] || Icons.heart;
                            const sel = selected.includes(s.id);
                            return (
                                <button key={s.id} className={`sym ${sel ? 'sel' : ''}`} onClick={() => toggle(s.id)}>
                                    <span className="ico"><I size={18} /></span>{s.label}
                                    <span className="check"><Icons.check size={18} /></span>
                                </button>
                            );
                        })}</div>
                        <div className="sc-footer">
                            <span className="page-sub" style={{ margin: 0 }}>{selected.length} selected</span>
                            <button className="btn btn-primary" onClick={() => selected.length && setStep(1)} style={selected.length ? {} : { opacity: .5, pointerEvents: 'none' }}>Continue <Icons.arrow size={18} /></button>
                        </div>
                    </div>
                )}

                {step === 1 && (
                    <div className="fade-up">
                        <h2 className="sc-q">How severe are your symptoms?</h2>
                        <p className="sc-help">Pick the option that best describes how you feel.</p>
                        <div className="scale-row">{severities.map((s) => (
                            <button key={s.key} className={`scale-btn ${severity === s.key ? 'sel' : ''}`} onClick={() => setSeverity(s.key)}>
                                <div className="lvl">{s.lvl}</div><div className="desc">{s.desc}</div>
                            </button>
                        ))}</div>
                        <div className="sc-footer">
                            <button className="btn btn-ghost" onClick={() => setStep(0)}>Back</button>
                            <button className="btn btn-primary" onClick={() => severity && setStep(2)} style={severity ? {} : { opacity: .5, pointerEvents: 'none' }}>Continue <Icons.arrow size={18} /></button>
                        </div>
                    </div>
                )}

                {step === 2 && (
                    <div className="fade-up">
                        <h2 className="sc-q">How long have you had them?</h2>
                        <p className="sc-help">This helps gauge how your symptoms are progressing.</p>
                        <div className="scale-row">{durations.map((d) => (
                            <button key={d.key} className={`scale-btn ${duration === d.key ? 'sel' : ''}`} onClick={() => setDuration(d.key)}>
                                <div className="lvl">{d.lvl}</div><div className="desc">{d.desc}</div>
                            </button>
                        ))}</div>
                        <div className="sc-footer">
                            <button className="btn btn-ghost" onClick={() => setStep(1)}>Back</button>
                            <button className="btn btn-primary" onClick={() => duration && setStep(3)} style={duration ? {} : { opacity: .5, pointerEvents: 'none' }}>See guidance <Icons.arrow size={18} /></button>
                        </div>
                    </div>
                )}

                {step === 3 && (
                    <div className="fade-up">
                        <div className={`result-banner ${urgent ? 'warn' : 'ok'}`}>
                            <div className="rb-icon">{urgent ? <Icons.alert size={26} /> : <Icons.shield size={26} />}</div>
                            <div>
                                <h3>{urgent ? 'Consider seeing a doctor soon' : 'Likely manageable at home'}</h3>
                                <p>{urgent ? 'Based on your answers, we recommend a consultation. If you have severe difficulty breathing or chest pain, seek emergency care now.' : 'Your symptoms appear mild. Rest, stay hydrated, and monitor for changes. Book a consult if things worsen.'}</p>
                            </div>
                        </div>
                        <p className="section-label">Possible related conditions</p>
                        <div className="cond-list">{conditions.map((c) => (
                            <div className="cond" key={c.name}>
                                <div className="pct">{c.pct}%</div>
                                <div style={{ flex: 1 }}>
                                    <div className="cn">{c.name}</div>
                                    <div className="cd">{c.desc}</div>
                                    <div className="bar"><i style={{ width: c.pct + '%' }} /></div>
                                </div>
                            </div>
                        ))}</div>
                        <div className="sc-footer">
                            <button className="btn btn-ghost" onClick={reset}>Start over</button>
                            <button className="btn btn-primary" onClick={() => setActiveView?.(View.FindDoctor)}><Icons.stethoscope size={18} /> Find a Doctor</button>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
};
