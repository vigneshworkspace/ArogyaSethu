import React, { useEffect, useState } from 'react';
import { Icons } from './ui/Icons';
import { Sparkline, Avatar } from './ui/primitives';
import { View, User } from '../types';
import { listAppointments, matchDoctors, AppointmentDto, DoctorMatchDto } from '../services/api';

interface PatientDashboardProps {
    t?: any;
    setActiveView?: (view: View) => void;
    user?: User | null;
    // Join a live appointment call (channel already known). Provided by App.
    onJoinCall?: (channelName: string, peerName: string) => void;
}

const VITALS = [
    { k: 'Blood Pressure', v: '118/76', u: 'mmHg', ref: 'Ref · 90–120 / 60–80', tr: [124, 121, 119, 120, 118] },
    { k: 'Total Cholesterol', v: '184', u: 'mg/dL', ref: 'Ref · below 200', tr: [201, 196, 191, 187, 184] },
    { k: 'Fasting Glucose', v: '92', u: 'mg/dL', ref: 'Ref · 70–99', tr: [98, 96, 94, 90, 92] },
];

// Join window: from 10 min before start until end (same rule as mobile).
const canJoin = (a: AppointmentDto): boolean => {
    if (a.status !== 'booked') return false;
    if (a.kind === 'instant_video') return true;
    if (!a.slot) return false;
    const now = Date.now();
    const start = new Date(a.slot.startsAt).getTime();
    const end = new Date(a.slot.endsAt).getTime();
    return now >= start - 10 * 60 * 1000 && now <= end;
};

const apptTime = (a: AppointmentDto): string => {
    if (a.kind === 'instant_video' || !a.slot) return 'Instant';
    try {
        return new Date(a.slot.startsAt).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
    } catch {
        return 'Scheduled';
    }
};

export const PatientDashboard: React.FC<PatientDashboardProps> = ({ setActiveView, user, onJoinCall }) => {
    const go = (view: View) => setActiveView?.(view);
    const firstName = (user?.name?.trim().split(' ')[0]) || 'there';

    const [appts, setAppts] = useState<AppointmentDto[]>([]);
    const [favourites, setFavourites] = useState<DoctorMatchDto[]>([]);

    useEffect(() => {
        const ctrl = new AbortController();
        listAppointments()
            .then((res) => { if (!ctrl.signal.aborted) setAppts(res.results ?? []); })
            .catch(() => { /* soft — card shows empty */ });
        matchDoctors({})
            .then((list) => { if (!ctrl.signal.aborted) setFavourites((Array.isArray(list) ? list : []).slice(0, 4)); })
            .catch(() => {});
        return () => ctrl.abort();
    }, []);

    const upcoming = appts.filter((a) => a.status === 'booked');

    return (
        <div className="content-inner fade-up">
            <div className="page-head">
                <div className="eyebrow">Command center</div>
                <h1 className="page-title">Welcome back, {firstName}</h1>
                <p className="page-sub">Your health systems, at a glance.</p>
            </div>

            <button className="ask-bar" onClick={() => go(View.MedChat)}>
                <span className="ab-icon"><Icons.chat size={19} /></span>
                <span className="ab-text">Describe a symptom to MedChat…</span>
                <kbd>Enter</kbd>
                <span className="ab-go"><Icons.arrow size={18} /></span>
            </button>

            <div className="bento">
                <div className="card panel b7">
                    <div className="panel-head">
                        <div className="ph-icon"><Icons.heart size={19} /></div>
                        <h3>Vital Signs</h3>
                        <span className="ph-tag">Demo data</span>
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
                        <h3>Upcoming appointments</h3>
                        <span className="ph-tag">{upcoming.length}</span>
                    </div>
                    {upcoming.length ? upcoming.map((a) => (
                        <div key={a.id} style={{ borderTop: '1px solid var(--border, #e2e8f0)', paddingTop: 10, marginTop: 10 }}>
                            <div className="appt-doc">{a.doctor?.name ?? 'Doctor'}</div>
                            <div className="appt-type">{a.doctor?.speciality ?? a.kind}</div>
                            <div className="appt-meta"><Icons.clock size={15} /> {apptTime(a)}</div>
                            {canJoin(a) && (
                                <button
                                    className="btn btn-primary btn-sm"
                                    style={{ marginTop: 10 }}
                                    onClick={() => onJoinCall?.(a.channelName, a.doctor?.name ?? 'Doctor')}
                                >
                                    <Icons.video size={15} /> Join call
                                </button>
                            )}
                        </div>
                    )) : (
                        <p className="empty" style={{ marginTop: 10 }}>No upcoming appointments. <button className="qa-link" onClick={() => go(View.FindDoctor)}>Find a doctor</button></p>
                    )}
                </div>

                <div className="card panel b5">
                    <div className="panel-head">
                        <div className="ph-icon"><Icons.dashboard size={19} /></div>
                        <h3>Quick Actions</h3>
                    </div>
                    <button className="qa-link" onClick={() => go(View.FindDoctor)}>Find a doctor <Icons.arrow size={17} /></button>
                    <button className="qa-link" onClick={() => go(View.HealthRecords)}>View all health records <Icons.arrow size={17} /></button>
                    <button className="qa-link" onClick={() => go(View.VoiceTriage)}>Start a voice check <Icons.arrow size={17} /></button>
                    <button className="qa-link" onClick={() => go(View.MedChat)}>Chat about a symptom <Icons.arrow size={17} /></button>
                </div>

                <div className="card panel b7">
                    <div className="panel-head">
                        <div className="ph-icon"><Icons.stethoscope size={19} /></div>
                        <h3>Doctors for you</h3>
                        <span className="ph-tag">{favourites.length}</span>
                    </div>
                    {favourites.length ? (
                        <div className="row-list">
                            {favourites.map((d) => (
                                <div className="list-row" key={d.id} onClick={() => go(View.FindDoctor)} style={{ cursor: 'pointer' }}>
                                    <Avatar name={d.name} size={38} />
                                    <div className="lr-id">
                                        <div className="lr-name">{d.name}</div>
                                        <div className="lr-sub">{d.speciality} · {d.city}</div>
                                    </div>
                                    <Icons.chevron size={16} />
                                </div>
                            ))}
                        </div>
                    ) : (
                        <p className="empty">No doctors available right now.</p>
                    )}
                    <button className="btn btn-soft btn-sm" style={{ marginTop: 14 }} onClick={() => go(View.FindDoctor)}>Browse all doctors</button>
                </div>
            </div>
        </div>
    );
};
