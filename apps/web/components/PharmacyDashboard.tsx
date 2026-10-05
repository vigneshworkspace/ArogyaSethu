import React, { useEffect, useState } from 'react';
import { View } from '../types';
import { Icons } from './ui/Icons';
import { apiFetch } from '../services/api';
import './styles/roles.css';

// Backend rows (camelCase on the wire) — see backend/pharmacy/serializers.py.
interface InventoryRow {
  id: number | string;
  name: string;
  brand?: string;
  category?: string;
  quantity: number;
  price?: string;
  lowStockThreshold: number;
  isLowStock?: boolean;
}

interface PrescriptionRow {
  id: number | string;
  patientName?: string;
  doctorName?: string;
  medication: string;
  dosage?: string;
  quantity?: number;
  status: 'pending' | 'filled' | 'rejected' | string;
  createdAt?: string;
}

// Unwrap either a paginated ({results}) or plain-array response.
const unwrap = <T,>(data: unknown): T[] => {
  if (Array.isArray(data)) return data as T[];
  if (data && typeof data === 'object' && Array.isArray((data as any).results)) return (data as any).results;
  return [];
};

// Queue status -> Frosted status chip (tinted fill + darker text, never red).
const STATUS_CHIP: Record<string, { cls: string; label: string }> = {
  pending: { cls: 'fr-chip-warn', label: 'Pending' },
  filled: { cls: 'fr-chip-ok', label: 'Filled' },
  rejected: { cls: 'fr-chip-mute', label: 'Rejected' },
};

// Hairline row separator (design.md §3 — list rows).
const ROW = '1px solid rgba(29,26,40,.07)';

// ISO timestamp -> "10:24" (empty when missing/unparsable).
const fmtTime = (iso?: string): string => {
  if (!iso) return '';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
};

