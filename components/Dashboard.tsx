import React, { useEffect, useRef, useState } from 'react';
import { StatCard } from './StatCard';
import { View } from '../types';
import { Icons } from './ui/Icons';
import { listAppointments, listPatients, AppointmentDto } from '../services/api';
import { LEVEL_COLOR, UrgencyLevel } from '../services/triage';
import './styles/roles.css';

interface DashboardProps {
    t?: any;
    setActiveView?: (view: View) => void;
    // Join a waiting instant call. Provided by App.
    onJoinCall?: (channelName: string, peerName: string) => void;
}

const POLL_MS = 15_000;

const isWaitingInstant = (a: AppointmentDto): boolean => {
    if (a.kind !== 'instant_video' || a.status !== 'booked') return false;
    const created = new Date(a.createdAt).getTime();
    return Date.now() - created < 10 * 60 * 1000; // last 10 minutes
};

const apptTime = (a: AppointmentDto): string => {
    if (a.kind === 'instant_video' || !a.slot) return 'Instant';
    try {
        return new Date(a.slot.startsAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    } catch {
        return 'Scheduled';
    }
};

const TriageChip: React.FC<{ level: UrgencyLevel; rationale: string }> = ({ level, rationale }) => (
    <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginTop: 4 }}>
        <span style={{ background: LEVEL_COLOR[level] ?? '#64748b', color: '#fff', borderRadius: 6, padding: '2px 8px', fontSize: 11, fontWeight: 700 }}>{level}</span>
        <span style={{ fontSize: 12, opacity: 0.75 }}>{rationale}</span>
    </div>
);

export const Dashboard: React.FC<DashboardProps> = ({ t, setActiveView, onJoinCall }) => {
    const tt = t?.dashboardPage ?? {};
    const [appts, setAppts] = useState<AppointmentDto[]>([]);
    const [patientCount, setPatientCount] = useState<number | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(false);
    const failCount = useRef(0);

    const go = (v: View) => setActiveView?.(v);

    const load = (soft = false) => {
        listAppointments()
            .then((res) => {
                setAppts(res.results ?? []);
                setLoading(false);
                setError(false);
                failCount.current = 0;
            })
            .catch(() => {
                failCount.current += 1;
                if (!soft || failCount.current >= 3) setError(true);
                setLoading(false);
            });
    };

    useEffect(() => {
        load(false);
        listPatients()
            .then((res) => setPatientCount(res.count ?? res.results?.length ?? 0))
            .catch(() => setPatientCount(null));
        // Instant-call fallback poll (degraded-RTM path).
        const id = setInterval(() => load(true), POLL_MS);
        return () => clearInterval(id);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const booked = appts.filter((a) => a.status === 'booked');
    const waiting = appts.filter(isWaitingInstant);

    return (
        <div className="content-inner fade-up">
            <div className="page-head">
                <div className="eyebrow">Clinician</div>
                <h1 className="page-title">{tt.title ?? 'Dashboard'}</h1>
                <p className="page-sub">{tt.subtitle ?? 'Welcome back, Doctor.'}</p>
            </div>

            {waiting.length > 0 && (
                <div className="card panel" style={{ borderColor: '#dc2626', marginBottom: 16 }}>
                    {waiting.map((a) => (
                        <div key={a.id} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '4px 0' }}>
                            <span style={{ width: 10, height: 10, borderRadius: '50%', background: '#dc2626', animation: 'pulse 1.2s infinite' }} />
                            <div style={{ flex: 1 }}>
                                <strong>Patient waiting</strong> — {a.patientName || 'Incoming call'}
                            </div>
                            <button className="btn btn-primary btn-sm" onClick={() => onJoinCall?.(a.channelName, a.patientName || 'Patient')}>
                                <Icons.video size={15} /> Join video call
                            </button>
                        </div>
                    ))}
                </div>
            )}

            <div className="stat-grid" style={{ marginBottom: 20 }}>
                <StatCard label={tt.totalPatients ?? 'Total Patients'} value={patientCount ?? '—'} icon={<Icons.user size={18} />} tone="primary" />
                <StatCard label={tt.todayConsultations ?? 'Booked appointments'} value={booked.length} icon={<Icons.stethoscope size={18} />} tone="info" />
                <StatCard label="Waiting now" value={waiting.length} icon={<Icons.activity size={18} />} tone={waiting.length ? 'warn' : 'ok'} />
                <StatCard label="Completed" value={appts.filter((a) => a.status === 'completed').length} icon={<Icons.doc size={18} />} tone="ok" />
            </div>

            <div className="bento">
                <div className="b8 card panel">
                    <div className="panel-head">
                        <span className="ph-icon"><Icons.calendar size={18} /></span>
                        <h3>{tt.todaySchedule ?? 'Appointments'}</h3>
                        <span className="ph-tag">{booked.length} active</span>
                    </div>
                    <div className="panel-body">
                        {loading ? (
                            <p className="empty">Loading…</p>
                        ) : error ? (
                            <div className="empty" style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
                                <Icons.alert size={16} /> Couldn’t load appointments.
                                <button className="btn btn-soft btn-sm" onClick={() => { setLoading(true); load(false); }}>Retry</button>
                            </div>
                        ) : booked.length ? (
                            <div className="row-list">
                                {booked.map((a) => (
                                    <div className="list-row" key={a.id} style={{ alignItems: 'flex-start' }}>
                                        <span className="stat-ico info" style={{ width: 38, height: 38 }}><Icons.stethoscope size={16} /></span>
                                        <div className="lr-id" style={{ flex: 1 }}>
                                            <div className="lr-name">{a.patientName || 'Patient'}</div>
                                            <div className="lr-sub">{apptTime(a)} · {a.kind === 'instant_video' ? 'Instant video' : 'Scheduled'}</div>
                                            {a.triageSummary && (
                                                <TriageChip level={a.triageSummary.level as UrgencyLevel} rationale={a.triageSummary.rationale} />
                                            )}
                                        </div>
                                        <button className="btn btn-ghost btn-sm" onClick={() => onJoinCall?.(a.channelName, a.patientName || 'Patient')}>
                                            <Icons.video size={15} /> Join
                                        </button>
                                    </div>
                                ))}
                            </div>
                        ) : (
                            <div className="empty-block">
                                <span className="eb-ico"><Icons.calendar size={28} /></span>
                                <div>{tt.noConsultationsToday ?? 'No appointments scheduled.'}</div>
                            </div>
                        )}
                    </div>
                </div>

                <div className="b4 card panel">
                    <div className="panel-head">
                        <span className="ph-icon"><Icons.arrow size={18} /></span>
                        <h3>Quick Actions</h3>
                    </div>
                    <div className="panel-body">
                        <button className="qa-link" onClick={() => go(View.Patients)}><span style={{ display: 'inline-flex', alignItems: 'center', gap: 11 }}><Icons.user size={16} /> Patient roster</span><Icons.chevron size={16} /></button>
                        <button className="qa-link" onClick={() => go(View.Consultations)}><span style={{ display: 'inline-flex', alignItems: 'center', gap: 11 }}><Icons.stethoscope size={16} /> Consultations</span><Icons.chevron size={16} /></button>
                        <button className="qa-link" onClick={() => go(View.Search)}><span style={{ display: 'inline-flex', alignItems: 'center', gap: 11 }}><Icons.search size={16} /> Global search</span><Icons.chevron size={16} /></button>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default Dashboard;
