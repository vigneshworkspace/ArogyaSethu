import React, { useEffect, useState } from 'react';
import { Icons } from '../ui/Icons';
import { Avatar, useToast } from '../ui/primitives';
import { apiFetch, ApiError } from '../../services/api';
import '../styles/roles.css';

// Wired to Django /api/prescriptions/ (FIFO queue). Statuses mirror the
// backend: pending → filled | rejected. Filling a stock-linked prescription
// decrements inventory server-side and refuses when stock is insufficient.

type RxStatus = 'pending' | 'filled' | 'rejected';

interface Rx {
    id: number;
    patientName: string;
    patientId?: string;
    doctorName?: string;
    medication: string;
    inventoryItem?: number | null;
    stockQuantity?: number | null;
    stockIsLow?: boolean | null;
    dosage?: string;
    quantity: number;
    instructions?: string;
    status: RxStatus;
    createdAt: string;
}

const unwrap = (data: unknown): Rx[] => {
    if (Array.isArray(data)) return data as Rx[];
    if (data && typeof data === 'object' && Array.isArray((data as any).results)) return (data as any).results;
    return [];
};

// Hairline row separator (design.md §3 — list rows).
const ROW = '1px solid rgba(29,26,40,.07)';

// Tinted chip fills only — no red, no filled alert panels.
const statusMeta: Record<RxStatus, { cls: string; label: string }> = {
    pending: { cls: 'fr-chip-warn', label: 'Pending' },
    filled: { cls: 'fr-chip-ok', label: 'Filled' },
    rejected: { cls: 'fr-chip-mute', label: 'Rejected' },
};

// `short` = not enough stock to dispense (gates the Fill action).
const stockChip = (rx: Rx): { cls: string; label: string; short: boolean } | null => {
    if (rx.stockQuantity === null || rx.stockQuantity === undefined) return null;
    if (rx.stockQuantity < rx.quantity) return { cls: 'fr-chip-mute', label: `Out of stock (${rx.stockQuantity} left)`, short: true };
    if (rx.stockIsLow) return { cls: 'fr-chip-warn', label: `Low stock (${rx.stockQuantity})`, short: false };
    return { cls: 'fr-chip-ok', label: `In stock (${rx.stockQuantity})`, short: false };
};

const fmtTime = (iso: string): string => new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

