import React from 'react';
import { StatCard } from './StatCard';
import { mockInventory } from '../data/mockData';
import { View } from '../types';
import { Icons } from './ui/Icons';
import { Pill } from './ConsultationCard';
import './styles/roles.css';

// queue summary mock — kept local to the pharmacy surface
const queueSummary = [
  { id: 'rx1', patient: 'John Doe', med: 'Amoxicillin 500mg', when: '10:24', tone: 'live' as const, label: 'Filling' },
  { id: 'rx2', patient: 'Maria Garcia', med: 'Cetirizine 10mg', when: '10:11', tone: 'info' as const, label: 'New' },
  { id: 'rx3', patient: 'David Lee', med: 'Lisinopril 10mg', when: '09:52', tone: 'warn' as const, label: 'Verify' },
  { id: 'rx4', patient: 'Jane Smith', med: 'Metformin 500mg', when: '09:30', tone: 'info' as const, label: 'New' },
];

export const PharmacyDashboard: React.FC<{ t?: any; setActiveView?: (view: View) => void }> = ({ t, setActiveView }) => {
  const tt = t?.pharmacyDashboard ?? {};

  const lowStock = mockInventory.filter((i) => i.quantity <= i.lowStockThreshold);
  const totalUnits = mockInventory.reduce((s, i) => s + i.quantity, 0);
  const go = (v: View) => setActiveView && setActiveView(v);

  return (
    <div className="content-inner fade-up">
      <div className="page-head">
        <div className="eyebrow">Pharmacy</div>
        <h1 className="page-title">{tt.title ?? 'Pharmacy Dashboard'}</h1>
        <p className="page-sub">{tt.subtitle ?? 'Overview of pharmacy operations.'}</p>
      </div>

      <div className="stat-grid cols-3" style={{ marginBottom: 20 }}>
        <StatCard
          label={tt.newPrescriptions ?? 'New Prescriptions'}
          value={queueSummary.filter((q) => q.label === 'New').length}
          icon={<Icons.doc size={18} />}
          tone="info"
          foot="in queue today"
          spark={[1, 2, 1, 3, 2, 2, 2]}
        />
        <StatCard
          label={tt.pendingFulfillment ?? 'Pending Fulfillment'}
          value={queueSummary.length}
          icon={<Icons.clock size={18} />}
          tone="warn"
          trend={{ dir: 'down', text: '-2 vs avg' }}
          spark={[6, 5, 5, 4, 4, 4, 4]}
        />
        <StatCard
          label={tt.lowStockItems ?? 'Low Stock Items'}
          value={lowStock.length}
          icon={<Icons.alert size={18} />}
          tone="primary"
          foot={`${totalUnits.toLocaleString()} units on hand`}
        />
      </div>

      <div className="bento">
        {/* Low-stock alerts */}
        <div className="b6 card panel">
          <div className="panel-head">
            <span className="ph-icon"><Icons.alert size={18} /></span>
            <h3>Low Stock Alerts</h3>
            <span className="ph-tag">{lowStock.length} flagged</span>
          </div>
          <div className="panel-body panel-scroll">
            {lowStock.length > 0 ? (
              <div className="row-list">
                {lowStock.map((i) => {
                  const pct = Math.min(100, Math.round((i.quantity / i.lowStockThreshold) * 100));
                  return (
                    <div className="list-row" key={i.id}>
                      <span className="stat-ico" style={{ width: 38, height: 38 }}>
                        <Icons.pill size={16} />
                      </span>
                      <div className="lr-id">
                        <div className="lr-name">{i.name}</div>
                        <div className="lr-sub">
                          {i.brand} · <span className="cat-tag">{i.category}</span>
                        </div>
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
              <div className="empty-block">
                <span className="eb-ico"><Icons.check size={28} /></span>
                <div>All medications are above threshold.</div>
              </div>
            )}
            <button className="btn btn-ghost btn-sm" style={{ marginTop: 14 }} onClick={() => go(View.Inventory)}>
              {t?.sidebar?.inventory ?? 'Open Inventory'}
              <Icons.arrow size={15} />
            </button>
          </div>
        </div>

        {/* Prescription queue summary */}
        <div className="b6 card panel">
          <div className="panel-head">
            <span className="ph-icon"><Icons.doc size={18} /></span>
            <h3>{t?.sidebar?.prescriptionQueue ?? 'Prescription Queue'}</h3>
            <span className="ph-tag">{queueSummary.length} waiting</span>
          </div>
          <div className="panel-body">
            <div className="row-list">
              {queueSummary.map((rx) => (
                <div className="list-row" key={rx.id}>
                  <div className="lr-id">
                    <div className="lr-name">{rx.med}</div>
                    <div className="lr-sub">
                      <Icons.user size={13} />
                      {rx.patient} · <span className="lr-mono">{rx.when}</span>
                    </div>
                  </div>
                  <Pill tone={rx.tone} label={rx.label} />
                </div>
              ))}
            </div>
            <button className="btn btn-primary btn-sm" style={{ marginTop: 16 }} onClick={() => go(View.PrescriptionQueue)}>
              <Icons.arrow size={15} />
              Go to Queue
            </button>
          </div>
        </div>

        {/* Activity */}
        <div className="b12 card panel">
          <div className="panel-head">
            <span className="ph-icon"><Icons.activity size={18} /></span>
            <h3>{tt.recentActivity ?? 'Recent Activity'}</h3>
            <span className="ph-tag">Live feed</span>
          </div>
          <div className="timeline">
            {[
              { when: 'Today · 10:24', t: 'Prescription filled', d: 'Amoxicillin 500mg dispensed to John Doe.' },
              { when: 'Today · 09:48', t: 'Stock received', d: '120 units of Lisinopril 10mg added to inventory.' },
              { when: 'Today · 09:02', t: 'Low-stock alert', d: 'Furosemide 40mg dropped below threshold (25/30).' },
            ].map((a, i) => (
              <div className="tl-item" key={i}>
                <div className="tl-date">{a.when}</div>
                <div className="tl-body">
                  <div className="tl-t">{a.t}</div>
                  <div className="tl-d">{a.d}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

export default PharmacyDashboard;
