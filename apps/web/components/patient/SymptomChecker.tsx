import React, { useEffect, useState } from 'react';
import { Icons } from '../ui/Icons';
import { View } from '../../types';
import { apiFetch } from '../../services/api';

interface SymptomCheckerProps {
    t?: any;
    language?: string;      // i18n code sent to the AI so guidance matches the UI language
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

// Condition rows are bare on the canvas, hairline-separated. One rule beats
// threading an index prop through the map.
const SCOPED_CSS = `
.sc-conds > * + * { border-top: 1px solid rgba(29,26,40,.07); }
`;

// Footer sits under a hairline, 34px below the options (design.md §7).
const FOOTER: React.CSSProperties = { marginTop: 34, paddingTop: 20, borderTop: '1px solid rgba(29,26,40,.09)' };
// "Not yet" state for the ink primary — keeps the original pointer-events guard.
const INERT: React.CSSProperties = { background: 'rgba(255,255,255,.45)', color: 'var(--ink-4)', pointerEvents: 'none' };
const PCT: React.CSSProperties = {
    fontFamily: 'var(--display)', fontWeight: 600, fontSize: 21, letterSpacing: '-.02em',
    color: 'var(--ink)', width: 58, flexShrink: 0,
};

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

export const SymptomChecker: React.FC<SymptomCheckerProps> = ({ language = 'en', setActiveView }) => {
    const [step, setStep] = useState(0);
    const [selected, setSelected] = useState<string[]>([]);
    const [severity, setSeverity] = useState<string | null>(null);
    const [duration, setDuration] = useState<string | null>(null);
    const [aiReply, setAiReply] = useState('');
    const [aiLoading, setAiLoading] = useState(false);

    const toggle = (id: string) => setSelected((s) => s.includes(id) ? s.filter((x) => x !== id) : [...s, id]);
    const reset = () => { setStep(0); setSelected([]); setSeverity(null); setDuration(null); setAiReply(''); };

    // On the results step, ask the server-side AI (Django /api/ai/symptoms/ —
    // Gemini with a canned fallback) for guidance in the user's language. The
    // local heuristic list below still renders instantly either way.
    useEffect(() => {
        if (step !== 3) return;
        let cancelled = false;
        setAiLoading(true);
        setAiReply('');
        const labels = SYMPTOMS.filter((s) => selected.includes(s.id)).map((s) => s.label).join(', ');
        const text = `Symptoms: ${labels || 'unspecified'}. Severity: ${severity ?? 'unspecified'}. Duration: ${duration ?? 'unspecified'} day(s).`;
        apiFetch<{ reply: string }>('/ai/symptoms/', { method: 'POST', body: { symptoms: text, language } })
            .then((data) => { if (!cancelled) setAiReply(data.reply); })
            .catch(() => { /* panel simply doesn't render */ })
            .finally(() => { if (!cancelled) setAiLoading(false); });
        return () => { cancelled = true; };
    }, [step]);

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
            <style>{SCOPED_CSS}</style>

            {/* No 40px page title here: the step question is this screen's one
                oversized element, so the heading becomes a section label. */}
            <p className="fr-label" style={{ marginBottom: 18 }}>Symptom checker</p>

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
                    <div className="sc-footer" style={FOOTER}>
                        <span style={{ fontSize: 13, color: 'var(--ink-2)' }}>{selected.length} selected</span>
                        <button className="fr-btn fr-btn-ink" onClick={() => selected.length && setStep(1)} style={selected.length ? undefined : INERT}>Continue <Icons.arrow size={17} /></button>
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
                    <div className="sc-footer" style={FOOTER}>
                        <button className="fr-btn fr-btn-ghost" onClick={() => setStep(0)}>Back</button>
                        <button className="fr-btn fr-btn-ink" onClick={() => severity && setStep(2)} style={severity ? undefined : INERT}>Continue <Icons.arrow size={17} /></button>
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
                    <div className="sc-footer" style={FOOTER}>
                        <button className="fr-btn fr-btn-ghost" onClick={() => setStep(1)}>Back</button>
                        <button className="fr-btn fr-btn-ink" onClick={() => duration && setStep(3)} style={duration ? undefined : INERT}>See guidance <Icons.arrow size={17} /></button>
                    </div>
                </div>
            )}

            {step === 3 && (
                <div className="fade-up">
                    {/* The verdict is the results step's one oversized line — no
                        banner, no red panel, no second competing numeral. */}
                    <h2 className="sc-q">{urgent ? 'Consider seeing a doctor soon' : 'Likely manageable at home'}</h2>
                    <p className="sc-help" style={{ marginBottom: 20 }}>
                        {urgent
                            ? 'Based on your answers, we recommend a consultation.'
                            : 'Your symptoms appear mild. Rest, stay hydrated, and monitor for changes. Book a consult if things worsen.'}
                    </p>

                    {/* Urgency and the medical disclaimer share one safety note:
                        a 4px accent bar, never a red panel. */}
                    <div className="fr-safety">
                        <span style={{ width: 4, flexShrink: 0, borderRadius: 999, background: 'var(--alert)' }} />
                        <p>
                            {urgent
                                ? 'If you have severe difficulty breathing or chest pain, seek emergency care now. This is general guidance, not a diagnosis.'
                                : 'This is general guidance, not a diagnosis. Speak to a clinician if your symptoms persist or get worse.'}
                        </p>
                    </div>

                    {(aiLoading || aiReply) && (
                        <div className="fr-glass-2" style={{ marginTop: 34 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
                                <span className="fr-orb fr-orb-sm" style={{ width: 22, height: 22 }} />
                                <p className="fr-label" style={{ margin: 0 }}>MedChat guidance</p>
                            </div>
                            {aiLoading
                                ? <p style={{ margin: 0, fontSize: 13, color: 'var(--ink-3)' }}>Getting personalised guidance…</p>
                                : <p style={{ margin: 0, fontSize: 14.5, lineHeight: 1.6, color: 'var(--ink)', whiteSpace: 'pre-line' }}>{aiReply}</p>
                            }
                        </div>
                    )}

                    <div style={{ marginTop: 46 }}>
                        <p className="fr-label">Possible related conditions</p>
                        <div className="sc-conds">{conditions.map((c) => (
                            <div key={c.name} style={{ display: 'flex', alignItems: 'center', gap: 18, padding: '15px 0' }}>
                                <span style={PCT}>{c.pct}%</span>
                                <div style={{ flex: 1, minWidth: 0 }}>
                                    <p style={{ margin: 0, fontSize: 15, fontWeight: 500, color: 'var(--ink)' }}>{c.name}</p>
                                    <p className="fr-meta" style={{ marginTop: 3, fontSize: 12.5 }}>{c.desc}</p>
                                    <div className="bar" style={{ marginTop: 10 }}><i style={{ width: c.pct + '%' }} /></div>
                                </div>
                            </div>
                        ))}</div>
                    </div>

                    <div className="sc-footer" style={FOOTER}>
                        <button className="fr-btn fr-btn-ghost" onClick={reset}>Start over</button>
                        <button className="fr-btn fr-btn-ink" onClick={() => setActiveView?.(View.FindDoctor)}><Icons.stethoscope size={17} /> Find a Doctor</button>
                    </div>
                </div>
            )}
        </div>
    );
};
