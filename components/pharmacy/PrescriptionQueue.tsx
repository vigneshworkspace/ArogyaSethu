import React, { useState } from 'react';
import { Icons } from '../ui/Icons';
import { Avatar, useToast } from '../ui/primitives';
import { Pill } from '../ConsultationCard';
import '../styles/roles.css';

type RxStatus = 'new' | 'verifying' | 'filling' | 'ready';

interface Prescription {
  id: string;
  patient: string;
  mrn: string;
  prescriber: string;
  items: { name: string; dose: string; qty: number }[];
  received: string;
  priority: 'routine' | 'urgent';
  status: RxStatus;
}

const seed: Prescription[] = [
  {
    id: 'RX-2041',
    patient: 'John Doe',
    mrn: 'MRN001',
    prescriber: 'Dr. Emily Carter',
    items: [{ name: 'Amoxicillin', dose: '500mg', qty: 21 }],
    received: '10:24',
    priority: 'urgent',
    status: 'filling',
  },
  {
    id: 'RX-2042',
    patient: 'Maria Garcia',
    mrn: 'MRN004',
    prescriber: 'Dr. Linda Harris',
    items: [
      { name: 'Cetirizine', dose: '10mg', qty: 30 },
      { name: 'Prednisone', dose: '10mg', qty: 10 },
    ],
    received: '10:11',
    priority: 'routine',
    status: 'new',
  },
  {
    id: 'RX-2043',
    patient: 'David Lee',
    mrn: 'MRN005',
    prescriber: 'Dr. Sarah Chen',
    items: [{ name: 'Lisinopril', dose: '10mg', qty: 90 }],
    received: '09:52',
    priority: 'routine',
    status: 'verifying',
  },
  {
    id: 'RX-2044',
    patient: 'Jane Smith',
    mrn: 'MRN002',
    prescriber: 'Dr. Kevin Lee',
    items: [{ name: 'Metformin', dose: '500mg', qty: 60 }],
    received: '09:30',
    priority: 'routine',
    status: 'new',
  },
];

const statusMeta: Record<RxStatus, { tone: 'info' | 'warn' | 'live' | 'ok'; label: string }> = {
  new: { tone: 'info', label: 'New' },
  verifying: { tone: 'warn', label: 'Verifying' },
  filling: { tone: 'live', label: 'Filling' },
  ready: { tone: 'ok', label: 'Ready' },
};

const nextStatus: Record<RxStatus, RxStatus> = {
  new: 'verifying',
  verifying: 'filling',
  filling: 'ready',
  ready: 'ready',
};

const advanceLabel: Record<RxStatus, string> = {
  new: 'Start Verify',
  verifying: 'Begin Filling',
  filling: 'Mark Ready',
  ready: 'Dispensed',
};

export const PrescriptionQueue: React.FC<{ t?: any }> = ({ t }) => {
  const toast = useToast();
  const [list, setList] = useState<Prescription[]>(seed);

  const advance = (rx: Prescription) => {
    const ns = nextStatus[rx.status];
    if (rx.status === 'ready') {
      setList((prev) => prev.filter((p) => p.id !== rx.id));
      toast(`${rx.id} dispensed to ${rx.patient}`);
      return;
    }
    setList((prev) => prev.map((p) => (p.id === rx.id ? { ...p, status: ns } : p)));
    toast(`${rx.id} → ${statusMeta[ns].label}`);
  };

  const reject = (rx: Prescription) => {
    setList((prev) => prev.filter((p) => p.id !== rx.id));
    toast(`${rx.id} returned to prescriber`);
  };

  const waiting = list.filter((r) => r.status !== 'ready').length;
  const ready = list.filter((r) => r.status === 'ready').length;

  return (
    <div className="content-inner fade-up">
      <div className="toolbar">
        <div className="page-head" style={{ marginBottom: 0 }}>
          <div className="eyebrow">Pharmacy</div>
          <h1 className="page-title">{t?.sidebar?.prescriptionQueue ?? 'Prescription Queue'}</h1>
          <p className="page-sub">Review, verify, and dispense incoming prescriptions.</p>
        </div>
        <div style={{ display: 'flex', gap: 9 }}>
          <Pill tone="warn" label={`${waiting} waiting`} />
          <Pill tone="ok" label={`${ready} ready`} />
        </div>
      </div>

      {list.length === 0 ? (
        <div className="card panel">
          <div className="empty-block">
            <span className="eb-ico"><Icons.check size={28} /></span>
            <div>Queue is clear — all prescriptions dispensed.</div>
          </div>
        </div>
      ) : (
        <div className="roster-grid">
          {list.map((rx) => {
            const meta = statusMeta[rx.status];
            return (
              <div className={`card roster-card ${rx.status === 'filling' ? 's-progress' : ''}`} key={rx.id}>
                <div className="rc-top">
                  <Avatar name={rx.patient} size={44} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div className="lr-name">{rx.patient}</div>
                    <div className="lr-sub">
                      <span className="lr-mono">{rx.mrn}</span>
                    </div>
                  </div>
                  <Pill tone={meta.tone} label={meta.label} />
                </div>

                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    marginTop: 14,
                    fontFamily: 'var(--mono)',
                    fontSize: 11,
                    color: 'var(--ink-3)',
                    letterSpacing: '.04em',
                  }}
                >
                  <span style={{ color: 'var(--primary-ink)' }}>{rx.id}</span>
                  <span>·</span>
                  <Icons.clock size={13} />
                  {rx.received}
                  {rx.priority === 'urgent' && (
                    <span style={{ marginLeft: 'auto' }}>
                      <Pill tone="bad" label="Urgent" />
                    </span>
                  )}
                </div>

                <div className="row-list" style={{ marginTop: 12 }}>
                  {rx.items.map((it, i) => (
                    <div className="list-row" key={i} style={{ padding: '11px 4px' }}>
                      <span className="stat-ico" style={{ width: 34, height: 34 }}>
                        <Icons.pill size={15} />
                      </span>
                      <div className="lr-id">
                        <div className="lr-name" style={{ fontSize: 13.5 }}>
                          {it.name} {it.dose}
                        </div>
                        <div className="lr-sub">Dispense qty {it.qty}</div>
                      </div>
                    </div>
                  ))}
                </div>

                <div
                  className="lr-sub"
                  style={{ marginTop: 12, paddingTop: 12, borderTop: '1px solid var(--hairline)' }}
                >
                  <Icons.stethoscope size={13} />
                  {rx.prescriber}
                </div>

                <div className="rc-actions">
                  <button className="btn btn-ghost btn-sm" onClick={() => reject(rx)}>
                    <Icons.arrow size={15} />
                    Return
                  </button>
                  <button className="btn btn-primary btn-sm" onClick={() => advance(rx)}>
                    <Icons.check size={15} />
                    {advanceLabel[rx.status]}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default PrescriptionQueue;
