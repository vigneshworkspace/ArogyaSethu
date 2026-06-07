import React from 'react';
import { Icons } from '../ui/Icons';
import { useToast } from '../ui/primitives';

interface HealthRecordsProps {
    t?: any;
}

const VISITS = [
    { date: 'July 20, 2024', title: 'Follow-up Checkup', doc: 'Dr. Emily Carter', note: 'Reviewed medication response. Stable progress, continue current plan.' },
    { date: 'Jan 15, 2024', title: 'Annual Physical Exam', doc: 'Dr. Emily Carter', note: 'All vitals within normal range. Recommended routine bloodwork.' },
];
const MEDICATIONS = [
    { name: 'Atorvastatin 10mg', dose: 'Once daily, evening', tag: 'Active' },
    { name: 'Vitamin D3 2000 IU', dose: 'Once daily, morning', tag: 'Active' },
];
const ALLERGIES = ['Penicillin', 'Pollen'];
const LABS = [
    { name: 'Total Cholesterol', value: '184', unit: 'mg/dL', date: 'Jul 20, 2024' },
    { name: 'Blood Pressure', value: '118/76', unit: 'mmHg', date: 'Jul 20, 2024' },
    { name: 'Fasting Glucose', value: '92', unit: 'mg/dL', date: 'Jan 15, 2024' },
];

export const HealthRecords: React.FC<HealthRecordsProps> = () => {
    const toast = useToast();
    return (
        <div className="content-inner fade-up">
            <div className="page-head">
                <div className="eyebrow">Medical history</div>
                <h1 className="page-title">My Health Records</h1>
                <p className="page-sub">A comprehensive overview of your medical history.</p>
            </div>

            <div className="rec-stack">
                <div className="card rec-card">
                    <div className="rec-head">
                        <div className="rh-icon" style={{ background: 'var(--primary-soft)', color: 'var(--primary)' }}><Icons.calendar size={20} /></div>
                        <h3>Recent Visits &amp; Consultations</h3>
                        <span className="rh-sub">{VISITS.length} records</span>
                    </div>
                    {VISITS.map((v) => (
                        <div className="visit" key={v.date}>
                            <div className="vdate">{v.date}</div>
                            <div className="vbody"><div className="vt">{v.title} · {v.doc}</div><div className="vd">{v.note}</div></div>
                        </div>
                    ))}
                </div>

                <div className="card rec-card">
                    <div className="rec-head">
                        <div className="rh-icon" style={{ background: 'var(--primary-soft)', color: 'var(--primary)' }}><Icons.pill size={20} /></div>
                        <h3>Current Medications</h3>
                        <span className="rh-sub">{MEDICATIONS.length} active</span>
                    </div>
                    {MEDICATIONS.map((m) => (
                        <div className="med-row" key={m.name}>
                            <div className="mi"><Icons.pill size={18} /></div>
                            <div><div className="mn">{m.name}</div><div className="md">{m.dose}</div></div>
                            <span className="pill-tag">{m.tag}</span>
                        </div>
                    ))}
                </div>

                <div className="card rec-card">
                    <div className="rec-head">
                        <div className="rh-icon" style={{ background: 'var(--bad-soft)', color: 'var(--bad)' }}><Icons.alert size={20} /></div>
                        <h3>Allergies</h3>
                    </div>
                    <div className="allergy-tags">{ALLERGIES.map((a) => <span className="allergy-tag" key={a}><Icons.alert size={14} /> {a}</span>)}</div>
                </div>

                <div className="card rec-card">
                    <div className="rec-head">
                        <div className="rh-icon" style={{ background: 'var(--gold-soft)', color: 'var(--gold)' }}><Icons.flask size={20} /></div>
                        <h3>Lab Results</h3>
                        <span className="rh-sub">Latest panel</span>
                    </div>
                    {LABS.map((l) => (
                        <div className="lab-row" key={l.name}>
                            <div className="ln">{l.name}</div>
                            <div style={{ textAlign: 'right' }}>
                                <span className="lv">{l.value}</span> <span className="lu">{l.unit}</span>
                                <div className="lu">{l.date}</div>
                            </div>
                        </div>
                    ))}
                    <button className="btn btn-soft btn-sm" style={{ marginTop: 18 }} onClick={() => toast('Downloading full report…')}><Icons.doc size={16} /> Download full report</button>
                </div>
            </div>
        </div>
    );
};
