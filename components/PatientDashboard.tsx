import React from 'react';
import { Icons } from './ui/Icons';
import { Sparkline, useToast } from './ui/primitives';
import { View, User } from '../types';

interface PatientDashboardProps {
    t?: any;
    setActiveView?: (view: View) => void;
    user?: User | null;
}

const VITALS = [
    { k: 'Blood Pressure', v: '118/76', u: 'mmHg', ref: 'Ref · 90–120 / 60–80', tr: [124, 121, 119, 120, 118] },
    { k: 'Total Cholesterol', v: '184', u: 'mg/dL', ref: 'Ref · below 200', tr: [201, 196, 191, 187, 184] },
    { k: 'Fasting Glucose', v: '92', u: 'mg/dL', ref: 'Ref · 70–99', tr: [98, 96, 94, 90, 92] },
];

const RECENT = [
    { date: 'July 20, 2024', title: 'Follow-up Checkup', doc: 'Dr. Emily Carter', note: 'Reviewed medication response. Stable progress, continue current plan.' },
    { date: 'Jan 15, 2024', title: 'Annual Physical Exam', doc: 'Dr. Emily Carter', note: 'All vitals within normal range. Recommended routine bloodwork.' },
];

export const PatientDashboard: React.FC<PatientDashboardProps> = ({ setActiveView, user }) => {
    const toast = useToast();
    const go = (view: View) => setActiveView?.(view);
    const firstName = (user?.name?.trim().split(' ')[0]) || 'John';

    return (
        <div className="content-inner fade-up">
            <div className="page-head">
                <div className="eyebrow">Command center</div>
                <h1 className="page-title">Welcome back, {firstName}</h1>
                <p className="page-sub">Your health systems, at a glance.</p>
            </div>

            <button className="ask-bar" onClick={() => go(View.MedChat)}>
                <span className="ab-icon"><Icons.chat size={19} /></span>
                <span className="ab-text">Ask MedChat a health question…</span>
                <kbd>Enter</kbd>
                <span className="ab-go"><Icons.arrow size={18} /></span>
            </button>

            <div className="bento">
                <div className="card panel b7">
                    <div className="panel-head">
                        <div className="ph-icon"><Icons.heart size={19} /></div>
                        <h3>Vital Signs</h3>
                        <span className="ph-tag">Updated Jul 20</span>
                    </div>
                    <div className="vital-list">
                        {VITALS.map((x) => (
                            <div className="vital-row" key={x.k}>
                                <div className="vr-main">
                                    <div className="vr-label">{x.k}</div>
                                    <div className="vr-ref">{x.ref}</div>
                                </div>
                                <div className="vr-spark"><Sparkline data={x.tr} /></div>
                                <div className="vr-read"><span className="vr-num">{x.v}</span><span className="vr-unit">{x.u}</span></div>
                                <span className="vr-flag">Normal</span>
                            </div>
                        ))}
                    </div>
                </div>

                <div className="card panel b5">
                    <div className="panel-head">
                        <div className="ph-icon"><Icons.calendar size={19} /></div>
                        <h3>Upcoming Appointment</h3>
                    </div>
                    <div className="appt-when">JUL 22, 2024 · 02:30 PM</div>
                    <div className="appt-doc">Dr. Emily Carter</div>
                    <div className="appt-type">Annual Physical Exam</div>
                    <div className="appt-meta"><Icons.pin size={15} /> Clinic Room B</div>
                    <button className="btn btn-soft btn-sm" style={{ marginTop: 20, alignSelf: 'flex-start' }} onClick={() => toast('Appointment details opened')}>View details</button>
                </div>

                <div className="card panel b5">
                    <div className="panel-head">
                        <div className="ph-icon"><Icons.dashboard size={19} /></div>
                        <h3>Quick Actions</h3>
                    </div>
                    <button className="qa-link" onClick={() => go(View.FindDoctor)}>Book a new appointment <Icons.arrow size={17} /></button>
                    <button className="qa-link" onClick={() => go(View.HealthRecords)}>View all health records <Icons.arrow size={17} /></button>
                    <button className="qa-link" onClick={() => toast('Opening secure message…')}>Message your doctor <Icons.arrow size={17} /></button>
                    <button className="qa-link" onClick={() => go(View.SymptomChecker)}>Run a symptom check <Icons.arrow size={17} /></button>
                </div>

                <div className="card panel b7">
                    <div className="panel-head">
                        <div className="ph-icon"><Icons.activity size={19} /></div>
                        <h3>Recent Activity</h3>
                        <span className="ph-tag">{RECENT.length} entries</span>
                    </div>
                    <div className="timeline">
                        {RECENT.map((v) => (
                            <div className="tl-item" key={v.date}>
                                <div className="tl-date">{v.date}</div>
                                <div className="tl-body">
                                    <div className="tl-t">{v.title} · {v.doc}</div>
                                    <div className="tl-d">{v.note}</div>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            </div>
        </div>
    );
};
