import React from 'react';
import { Icons, IconProps } from './ui/Icons';
import { Avatar, useToast } from './ui/primitives';
import { mockDoctors } from '../data/mockData';
import { View, User } from '../types';

interface PatientDashboardProps {
    t?: any;
    setActiveView?: (view: View) => void;
    user?: User | null;
}

type Vital = { k: string; v: string; u: string; icon: keyof typeof Icons; bg: string; fg: string; d?: string; dir?: 'up' | 'down' };
const HR_VITALS: Vital[] = [
    { k: 'Heart Rate', v: '72', u: 'bpm', icon: 'heart', bg: 'var(--rose-soft)', fg: 'var(--rose)', d: '+2%', dir: 'up' },
    { k: 'Temperature', v: '36.8', u: '°C', icon: 'thermometer', bg: 'var(--amber-soft)', fg: 'var(--amber)' },
    { k: 'Glucose', v: '92', u: 'mg/dL', icon: 'drop', bg: 'var(--violet-soft)', fg: 'var(--violet)', d: '−4%', dir: 'down' },
    { k: 'SpO₂', v: '98', u: '%', icon: 'lungs', bg: 'var(--sky-soft)', fg: 'var(--sky)' },
    { k: 'Blood Pressure', v: '118/76', u: 'mmHg', icon: 'activity', bg: 'var(--green-soft)', fg: 'var(--green)' },
    { k: 'BMI', v: '22.4', u: 'kg/m²', icon: 'user', bg: 'var(--primary-soft)', fg: 'var(--primary)' },
];

type Day = { x: string; v: number; h: number; peak?: boolean };
const WEEK: Day[] = [
    { x: 'Mon', v: 68, h: 60 }, { x: 'Tue', v: 74, h: 73 }, { x: 'Wed', v: 80, h: 94, peak: true },
    { x: 'Thu', v: 71, h: 67 }, { x: 'Fri', v: 66, h: 56 }, { x: 'Sat', v: 70, h: 65 }, { x: 'Sun', v: 72, h: 70 },
];

const RECENT = [
    { date: 'July 20, 2024', title: 'Follow-up Checkup', doc: 'Dr. Emily Carter', note: 'Reviewed medication response. Stable progress, continue current plan.' },
    { date: 'Jan 15, 2024', title: 'Annual Physical Exam', doc: 'Dr. Emily Carter', note: 'All vitals within normal range. Recommended routine bloodwork.' },
];

