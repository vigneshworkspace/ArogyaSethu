import React, { useEffect, useState } from 'react';
import { Icons } from '../ui/Icons';
import { Avatar, useToast } from '../ui/primitives';
import { Pill } from '../ConsultationCard';
import type { BillingPrefill } from '../../types';
import { listPrescriptions, fillPrescription, rejectPrescription, ApiPrescription, ApiError } from '../../services/api';
import '../styles/roles.css';

interface PrescriptionQueueProps {
    t?: any;
    // Optional handoff into Billing (Job 7). When absent, Fill posts directly.
    onFill?: (p: BillingPrefill) => void;
}

export const PrescriptionQueue: React.FC<PrescriptionQueueProps> = ({ t, onFill }) => {
    const toast = useToast();
    const [list, setList] = useState<ApiPrescription[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(false);
    const [reloadKey, setReloadKey] = useState(0);

    const refetch = () => setReloadKey((k) => k + 1);

    useEffect(() => {
        const ctrl = new AbortController();
        setLoading(true);
        setError(false);
        listPrescriptions('pending')
            .then((page) => { if (!ctrl.signal.aborted) { setList(page.results ?? []); setLoading(false); } })
            .catch(() => { if (!ctrl.signal.aborted) { setError(true); setLoading(false); } });
        return () => ctrl.abort();
    }, [reloadKey]);

    const fill = async (rx: ApiPrescription) => {
        // If a Billing handoff is wired (Job 7), prefer it — it fills as part of billing.
        if (onFill) {
            onFill({ prescriptionId: rx.id, medication: rx.medication, qty: rx.quantity, patientName: rx.patientName });
            return;
        }
        try {
            await fillPrescription(rx.id);
            toast(`${rx.medication} filled`);
            refetch();
        } catch (e) {
            const detail = e instanceof ApiError ? (e.body?.detail || `Error ${e.status}`) : 'Could not fill';
            toast(String(detail));
            refetch();
        }
    };

    const reject = async (rx: ApiPrescription) => {
        try {
            await rejectPrescription(rx.id);
            toast(`${rx.medication} rejected`);
            refetch();
        } catch (e) {
            const detail = e instanceof ApiError ? (e.body?.detail || `Error ${e.status}`) : 'Could not reject';
            toast(String(detail));
            refetch();
        }
    };

    return (
        <div className="content-inner fade-up">
            <div className="toolbar">
                <div className="page-head" style={{ marginBottom: 0 }}>
                    <div className="eyebrow">Pharmacy</div>
                    <h1 className="page-title">{t?.sidebar?.prescriptionQueue ?? 'Prescription Queue'}</h1>
                    <p className="page-sub">Review incoming prescriptions and fill them.</p>
                </div>
                <Pill tone="warn" label={`${list.length} waiting`} />
            </div>

            {loading ? (
                <div className="card panel"><div className="empty-block"><div>Loading…</div></div></div>
            ) : error ? (
                <div className="card panel"><div className="empty-block" style={{ display: 'flex', gap: 12, alignItems: 'center', justifyContent: 'center' }}>
                    <Icons.alert size={20} /> Couldn’t load prescriptions.
                    <button className="btn btn-soft btn-sm" onClick={refetch}>Retry</button>
                </div></div>
            ) : list.length === 0 ? (
                <div className="card panel"><div className="empty-block">
                    <span className="eb-ico"><Icons.check size={28} /></span>
                    <div>Queue is clear — no pending prescriptions.</div>
                </div></div>
            ) : (
                <div className="roster-grid">
                    {list.map((rx) => (
                        <div className="card roster-card" key={rx.id}>
                            <div className="rc-top">
                                <Avatar name={rx.patientName} size={44} />
                                <div style={{ flex: 1, minWidth: 0 }}>
                                    <div className="lr-name">{rx.patientName}</div>
                                    <div className="lr-sub"><span className="lr-mono">{rx.patientId || '—'}</span></div>
                                </div>
                                <Pill tone="info" label="New" />
                            </div>

                            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 14, fontFamily: 'var(--mono)', fontSize: 11, color: 'var(--ink-3)', letterSpacing: '.04em' }}>
                                <span style={{ color: 'var(--primary-ink)' }}>Rx #{rx.id}</span>
                                {rx.createdAt && (<><span>·</span><Icons.clock size={13} />{new Date(rx.createdAt).toLocaleTimeString()}</>)}
                            </div>

                            <div className="row-list" style={{ marginTop: 12 }}>
                                <div className="list-row" style={{ padding: '11px 4px' }}>
                                    <span className="stat-ico" style={{ width: 34, height: 34 }}><Icons.pill size={15} /></span>
                                    <div className="lr-id">
                                        <div className="lr-name" style={{ fontSize: 13.5 }}>{rx.medication} {rx.dosage}</div>
                                        <div className="lr-sub">Dispense qty {rx.quantity}{rx.instructions ? ` · ${rx.instructions}` : ''}</div>
                                    </div>
                                </div>
                            </div>

                            <div className="lr-sub" style={{ marginTop: 12, paddingTop: 12, borderTop: '1px solid var(--hairline)' }}>
                                <Icons.stethoscope size={13} /> {rx.doctorName || '—'}
                            </div>

                            <div className="rc-actions">
                                <button className="btn btn-ghost btn-sm" onClick={() => reject(rx)}><Icons.arrow size={15} /> Reject</button>
                                <button className="btn btn-primary btn-sm" onClick={() => fill(rx)}><Icons.check size={15} /> {onFill ? 'Fill & Bill' : 'Fill'}</button>
                            </div>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
};

export default PrescriptionQueue;
