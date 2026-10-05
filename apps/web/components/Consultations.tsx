import React, { useEffect, useMemo, useState } from 'react';
import { apiFetch } from '../services/api';
import { Consultation, ConsultationStatus, View } from '../types';
import { ConsultationCard } from './ConsultationCard';
import { Icons } from './ui/Icons';
import { useToast } from './ui/primitives';
import './styles/roles.css';

type FilterType = 'All' | ConsultationStatus;

// Backend GET /api/consultations/ row (camelCase via djangorestframework-camel-case).
// RBAC: a doctor only receives their own consultations.
interface ConsultationRow {
  id: number | string;
  title?: string;
  patientName?: string;
  patientId?: number | string;
  doctor?: string;
  date?: string;
  time?: string;
  room?: string;
  status?: string;
  complaint?: string;
  notes?: string;
}

// Unwrap either a paginated ({results}) or plain-array response.
const unwrap = <T,>(data: unknown): T[] => {
  if (Array.isArray(data)) return data as T[];
  if (data && typeof data === 'object' && Array.isArray((data as any).results)) return (data as any).results;
  return [];
};

// Server status strings ('planned' | 'in-progress' | 'completed') are shared
// verbatim with the ConsultationStatus enum; default unknowns to Planned.
const toStatus = (s?: string): ConsultationStatus =>
  s === ConsultationStatus.Completed || s === ConsultationStatus.InProgress
    ? s
    : ConsultationStatus.Planned;

const toConsultation = (r: ConsultationRow): Consultation => ({
  id: String(r.id),
  title: r.title ?? '',
  patientName: r.patientName ?? '',
  patientId: r.patientId != null ? String(r.patientId) : '',
  doctor: r.doctor ?? '',
  date: r.date ?? '',
  time: r.time ?? '',
  room: r.room ?? '',
  status: toStatus(r.status),
  complaint: r.complaint ?? '',
  notes: r.notes,
});

export const Consultations: React.FC<{ t?: any; setActiveView?: (view: View) => void }> = ({ t, setActiveView }) => {
  const tt = t?.consultationsPage ?? {};
  const toast = useToast();
  const [activeFilter, setActiveFilter] = useState<FilterType>('All');
  const [consultations, setConsultations] = useState<Consultation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');
    apiFetch('/consultations/')
      .then((data) => {
        if (cancelled) return;
        setConsultations(unwrap<ConsultationRow>(data).map(toConsultation));
      })
      .catch(() => {
        if (!cancelled) setError('Could not load consultations.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const filters: { label: string; value: FilterType }[] = [
    { label: tt.filterAll ?? 'All', value: 'All' },
    { label: tt.filterInProgress ?? 'In Progress', value: ConsultationStatus.InProgress },
    { label: tt.filterPlanned ?? 'Planned', value: ConsultationStatus.Planned },
    { label: tt.filterCompleted ?? 'Completed', value: ConsultationStatus.Completed },
  ];

  const counts = useMemo(
    () => ({
      [ConsultationStatus.InProgress]: consultations.filter((c) => c.status === ConsultationStatus.InProgress).length,
      [ConsultationStatus.Planned]: consultations.filter((c) => c.status === ConsultationStatus.Planned).length,
      [ConsultationStatus.Completed]: consultations.filter((c) => c.status === ConsultationStatus.Completed).length,
    }),
    [consultations]
  );

  const filtered = consultations.filter((c) => activeFilter === 'All' || c.status === activeFilter);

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

  const state = loading
    ? { icon: <Icons.clock size={16} />, text: 'Loading consultations…' }
    : error
    ? { icon: <Icons.alert size={16} />, text: error }
    : groups.length === 0
    ? {
        icon: <Icons.stethoscope size={16} />,
        text: consultations.length === 0 ? 'No consultations yet.' : 'No consultations match this filter.',
      }
    : null;

  return (
    <div className="content-inner fade-up">
      <div className="toolbar" style={{ marginBottom: 0 }}>
        <header>
          <p className="fr-label" style={{ marginBottom: 10 }}>Clinical</p>
          {/* the one oversized element on this screen */}
          <h1 className="fr-greet">{tt.title ?? 'Consultations'}</h1>
          <p className="fr-meta" style={{ marginTop: 12 }}>
            {tt.subtitle ?? 'View and manage patient consultations.'}
          </p>
        </header>
        <button className="btn btn-primary" onClick={() => toast(tt.newConsultation ?? 'New consultation')}>
          <Icons.calendar size={16} />
          {tt.newConsultation ?? 'New Consultation'}
        </button>
      </div>

      <div className="filters" style={{ marginTop: 34, marginBottom: 0 }}>
        {filters.map((f) => {
          const n = f.value === 'All' ? consultations.length : counts[f.value as ConsultationStatus];
          return (
            <button
              key={f.value}
              className={`chip ${activeFilter === f.value ? 'active' : ''}`}
              style={{ minHeight: 44 }}
              onClick={() => setActiveFilter(f.value)}
            >
              {f.label} · {n}
            </button>
          );
        })}
      </div>

      {/* the single glass element: one primary list block, hairline rows and
          hairline-opened group labels inside it — never a box per section. */}
      <div className="fr-glass" style={{ marginTop: 34 }}>
        {state ? (
          <p style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 10, fontSize: 15, color: '#7C7890' }}>
            {state.icon}
            {state.text}
          </p>
        ) : (
          groups.map((g, gi) => (
            <div key={g.status} style={{ marginTop: gi ? 30 : 0 }}>
              {gi > 0 && <hr className="fr-rule" style={{ marginBottom: 26 }} />}
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, marginBottom: 16 }}>
                <p className="fr-label" style={{ margin: 0 }}>{groupTitle[g.status]}</p>
                <span style={{ fontSize: 12, color: '#8E8AA0' }}>{g.items.length}</span>
              </div>
              {g.items.map((c, i) => (
                <div key={c.id} style={{ borderTop: i ? '1px solid rgba(29,26,40,.07)' : undefined }}>
                  <ConsultationCard
                    consultation={c}
                    t={t}
                    onOpen={() =>
                      c.status === ConsultationStatus.InProgress
                        ? setActiveView && setActiveView(View.VideoCall)
                        : toast(`Opening ${c.title}`)
                    }
                  />
                </div>
              ))}
            </div>
          ))
        )}
      </div>
    </div>
  );
};

export default Consultations;
