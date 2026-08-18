import React, { useEffect, useState } from 'react';
import { StatCard } from './StatCard';
import { View } from '../types';
import { Icons } from './ui/Icons';
import { Pill } from './ConsultationCard';
import {
    salesSummary,
    SalesSummary,
    lowStock as fetchLowStock,
    listInventory,
    listPrescriptions,
    ApiInventoryItem,
    ApiPrescription,
} from '../services/api';
import './styles/roles.css';

export const PharmacyDashboard: React.FC<{ t?: any; setActiveView?: (view: View) => void }> = ({ t, setActiveView }) => {
    const tt = t?.pharmacyDashboard ?? {};
    const go = (v: View) => setActiveView && setActiveView(v);

    const [low, setLow] = useState<ApiInventoryItem[]>([]);
    const [totalItems, setTotalItems] = useState<number>(0);
    const [pending, setPending] = useState<ApiPrescription[]>([]);
    const [today, setToday] = useState<SalesSummary | null>(null);
    const [salesOk, setSalesOk] = useState(true);

    useEffect(() => {
        const iso = new Date().toISOString().slice(0, 10);
        salesSummary(iso).then((s) => { setToday(s); setSalesOk(true); }).catch(() => setSalesOk(false));
        fetchLowStock().then((r) => setLow(r.results ?? [])).catch(() => {});
        listInventory().then((r) => setTotalItems(r.count ?? r.results?.length ?? 0)).catch(() => {});
        listPrescriptions('pending').then((r) => setPending(r.results ?? [])).catch(() => {});
    }, []);

    return (
        <div className="content-inner fade-up">
            <div className="page-head">
                <div className="eyebrow">Pharmacy</div>
                <h1 className="page-title">{tt.title ?? 'Pharmacy Dashboard'}</h1>
                <p className="page-sub">{tt.subtitle ?? 'Overview of pharmacy operations.'}</p>
            </div>

            <div className="stat-grid" style={{ marginBottom: 20, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 16 }}>
                <div style={{ cursor: 'pointer' }} onClick={() => go(View.SalesHistory)}>
                    <StatCard label="Today's Bills" value={salesOk && today ? today.count : '—'} icon={<Icons.doc size={18} />} tone="info" foot={salesOk ? 'sales today' : 'sales unavailable'} />
                </div>
                <div style={{ cursor: 'pointer' }} onClick={() => go(View.SalesHistory)}>
                    <StatCard label="Today's Revenue" value={salesOk && today ? `₹${today.revenue}` : '—'} icon={<Icons.activity size={18} />} tone="ok" foot={salesOk ? 'gross incl. GST' : 'sales unavailable'} />
                </div>
                <StatCard label={tt.newPrescriptions ?? 'Pending Prescriptions'} value={pending.length} icon={<Icons.doc size={18} />} tone="info" foot="in queue" />
                <StatCard label={tt.lowStockItems ?? 'Low Stock Items'} value={low.length} icon={<Icons.alert size={18} />} tone="warn" />
                <StatCard label="Catalogue" value={totalItems} icon={<Icons.pill size={18} />} tone="primary" foot="items on file" />
            </div>

            <div className="bento">
                <div className="b6 card panel">
                    <div className="panel-head">
                        <span className="ph-icon"><Icons.alert size={18} /></span>
                        <h3>Low Stock Alerts</h3>
                        <span className="ph-tag">{low.length} flagged</span>
                    </div>
                    <div className="panel-body panel-scroll">
                        {low.length > 0 ? (
                            <div className="row-list">
                                {low.map((i) => {
                                    const pct = Math.min(100, Math.round((i.quantity / Math.max(1, i.lowStockThreshold)) * 100));
                                    return (
                                        <div className="list-row" key={i.id}>
                                            <span className="stat-ico" style={{ width: 38, height: 38 }}><Icons.pill size={16} /></span>
                                            <div className="lr-id">
                                                <div className="lr-name">{i.name}</div>
                                                <div className="lr-sub">{i.brand} · <span className="cat-tag">{i.category}</span></div>
                                            </div>
                                            <div className="qty-meter">
                                                <span className="qty-bar low"><i style={{ width: `${pct}%` }} /></span>
                                                <span className="lr-mono" style={{ color: 'var(--danger)' }}>{i.quantity}</span>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        ) : (
                            <div className="empty-block"><span className="eb-ico"><Icons.check size={28} /></span><div>All medications are above threshold.</div></div>
                        )}
                        <button className="btn btn-ghost btn-sm" style={{ marginTop: 14 }} onClick={() => go(View.Inventory)}>{t?.sidebar?.inventory ?? 'Open Inventory'}<Icons.arrow size={15} /></button>
                    </div>
                </div>

                <div className="b6 card panel">
                    <div className="panel-head">
                        <span className="ph-icon"><Icons.doc size={18} /></span>
                        <h3>{t?.sidebar?.prescriptionQueue ?? 'Prescription Queue'}</h3>
                        <span className="ph-tag">{pending.length} waiting</span>
                    </div>
                    <div className="panel-body">
                        {pending.length > 0 ? (
                            <div className="row-list">
                                {pending.slice(0, 6).map((rx) => (
                                    <div className="list-row" key={rx.id}>
                                        <div className="lr-id">
                                            <div className="lr-name">{rx.medication}</div>
                                            <div className="lr-sub"><Icons.user size={13} />{rx.patientName}</div>
                                        </div>
                                        <Pill tone="info" label="New" />
                                    </div>
                                ))}
                            </div>
                        ) : (
                            <div className="empty-block"><span className="eb-ico"><Icons.check size={28} /></span><div>No pending prescriptions.</div></div>
                        )}
                        <button className="btn btn-primary btn-sm" style={{ marginTop: 16 }} onClick={() => go(View.PrescriptionQueue)}><Icons.arrow size={15} />Go to Queue</button>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default PharmacyDashboard;
