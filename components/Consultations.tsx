import React, { useEffect, useState } from 'react';
import { View } from '../types';
import { Icons } from './ui/Icons';
import { listAppointments, listConsultations, AppointmentDto, ConsultationDto } from '../services/api';
import { LEVEL_COLOR, UrgencyLevel } from '../services/triage';
import './styles/roles.css';

interface ConsultationsProps {
    t?: any;
    setActiveView?: (view: View) => void;
    onJoinCall?: (channelName: string, peerName: string) => void;
}

const apptTime = (a: AppointmentDto): string => {
    if (a.kind === 'instant_video' || !a.slot) return 'Instant';
    try {
        return new Date(a.slot.startsAt).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
    } catch {
        return 'Scheduled';
    }
};

const canJoin = (a: AppointmentDto): boolean => {
    if (a.status !== 'booked') return false;
    if (a.kind === 'instant_video') return true;
    if (!a.slot) return false;
    const now = Date.now();
    return now >= new Date(a.slot.startsAt).getTime() - 10 * 60 * 1000 && now <= new Date(a.slot.endsAt).getTime();
};

export const Consultations: React.FC<ConsultationsProps> = ({ t, onJoinCall }) => {
    const tt = t?.consultationsPage ?? {};
    const [appts, setAppts] = useState<AppointmentDto[]>([]);
    const [legacy, setLegacy] = useState<ConsultationDto[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(false);
    const [reloadKey, setReloadKey] = useState(0);
    const [showLegacy, setShowLegacy] = useState(false);

    useEffect(() => {
        const ctrl = new AbortController();
        setLoading(true);
        setError(false);
        Promise.allSettled([listAppointments(), listConsultations()]).then(([a, c]) => {
            if (ctrl.signal.aborted) return;
            if (a.status === 'fulfilled') setAppts(a.value.results ?? []);
            else setError(true);
            if (c.status === 'fulfilled') setLegacy(c.value.results ?? []);
            setLoading(false);
        });
        return () => ctrl.abort();
    }, [reloadKey]);

    return (
        <div className="content-inner fade-up">
            <div className="page-head">
                <div className="eyebrow">Clinical</div>
                <h1 className="page-title">{tt.title ?? 'Consultations'}</h1>
                <p className="page-sub">{tt.subtitle ?? 'Your appointments and visit history.'}</p>
            </div>

            <div className="res-group">
                <div className="section-head"><h3>Appointments</h3><span className="count">{appts.length}</span></div>
                {loading ? (
                    <div className="card panel"><div className="empty-block"><div>Loading…</div></div></div>
                ) : error ? (
                    <div className="card panel"><div className="empty-block" style={{ display: 'flex', gap: 12, alignItems: 'center', justifyContent: 'center' }}>
                        <Icons.alert size={20} /> Couldn’t load appointments.
                        <button className="btn btn-soft btn-sm" onClick={() => setReloadKey((k) => k + 1)}>Retry</button>
                    </div></div>
                ) : appts.length ? (
                    <div className="card panel" style={{ paddingTop: 8, paddingBottom: 8 }}>
                        <div className="row-list">
                            {appts.map((a) => (
                                <div className="list-row" key={a.id} style={{ alignItems: 'flex-start' }}>
                                    <span className="stat-ico info" style={{ width: 38, height: 38 }}><Icons.stethoscope size={16} /></span>
                                    <div className="lr-id" style={{ flex: 1 }}>
                                        <div className="lr-name">{a.patientName || a.doctor?.name || 'Consultation'}</div>
                                        <div className="lr-sub">{apptTime(a)} · {a.status}</div>
                                        {a.triageSummary && (
                                            <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 4 }}>
                                                <span style={{ background: LEVEL_COLOR[a.triageSummary.level as UrgencyLevel] ?? '#64748b', color: '#fff', borderRadius: 6, padding: '2px 8px', fontSize: 11, fontWeight: 700 }}>{a.triageSummary.level}</span>
                                                <span style={{ fontSize: 12, opacity: 0.75 }}>{a.triageSummary.rationale}</span>
                                            </div>
                                        )}
                                    </div>
                                    {canJoin(a) && (
                                        <button className="btn btn-primary btn-sm" onClick={() => onJoinCall?.(a.channelName, a.patientName || 'Patient')}>
                                            <Icons.video size={15} /> Join
                                        </button>
                                    )}
                                </div>
                            ))}
                        </div>
                    </div>
                ) : (
                    <div className="card panel"><div className="empty-block"><span className="eb-ico"><Icons.stethoscope size={28} /></span><div>No appointments yet.</div></div></div>
                )}
            </div>

            {legacy.length > 0 && (
                <div className="res-group">
                    <div className="section-head" style={{ cursor: 'pointer' }} onClick={() => setShowLegacy((v) => !v)}>
                        <h3>Visit history (legacy records)</h3>
                        <span className="count">{legacy.length}</span>
                        <Icons.chevron size={16} />
                    </div>
                    {showLegacy && (
                        <div className="card panel" style={{ paddingTop: 8, paddingBottom: 8 }}>
                            <div className="row-list">
                                {legacy.map((c) => (
                                    <div className="list-row" key={c.id}>
                                        <span className="stat-ico" style={{ width: 38, height: 38 }}><Icons.calendar size={16} /></span>
                                        <div className="lr-id">
                                            <div className="lr-name">{c.title}</div>
                                            <div className="lr-sub">{c.patientName} · {c.date} · {c.status}</div>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
};

export default Consultations;
