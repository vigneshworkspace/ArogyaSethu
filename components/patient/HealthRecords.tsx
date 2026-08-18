import React, { useEffect, useState } from 'react';
import { Icons } from '../ui/Icons';
import {
    listConsultations,
    listMedications,
    listAllergies,
    listLabResults,
    listTriageSessions,
    ConsultationDto,
    MedicationDto,
    AllergyDto,
    LabResultDto,
    TriageSessionDto,
} from '../../services/api';
import { LEVEL_COLOR, UrgencyLevel } from '../../services/triage';

interface HealthRecordsProps {
    t?: any;
}

type SectionState<T> = { loading: boolean; error: boolean; data: T[] };
const initial = <T,>(): SectionState<T> => ({ loading: true, error: false, data: [] });

const useSection = <T,>(fetcher: () => Promise<{ results: T[] }>, reloadKey: number): [SectionState<T>, () => void] => {
    const [state, setState] = useState<SectionState<T>>(initial<T>());
    const [tick, setTick] = useState(0);
    useEffect(() => {
        const ctrl = new AbortController();
        setState((s) => ({ ...s, loading: true, error: false }));
        fetcher()
            .then((res) => {
                if (ctrl.signal.aborted) return;
                setState({ loading: false, error: false, data: res.results ?? [] });
            })
            .catch(() => {
                if (ctrl.signal.aborted) return;
                setState({ loading: false, error: true, data: [] });
            });
        return () => ctrl.abort();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [reloadKey, tick]);
    return [state, () => setTick((n) => n + 1)];
};

const Card: React.FC<{ icon: React.ReactNode; iconStyle: React.CSSProperties; title: string; sub?: string; state: { loading: boolean; error: boolean }; onRetry: () => void; children: React.ReactNode }> = ({ icon, iconStyle, title, sub, state, onRetry, children }) => (
    <div className="card rec-card">
        <div className="rec-head">
            <div className="rh-icon" style={iconStyle}>{icon}</div>
            <h3>{title}</h3>
            {sub && <span className="rh-sub">{sub}</span>}
        </div>
        {state.loading ? (
            <p className="empty">Loading…</p>
        ) : state.error ? (
            <div className="empty" style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
                <Icons.alert size={16} /> Couldn’t load.
                <button className="btn btn-soft btn-sm" onClick={onRetry}>Retry</button>
            </div>
        ) : (
            children
        )}
    </div>
);

export const HealthRecords: React.FC<HealthRecordsProps> = () => {
    const [visits, retryVisits] = useSection<ConsultationDto>(listConsultations, 0);
    const [meds, retryMeds] = useSection<MedicationDto>(listMedications, 0);
    const [allergies, retryAllergies] = useSection<AllergyDto>(listAllergies, 0);
    const [labs, retryLabs] = useSection<LabResultDto>(listLabResults, 0);
    const [triage, retryTriage] = useSection<TriageSessionDto>(listTriageSessions, 0);
    const [expanded, setExpanded] = useState<number | null>(null);

    return (
        <div className="content-inner fade-up">
            <div className="page-head">
                <div className="eyebrow">Medical history</div>
                <h1 className="page-title">My Health Records</h1>
                <p className="page-sub">A comprehensive overview of your medical history.</p>
            </div>

            <div className="rec-stack">
                <Card
                    icon={<Icons.calendar size={20} />}
                    iconStyle={{ background: 'var(--primary-soft)', color: 'var(--primary)' }}
                    title="Recent Visits & Consultations"
                    sub={`${visits.data.length} records`}
                    state={visits}
                    onRetry={retryVisits}
                >
                    {visits.data.length ? visits.data.map((v) => (
                        <div className="visit" key={v.id}>
                            <div className="vdate">{v.date}</div>
                            <div className="vbody"><div className="vt">{v.title} · {v.doctor}</div><div className="vd">{v.notes || v.complaint}</div></div>
                        </div>
                    )) : <p className="empty">No visits recorded yet.</p>}
                </Card>

                <Card
                    icon={<Icons.pill size={20} />}
                    iconStyle={{ background: 'var(--primary-soft)', color: 'var(--primary)' }}
                    title="Current Medications"
                    sub={`${meds.data.filter((m) => m.active).length} active`}
                    state={meds}
                    onRetry={retryMeds}
                >
                    {meds.data.length ? meds.data.map((m) => (
                        <div className="med-row" key={m.id}>
                            <div className="mi"><Icons.pill size={18} /></div>
                            <div><div className="mn">{m.name} {m.dosage}</div><div className="md">{m.frequency}</div></div>
                            <span className="pill-tag">{m.active ? 'Active' : 'Inactive'}</span>
                        </div>
                    )) : <p className="empty">No medications on record.</p>}
                </Card>

                <Card
                    icon={<Icons.alert size={20} />}
                    iconStyle={{ background: 'var(--bad-soft)', color: 'var(--bad)' }}
                    title="Allergies"
                    state={allergies}
                    onRetry={retryAllergies}
                >
                    {allergies.data.length ? (
                        <div className="allergy-tags">{allergies.data.map((a) => <span className="allergy-tag" key={a.id}><Icons.alert size={14} /> {a.allergen} ({a.severity})</span>)}</div>
                    ) : <p className="empty">No known allergies.</p>}
                </Card>

                <Card
                    icon={<Icons.flask size={20} />}
                    iconStyle={{ background: 'var(--gold-soft)', color: 'var(--gold)' }}
                    title="Lab Results"
                    sub="Latest panel"
                    state={labs}
                    onRetry={retryLabs}
                >
                    {labs.data.length ? labs.data.map((l) => (
                        <div className="lab-row" key={l.id}>
                            <div className="ln">{l.testName}{l.abnormal ? ' ⚠' : ''}</div>
                            <div style={{ textAlign: 'right' }}>
                                <span className="lv">{l.value}</span> <span className="lu">{l.unit}</span>
                                <div className="lu">{l.resultDate}</div>
                            </div>
                        </div>
                    )) : <p className="empty">No lab results yet.</p>}
                </Card>

                <Card
                    icon={<Icons.chat size={20} />}
                    iconStyle={{ background: 'var(--primary-soft)', color: 'var(--primary)' }}
                    title="Past symptom checks"
                    sub={`${triage.data.length} checks`}
                    state={triage}
                    onRetry={retryTriage}
                >
                    {triage.data.length ? triage.data.map((s) => {
                        const color = LEVEL_COLOR[s.level as UrgencyLevel] ?? '#64748b';
                        const open = expanded === s.id;
                        return (
                            <div className="visit" key={s.id} style={{ cursor: 'pointer' }} onClick={() => setExpanded(open ? null : s.id)}>
                                <div className="vdate">{new Date(s.createdAt).toLocaleDateString()}</div>
                                <div className="vbody">
                                    <div className="vt" style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                                        <span style={{ background: color, color: '#fff', borderRadius: 6, padding: '2px 8px', fontSize: 11, fontWeight: 700 }}>{s.level}</span>
                                        <span style={{ opacity: 0.7, fontSize: 12 }}>{s.layerUsed}</span>
                                        {s.usedStub && <span style={{ background: 'rgba(0,0,0,.15)', borderRadius: 999, padding: '2px 8px', fontSize: 10, fontWeight: 700 }}>DEMO MODE</span>}
                                    </div>
                                    {open && <div className="vd">{s.rationale}</div>}
                                </div>
                            </div>
                        );
                    }) : <p className="empty">No symptom checks yet.</p>}
                </Card>
            </div>
        </div>
    );
};