export const PatientDashboard: React.FC<PatientDashboardProps> = ({ setActiveView, user }) => {
    const toast = useToast();
    const go = (view: View) => setActiveView?.(view);
    const firstName = (user?.name?.trim().split(' ')[0]) || 'John';
    const favourites = mockDoctors.slice(0, 4);

    return (
        <div className="content-inner fade-up">
            <div className="page-head">
                <div className="eyebrow">Patient · Overview</div>
                <h1 className="page-title">Welcome back, {firstName}</h1>
                <p className="page-sub">Here's your health overview for today.</p>
            </div>

            <button className="ask-bar" onClick={() => go(View.MedChat)}>
                <span className="ab-icon"><Icons.chat size={19} /></span>
                <span className="ab-text">Ask MedChat a health question…</span>
                <kbd>Enter</kbd>
                <span className="ab-go"><Icons.arrow size={18} /></span>
            </button>

            <div className="bento">
                {/* Health records — vitals grid + readiness gauge */}
                <div className="card panel b8">
                    <div className="panel-head">
                        <div className="ph-icon" style={{ background: 'var(--rose-soft)', color: 'var(--rose)' }}><Icons.heart size={19} /></div>
                        <h3>Health Records</h3>
                        <span className="ph-tag">Updated Jul 20</span>
                    </div>
                    <div style={{ display: 'flex', gap: 22 }}>
                        <div className="hr-grid">
                            {HR_VITALS.map((x) => {
                                const I = (Icons[x.icon] || Icons.heart) as React.FC<IconProps>;
                                return (
                                    <div className="hr-vital" key={x.k}>
                                        <div className="hv-icon" style={{ background: x.bg, color: x.fg }}><I size={17} /></div>
                                        <div><div className="hv-k">{x.k}</div><div className="hv-v">{x.v}</div><div className="hv-u">{x.u}</div></div>
                                        {x.d && <span className={`hv-delta ${x.dir ?? ''}`}>{x.d}</span>}
                                    </div>
                                );
                            })}
                        </div>
                        <div className="hr-report">
                            <div className="gauge" style={{ ['--p' as any]: 95 }}><div className="gv"><div className="gp">95%</div><div className="gl">Normal</div></div></div>
                            <div className="rep-note">Last visit · Jul 20</div>
                            <button className="btn btn-soft btn-sm" style={{ marginTop: 8 }} onClick={() => go(View.HealthRecords)}>View details</button>
                        </div>
                    </div>
                </div>

                {/* Book + next appointment */}
                <div className="b4" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                    <button className="book-card" onClick={() => go(View.FindDoctor)}>
                        <div style={{ flex: 1, textAlign: 'left' }}><div className="bc-label">Schedule a visit</div><div className="bc-title">Book a new appointment</div></div>
                        <span className="bc-go"><Icons.plus size={20} /></span>
                    </button>
                    <div className="card panel" style={{ flex: 1 }}>
                        <div className="panel-head"><div className="ph-icon"><Icons.calendar size={19} /></div><h3>Next Appointment</h3></div>
                        <div className="appt-when">JUL 22, 2024 · 02:30 PM</div>
                        <div className="appt-doc">Dr. Emily Carter</div>
                        <div className="appt-type">Annual Physical Exam</div>
                        <div className="appt-meta"><Icons.pin size={15} /> Clinic Room B</div>
                    </div>
                </div>

                {/* Weekly heart-rate chart */}
                <div className="card panel b8">
                    <div className="panel-head">
                        <div className="ph-icon" style={{ background: 'var(--green-soft)', color: 'var(--green)' }}><Icons.activity size={19} /></div>
                        <h3>Heart Rate</h3>
                        <span className="ph-tag">This week</span>
                    </div>
                    <div className="chart-tabs"><button className="chart-tab active">Heart Rate</button><button className="chart-tab" onClick={() => toast('Blood pressure trend')}>Blood Pressure</button></div>
                    <div className="bars">
                        {WEEK.map((d) => (
                            <div className={`bar-col ${d.peak ? 'peak' : ''}`} key={d.x}>
                                <div className="bar-track" style={{ height: d.h + '%' }}>{d.peak && <span className="bar-tip">{d.v} bpm</span>}</div>
                                <span className="bar-x">{d.x}</span>
                            </div>
                        ))}
                    </div>
                </div>

                {/* Favourite doctors */}
                <div className="card panel b4">
                    <div className="panel-head"><div className="ph-icon" style={{ background: 'var(--amber-soft)', color: 'var(--amber)' }}><Icons.star size={19} /></div><h3>Favourites</h3></div>
                    {favourites.map((d) => (
                        <div className="fav-row" key={d.id}>
                            <Avatar name={d.name} size={36} />
                            <div><div className="fn">{d.name}</div><div className="fs">{d.speciality}</div></div>
                            <button className="fbtn" title="Book" onClick={() => go(View.FindDoctor)}><Icons.calendar size={16} /></button>
                        </div>
                    ))}
                </div>

                {/* Recent activity */}
                <div className="card panel b8">
                    <div className="panel-head"><div className="ph-icon" style={{ background: 'var(--sky-soft)', color: 'var(--sky)' }}><Icons.records size={19} /></div><h3>Recent Activity</h3><span className="ph-tag">{RECENT.length} entries</span></div>
                    <div className="timeline">
                        {RECENT.map((v) => (
                            <div className="tl-item" key={v.date}>
                                <div className="tl-date">{v.date}</div>
                                <div className="tl-body"><div className="tl-t">{v.title} · {v.doc}</div><div className="tl-d">{v.note}</div></div>
                            </div>
                        ))}
                    </div>
                </div>

                {/* Quick actions */}
                <div className="card panel b4">
                    <div className="panel-head"><div className="ph-icon"><Icons.dashboard size={19} /></div><h3>Quick Actions</h3></div>
                    <button className="qa-link" onClick={() => go(View.FindDoctor)}>Book a new appointment <Icons.arrow size={17} /></button>
                    <button className="qa-link" onClick={() => go(View.HealthRecords)}>View all health records <Icons.arrow size={17} /></button>
                    <button className="qa-link" onClick={() => toast('Opening secure message…')}>Message your doctor <Icons.arrow size={17} /></button>
                    <button className="qa-link" onClick={() => go(View.SymptomChecker)}>Run a symptom check <Icons.arrow size={17} /></button>
                </div>
            </div>
        </div>
    );
};
