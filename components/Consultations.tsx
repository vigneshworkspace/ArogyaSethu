import React, { useMemo, useState } from 'react';
import { mockConsultations } from '../data/mockData';
import { ConsultationStatus, View } from '../types';
import { ConsultationCard } from './ConsultationCard';
import { Icons } from './ui/Icons';
import { useToast } from './ui/primitives';
import './styles/roles.css';

type FilterType = 'All' | ConsultationStatus;

export const Consultations: React.FC<{ t?: any; setActiveView?: (view: View) => void }> = ({ t, setActiveView }) => {
  const tt = t?.consultationsPage ?? {};
  const toast = useToast();
  const [activeFilter, setActiveFilter] = useState<FilterType>('All');

  const filters: { label: string; value: FilterType }[] = [
    { label: tt.filterAll ?? 'All', value: 'All' },
    { label: tt.filterInProgress ?? 'In Progress', value: ConsultationStatus.InProgress },
    { label: tt.filterPlanned ?? 'Planned', value: ConsultationStatus.Planned },
    { label: tt.filterCompleted ?? 'Completed', value: ConsultationStatus.Completed },
  ];

  const counts = useMemo(
    () => ({
      [ConsultationStatus.InProgress]: mockConsultations.filter((c) => c.status === ConsultationStatus.InProgress).length,
      [ConsultationStatus.Planned]: mockConsultations.filter((c) => c.status === ConsultationStatus.Planned).length,
      [ConsultationStatus.Completed]: mockConsultations.filter((c) => c.status === ConsultationStatus.Completed).length,
    }),
    []
  );

  const filtered = mockConsultations.filter((c) => activeFilter === 'All' || c.status === activeFilter);

  // grouped sections, ordered by clinical urgency
  const order: ConsultationStatus[] = [
    ConsultationStatus.InProgress,
    ConsultationStatus.Planned,
    ConsultationStatus.Completed,
  ];
  const groupTitle: Record<ConsultationStatus, string> = {
    [ConsultationStatus.InProgress]: tt.filterInProgress ?? 'In Progress',
    [ConsultationStatus.Planned]: tt.filterPlanned ?? 'Planned',
    [ConsultationStatus.Completed]: tt.filterCompleted ?? 'Completed',
  };

  const groups = order
    .map((status) => ({ status, items: filtered.filter((c) => c.status === status) }))
    .filter((g) => g.items.length > 0);

  return (
    <div className="content-inner fade-up">
      <div className="toolbar">
        <div className="page-head" style={{ marginBottom: 0 }}>
          <div className="eyebrow">Clinical</div>
          <h1 className="page-title">{tt.title ?? 'Consultations'}</h1>
          <p className="page-sub">{tt.subtitle ?? 'View and manage patient consultations.'}</p>
        </div>
        <button className="btn btn-primary" onClick={() => toast(tt.newConsultation ?? 'New consultation')}>
          <Icons.calendar size={16} />
          {tt.newConsultation ?? 'New Consultation'}
        </button>
      </div>

      <div className="filters">
        {filters.map((f) => {
          const n = f.value === 'All' ? mockConsultations.length : counts[f.value as ConsultationStatus];
          return (
            <button
              key={f.value}
              className={`chip ${activeFilter === f.value ? 'active' : ''}`}
              onClick={() => setActiveFilter(f.value)}
            >
              {f.label} · {n}
            </button>
          );
        })}
      </div>

      {groups.length === 0 ? (
        <div className="card panel">
          <div className="empty-block">
            <span className="eb-ico"><Icons.stethoscope size={28} /></span>
            <div>No consultations match this filter.</div>
          </div>
        </div>
      ) : (
        groups.map((g) => (
          <div className="res-group" key={g.status}>
            <div className="section-head">
              <h3>{groupTitle[g.status]}</h3>
              <span className="count">{g.items.length}</span>
            </div>
            <div className="cons-grid">
              {g.items.map((c) => (
                <ConsultationCard
                  key={c.id}
                  consultation={c}
                  t={t}
                  onOpen={() =>
                    c.status === ConsultationStatus.InProgress
                      ? setActiveView && setActiveView(View.VideoCall)
                      : toast(`Opening ${c.title}`)
                  }
                />
              ))}
            </div>
          </div>
        ))
      )}
    </div>
  );
};

export default Consultations;