export const PrescriptionQueue: React.FC<{ t?: any }> = ({ t }) => {
    const toast = useToast();
    const [list, setList] = useState<Rx[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [busyId, setBusyId] = useState<number | null>(null);

    useEffect(() => {
        let cancelled = false;
        apiFetch('/prescriptions/')
            .then((data) => { if (!cancelled) setList(unwrap(data)); })
            .catch(() => { if (!cancelled) setError('Could not load the prescription queue.'); })
            .finally(() => { if (!cancelled) setLoading(false); });
        return () => { cancelled = true; };
    }, []);

    const act = async (rx: Rx, verb: 'fill' | 'reject') => {
        setBusyId(rx.id);
        try {
            const updated = await apiFetch<Rx>(`/prescriptions/${rx.id}/${verb}/`, { method: 'POST' });
            setList((prev) => prev.map((p) => (p.id === rx.id ? updated : p)));
            toast(verb === 'fill' ? `Filled ${rx.medication} for ${rx.patientName}` : `Rejected RX-${rx.id}`);
        } catch (e) {
            const detail = e instanceof ApiError && (e.data as any)?.detail;
            toast(detail || `Could not ${verb} — approved pharmacy only.`);
        } finally {
            setBusyId(null);
        }
    };

    const pending = list.filter((r) => r.status === 'pending');
    const done = list.filter((r) => r.status !== 'pending');
    const filled = done.filter((r) => r.status === 'filled').length;
    const rejected = done.filter((r) => r.status === 'rejected').length;

    const next = pending[0];
    const restPending = pending.slice(1);
    // Share of the day's prescriptions still waiting — a meaningful range.
    const trackPct = list.length > 0 ? Math.round((pending.length / list.length) * 100) : 0;

    // Fill / Reject: ink primary + glass secondary, both flex:1 in a 9px row.
    const actions = (rx: Rx, canFill: boolean, fillLabel: string) => (
        <div className="fr-btn-row">
            <button
                className="fr-btn fr-btn-ghost"
                disabled={busyId === rx.id}
                onClick={() => act(rx, 'reject')}
            >
                Reject
            </button>
            <button
                className="fr-btn fr-btn-ink"
                disabled={busyId === rx.id || !canFill}
                title={canFill ? '' : 'Not enough stock'}
                onClick={() => act(rx, 'fill')}
            >
                <Icons.check size={15} />
                {busyId === rx.id ? 'Working…' : fillLabel}
            </button>
        </div>
    );

    return (
        <div className="content-inner fade-up">
            <p className="fr-label" style={{ marginBottom: 13 }}>Pharmacy</p>
            <p className="fr-name">{t?.sidebar?.prescriptionQueue ?? 'Prescription Queue'}</p>
            <p className="fr-body" style={{ marginTop: 11, color: 'var(--ink-2)' }}>
                Review and dispense incoming prescriptions — stock updates automatically.
            </p>

            {/* ---- the one oversized element: the 64px numeral ---- */}
            <section style={{ marginTop: 46 }}>
                <p className="fr-label">In queue</p>
                <div style={{ display: 'flex', alignItems: 'flex-end', gap: 18 }}>
                    <p className="fr-metric">{loading ? '—' : pending.length}</p>
                    <p style={{ margin: '0 0 5px', fontSize: 13, lineHeight: 1.45, color: '#7C7890', maxWidth: 170 }}>
                        Prescriptions waiting<br />to be dispensed
                    </p>
                </div>
                <div className="fr-track" style={{ marginTop: 22 }}>
                    <i style={{ left: `${trackPct}%` }} />
                </div>
                <div className="fr-facts" style={{ marginTop: 20 }}>
                    <div>
                        <p className="k">Filled</p>
                        <p className="v">{loading ? '—' : filled}</p>
                    </div>
                    <div>
                        <p className="k">Rejected</p>
                        <p className="v">{loading ? '—' : rejected}</p>
                    </div>
                    <div>
                        <p className="k">Received</p>
                        <p className="v">{loading ? '—' : list.length}</p>
                    </div>
                </div>
                <hr className="fr-rule" style={{ marginTop: 18 }} />
            </section>

            {loading ? (
                <p className="fr-meta" style={{ marginTop: 34 }}>Loading queue…</p>
            ) : error ? (
                <p className="fr-meta" style={{ marginTop: 34 }}>{error}</p>
            ) : list.length === 0 ? (
                <p className="fr-meta" style={{ marginTop: 34 }}>Queue is clear — no prescriptions yet.</p>
            ) : (
                <>
                    {/* ---- the primary object, on glass ---- */}
                    {next && (() => {
                        const stock = stockChip(next);
                        const canFill = stock === null || !stock.short;
                        return (
                            <section style={{ marginTop: 46 }}>
                                <p className="fr-label">Next up</p>
                                <div className="fr-glass">
                                    <div style={{ display: 'flex', alignItems: 'center', gap: 13 }}>
                                        <Avatar name={next.patientName} size={44} />
                                        <div style={{ flex: 1, minWidth: 0 }}>
                                            <p className="fr-name">{next.patientName}</p>
                                            <p className="fr-meta">
                                                {[next.patientId || `RX-${next.id}`, `received ${fmtTime(next.createdAt)}`]
                                                    .filter(Boolean)
                                                    .join(' · ')}
                                            </p>
                                        </div>
                                        <span className={`fr-chip ${statusMeta.pending.cls}`}>{statusMeta.pending.label}</span>
                                    </div>

                                    <hr className="fr-rule" style={{ margin: '18px 0' }} />

                                    <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
                                        <div style={{ flex: 1, minWidth: 180 }}>
                                            <p className="fr-name fr-name-sm">
                                                {[next.medication, next.dosage].filter(Boolean).join(' ')}
                                            </p>
                                            <p className="fr-meta">
                                                Dispense qty {next.quantity}
                                                {next.instructions ? ` · ${next.instructions}` : ''}
                                            </p>
                                        </div>
                                        {stock && <span className={`fr-chip ${stock.cls}`}>{stock.label}</span>}
                                    </div>

                                    {next.doctorName && (
                                        <p className="fr-meta" style={{ marginTop: 14 }}>
                                            Prescribed by {next.doctorName}
                                        </p>
                                    )}

                                    {!canFill && (
                                        <div className="fr-safety" style={{ marginTop: 18 }}>
                                            <span className="bar" />
                                            <p>Not enough stock on the shelf to dispense this prescription. Restock, or reject it with a note to the prescriber.</p>
                                        </div>
                                    )}

                                    <div style={{ marginTop: 18 }}>{actions(next, canFill, 'Fill & dispense')}</div>
                                </div>
                            </section>
                        );
                    })()}

                    {/* ---- the rest of the queue: bare, hairline rows ---- */}
                    {restPending.length > 0 && (
                        <section style={{ marginTop: 34 }}>
                            <p className="fr-label">Also waiting</p>
                            {restPending.map((rx, idx) => {
                                const stock = stockChip(rx);
                                const canFill = stock === null || !stock.short;
                                return (
                                    <div
                                        key={rx.id}
                                        style={{
                                            display: 'flex',
                                            alignItems: 'center',
                                            gap: 14,
                                            flexWrap: 'wrap',
                                            padding: '16px 0',
                                            borderTop: idx === 0 ? 'none' : ROW,
                                        }}
                                    >
                                        <Avatar name={rx.patientName} size={38} />
                                        <div style={{ flex: 1, minWidth: 190 }}>
                                            <p className="fr-name fr-name-sm">
                                                {[rx.medication, rx.dosage].filter(Boolean).join(' ')}
                                            </p>
                                            <p className="fr-meta" style={{ fontSize: 12.5 }}>
                                                {rx.patientName} · qty {rx.quantity} · RX-{rx.id} · {fmtTime(rx.createdAt)}
                                            </p>
                                        </div>
                                        {stock && <span className={`fr-chip ${stock.cls}`}>{stock.label}</span>}
                                        <div style={{ width: 216, flex: 'none' }}>{actions(rx, canFill, 'Fill')}</div>
                                    </div>
                                );
                            })}
                        </section>
                    )}

                    {/* ---- completed: bare, hairline rows ---- */}
                    {done.length > 0 && (
                        <section style={{ marginTop: 46 }}>
                            <p className="fr-label">Completed</p>
                            {done.map((rx, idx) => {
                                const meta = statusMeta[rx.status];
                                return (
                                    <div
                                        key={rx.id}
                                        style={{
                                            display: 'flex',
                                            alignItems: 'center',
                                            gap: 14,
                                            padding: '15px 0',
                                            borderTop: idx === 0 ? 'none' : ROW,
                                        }}
                                    >
                                        <div style={{ flex: 1, minWidth: 0 }}>
                                            <p className="fr-name fr-name-sm">
                                                {[rx.medication, rx.dosage].filter(Boolean).join(' ')}
                                            </p>
                                            <p className="fr-meta" style={{ fontSize: 12.5 }}>
                                                {rx.patientName} · qty {rx.quantity} · RX-{rx.id}
                                            </p>
                                        </div>
                                        <span className={`fr-chip ${meta.cls}`}>{meta.label}</span>
                                    </div>
                                );
                            })}
                        </section>
                    )}
                </>
            )}
        </div>
    );
};

export default PrescriptionQueue;