export const PharmacyDashboard: React.FC<{ t?: any; setActiveView?: (view: View) => void }> = ({ t, setActiveView }) => {
  const tt = t?.pharmacyDashboard ?? {};

  const [lowStock, setLowStock] = useState<InventoryRow[]>([]);
  const [invError, setInvError] = useState(false);
  const [prescriptions, setPrescriptions] = useState<PrescriptionRow[]>([]);
  const [rxError, setRxError] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setInvError(false);
    setRxError(false);
    const inv = apiFetch('/inventory/low-stock/')
      .then((data) => {
        if (!cancelled) setLowStock(unwrap<InventoryRow>(data));
      })
      .catch(() => {
        if (!cancelled) setInvError(true);
      });
    const rx = apiFetch('/prescriptions/')
      .then((data) => {
        if (!cancelled) setPrescriptions(unwrap<PrescriptionRow>(data));
      })
      .catch(() => {
        if (!cancelled) setRxError(true);
      });
    Promise.all([inv, rx]).finally(() => {
      if (!cancelled) setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const pending = prescriptions.filter((p) => p.status === 'pending');
  const filledCount = prescriptions.filter((p) => p.status === 'filled').length;
  const queue = pending.slice(0, 6);
  const go = (v: View) => setActiveView && setActiveView(v);

  return (
    <div className="content-inner fade-up">
      {/* ---- the one oversized element: the 40px greeting ---- */}
      <p className="fr-label" style={{ marginBottom: 13 }}>Pharmacy</p>
      <h1 className="fr-greet">{tt.title ?? 'Pharmacy Dashboard'}</h1>
      <p className="fr-body" style={{ marginTop: 13, color: 'var(--ink-2)' }}>
        {tt.subtitle ?? 'Overview of pharmacy operations.'}
      </p>

      {/* ---- hairline data section (the demoted stat row) ---- */}
      <section style={{ marginTop: 34 }}>
        <p className="fr-label">Today</p>
        <div className="fr-facts">
          <div>
            <p className="k">{tt.newPrescriptions ?? 'New prescriptions'}</p>
            <p className="v">{loading ? '—' : pending.length}</p>
          </div>
          <div>
            <p className="k">Filled</p>
            <p className="v">{loading ? '—' : filledCount}</p>
          </div>
          <div>
            <p className="k">{tt.lowStockItems ?? 'Low stock items'}</p>
            <p className="v">{loading ? '—' : lowStock.length}</p>
          </div>
        </div>
        <hr className="fr-rule" style={{ marginTop: 18 }} />
      </section>

      <div
        style={{
          marginTop: 46,
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit,minmax(340px,1fr))',
          gap: 34,
          alignItems: 'start',
        }}
      >
        {/* ---- primary list block — the one glass panel ---- */}
        <section className="fr-glass">
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16 }}>
            <p className="fr-label" style={{ marginBottom: 0, flex: 1 }}>
              {t?.sidebar?.prescriptionQueue ?? 'Prescription Queue'}
            </p>
            {!loading && (
              <span className={`fr-chip ${pending.length > 0 ? 'fr-chip-warn' : 'fr-chip-ok'}`}>
                {pending.length} waiting
              </span>
            )}
          </div>

          {loading ? (
            <p className="fr-meta" style={{ margin: 0 }}>Loading queue…</p>
          ) : rxError ? (
            <p className="fr-meta" style={{ margin: 0 }}>Could not load the prescription queue.</p>
          ) : queue.length === 0 ? (
            <p className="fr-meta" style={{ margin: 0 }}>No prescriptions waiting.</p>
          ) : (
            <div>
              {queue.map((rx, idx) => {
                const chip = STATUS_CHIP[rx.status] ?? { cls: 'fr-chip-mute', label: rx.status };
                const when = fmtTime(rx.createdAt);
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
                      <p className="fr-name fr-name-sm">{[rx.medication, rx.dosage].filter(Boolean).join(' ')}</p>
                      <p className="fr-meta" style={{ fontSize: 12.5 }}>
                        {[rx.patientName, when].filter(Boolean).join(' · ')}
                      </p>
                    </div>
                    <span className={`fr-chip ${chip.cls}`}>{chip.label}</span>
                  </div>
                );
              })}
            </div>
          )}

          <button
            className="fr-btn fr-btn-ink"
            style={{ width: '100%', marginTop: 18 }}
            onClick={() => go(View.PrescriptionQueue)}
          >
            Go to Queue
            <Icons.arrow size={15} />
          </button>
        </section>

        {/* ---- low stock — bare on the background, hairline rows ---- */}
        <section>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16 }}>
            <p className="fr-label" style={{ marginBottom: 0, flex: 1 }}>Low stock</p>
            {!loading && !invError && lowStock.length > 0 && (
              <span className="fr-chip fr-chip-warn">{lowStock.length} flagged</span>
            )}
          </div>

          {loading ? (
            <p className="fr-meta" style={{ margin: 0 }}>Loading inventory…</p>
          ) : invError ? (
            <p className="fr-meta" style={{ margin: 0 }}>Could not load inventory right now.</p>
          ) : lowStock.length === 0 ? (
            <p className="fr-meta" style={{ margin: 0 }}>All medications are above threshold.</p>
          ) : (
            <>
              <div className="fr-safety" style={{ marginBottom: 18 }}>
                <span className="bar" />
                <p>
                  {lowStock.length} {lowStock.length === 1 ? 'medicine sits' : 'medicines sit'} at or below the reorder
                  threshold. Restock before the shelf runs dry.
                </p>
              </div>
              <div>
                {lowStock.map((i, idx) => (
                  <div
                    key={i.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 14,
                      padding: '15px 0',
                      borderTop: idx === 0 ? 'none' : ROW,
                    }}
                  >
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <p className="fr-name fr-name-sm">{i.name}</p>
                      <p className="fr-meta" style={{ fontSize: 12.5 }}>
                        {[i.brand, i.category].filter(Boolean).join(' · ')}
                      </p>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <p style={{ margin: 0, fontSize: 16, fontWeight: 500, color: 'var(--ink)' }}>{i.quantity}</p>
                      <p className="fr-meta" style={{ fontSize: 12 }}>of {i.lowStockThreshold} min</p>
                    </div>
                    <span className="fr-chip fr-chip-warn">Reorder</span>
                  </div>
                ))}
              </div>
            </>
          )}

          <button
            className="fr-btn fr-btn-ghost"
            style={{ width: '100%', marginTop: 18 }}
            onClick={() => go(View.Inventory)}
          >
            {t?.sidebar?.inventory ?? 'Open Inventory'}
            <Icons.arrow size={15} />
          </button>
        </section>
      </div>

      {/* ---- activity — bare, hairline rows ---- */}
      <section style={{ marginTop: 46 }}>
        <p className="fr-label">{tt.recentActivity ?? 'Recent Activity'}</p>
        {[
          { when: 'Today · 10:24', t: 'Prescription filled', d: 'Amoxicillin 500mg dispensed to John Doe.' },
          { when: 'Today · 09:48', t: 'Stock received', d: '120 units of Lisinopril 10mg added to inventory.' },
          { when: 'Today · 09:02', t: 'Low-stock alert', d: 'Furosemide 40mg dropped below threshold (25/30).' },
        ].map((a, i) => (
          <div
            key={i}
            style={{
              display: 'flex',
              gap: 20,
              padding: '15px 0',
              borderTop: i === 0 ? 'none' : ROW,
              alignItems: 'baseline',
            }}
          >
            <p className="fr-meta" style={{ margin: 0, fontSize: 12, width: 110, flex: 'none' }}>{a.when}</p>
            <div style={{ minWidth: 0 }}>
              <p style={{ margin: 0, fontSize: 15, fontWeight: 500, color: 'var(--ink)' }}>{a.t}</p>
              <p className="fr-meta" style={{ fontSize: 13 }}>{a.d}</p>
            </div>
          </div>
        ))}
      </section>
    </div>
  );
};

export default PharmacyDashboard;
