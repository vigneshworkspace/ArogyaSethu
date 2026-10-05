import React, { useEffect, useState } from 'react';
import { StatCard } from './StatCard';
import { ConsultationCard } from './ConsultationCard';
import { apiFetch } from '../services/api';
import { Consultation, ConsultationStatus, View } from '../types';
import { Icons } from './ui/Icons';
import { Avatar } from './ui/primitives';
import './styles/roles.css';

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

// Inline state line — bare on the background, never a card for a sentence.
const StateLine: React.FC<{ icon: React.ReactNode; text: string }> = ({ icon, text }) => (
  <p style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 10, fontSize: 15, color: '#7C7890' }}>
    {icon}
    {text}
  </p>
);

export const Dashboard: React.FC<{ t?: any; setActiveView?: (view: View) => void }> = ({ t, setActiveView }) => {
  const tt = t?.dashboardPage ?? {};

  const [patientCount, setPatientCount] = useState(0);
  const [consultations, setConsultations] = useState<Consultation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');
    Promise.all([apiFetch('/patients/'), apiFetch('/consultations/')])
      .then(([patientsData, consultationsData]) => {
        if (cancelled) return;
        setPatientCount(unwrap<unknown>(patientsData).length);
        setConsultations(unwrap<ConsultationRow>(consultationsData).map(toConsultation));
      })
      .catch(() => {
        if (!cancelled) setError('Could not load your dashboard data.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const todays = consultations.filter(
    (c) => c.status !== ConsultationStatus.Completed
  );
  const inProgress = consultations.filter((c) => c.status === ConsultationStatus.InProgress);
  const planned = consultations.filter((c) => c.status === ConsultationStatus.Planned);

  // Marker position for the 3px hairline track under the hero numeral: how far
  // through the day's list the doctor is. Presentation only.
  const completed = consultations.filter((c) => c.status === ConsultationStatus.Completed).length;
  const trackPos = consultations.length
    ? Math.min(96, Math.max(4, Math.round((completed / consultations.length) * 100)))
    : 4;

  const go = (v: View) => setActiveView && setActiveView(v);

  const quickActions: { label: string; icon: React.ReactNode; view: View; tint: string }[] = [
    { label: t?.sidebar?.patients ?? 'Patient roster', icon: <Icons.user size={20} />, view: View.Patients, tint: 'fr-tile-doctors' },
    { label: t?.sidebar?.consultations ?? 'Consultations', icon: <Icons.stethoscope size={20} />, view: View.Consultations, tint: 'fr-tile-labs' },
    { label: t?.sidebar?.search ?? 'Global search', icon: <Icons.search size={20} />, view: View.Search, tint: 'fr-tile-records' },
  ];

  const activity = [
    { when: 'Today · 10:42', t: 'Lab results posted', d: 'CBC panel for John Doe (MRN001) flagged for review.' },
    { when: 'Today · 09:15', t: 'Consultation started', d: 'Knee pain follow-up with Robert Johnson is now in progress.' },
    { when: 'Yesterday · 16:30', t: 'Prescription dispatched', d: 'Amoxicillin 500mg sent to pharmacy queue.' },
    { when: 'Yesterday · 14:02', t: 'New patient registered', d: 'Maria Garcia (MRN004) added to the roster.' },
  ];

  const next = planned[0];

  return (
    <div className="content-inner fade-up">
      {/* The one big thing on this screen is the 64px numeral below, so the page
          identity stays at card-title size — no 40px greeting competing. */}
      <header>
        <p className="fr-label" style={{ marginBottom: 10 }}>Clinician</p>
        <h1 className="fr-name">{tt.title ?? 'Dashboard'}</h1>
        <p className="fr-meta">{tt.subtitle ?? 'Welcome back, Dr. Carter!'}</p>
      </header>

      {/* ── the ONE oversized element: hairline metric block, not a card ── */}
      <section style={{ marginTop: 46 }}>
        <p className="fr-label">Today</p>
        <div style={{ display: 'flex', alignItems: 'flex-end', gap: 18, flexWrap: 'wrap' }}>
          <p className="fr-metric">{todays.length}</p>
          <div style={{ paddingBottom: 5 }}>
            <p style={{ margin: 0, fontSize: 15, color: '#1D1A28' }}>
              {tt.todayConsultations ?? "Today's Consultations"}
            </p>
            <p style={{ margin: '4px 0 0', fontSize: 13, color: '#7C7890' }}>
              {inProgress.length} in progress
            </p>
          </div>
        </div>

        <div className="fr-track" style={{ marginTop: 22 }}>
          <i style={{ left: `${trackPos}%` }} />
        </div>

        <div className="fr-facts" style={{ marginTop: 18, flexWrap: 'wrap', rowGap: 18 }}>
          <StatCard
            label={tt.totalPatients ?? 'Total Patients'}
            value={patientCount}
            icon={<Icons.user size={18} />}
            tone="primary"
            trend={{ dir: 'up', text: '+2 this week' }}
            spark={[3, 4, 4, 5, 5, 6, 6]}
          />
          <StatCard
            label={tt.upcomingConsultations ?? 'Upcoming'}
            value={planned.length}
            icon={<Icons.calendar size={18} />}
            tone="info"
            spark={[1, 2, 2, 3, 2, 3, 3]}
          />
          <StatCard
            label={tt.observations ?? 'Observations'}
            value={5}
            icon={<Icons.activity size={18} />}
            tone="ok"
            trend={{ dir: 'up', text: 'stable' }}
            spark={[4, 5, 5, 4, 5, 5, 5]}
          />
          <StatCard
            label={tt.pendingReports ?? 'Pending Reports'}
            value={1}
            icon={<Icons.doc size={18} />}
            tone="warn"
            foot="awaiting sign-off"
          />
        </div>

        <hr className="fr-rule" style={{ marginTop: 22 }} />
      </section>

      {/* ── glass 1/2: the single primary object — what's next ── */}
      <section style={{ marginTop: 46 }}>
        <p className="fr-label">{tt.upcomingConsultations ?? 'Upcoming'}</p>
        <div className="fr-glass">
          {next ? (
            <>
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: 14 }}>
                <Avatar name={next.patientName || next.title || 'Patient'} size={46} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <h3 className="fr-name">{next.title}</h3>
                  <p className="fr-meta">{next.patientName}</p>
                </div>
                <span className="fr-chip fr-chip-mute">Planned</span>
              </div>

              <hr className="fr-rule" style={{ margin: '18px 0' }} />

              <div className="fr-facts" style={{ flexWrap: 'wrap', rowGap: 16 }}>
                <div>
                  <p className="k">Date</p>
                  <p className="v">{next.date || '—'}</p>
                </div>
                <div>
                  <p className="k">Time</p>
                  <p className="v">{next.time || '—'}</p>
                </div>
                <div>
                  <p className="k">Room</p>
                  <p className="v">{next.room || '—'}</p>
                </div>
                <div>
                  <p className="k">Clinician</p>
                  <p className="v">Dr. {next.doctor || '—'}</p>
                </div>
              </div>
            </>
          ) : (
            <StateLine
              icon={<Icons.calendar size={16} />}
              text={loading ? 'Loading…' : tt.noUpcomingConsultations ?? 'No upcoming consultations.'}
            />
          )}
        </div>
      </section>

      {/* ── glass 2/2: the primary list block, hairline rows inside ── */}
      <section style={{ marginTop: 34 }}>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, marginBottom: 16 }}>
          <p className="fr-label" style={{ margin: 0 }}>{tt.todaySchedule ?? "Today's Schedule"}</p>
          <span style={{ fontSize: 12, color: '#8E8AA0' }}>{todays.length}</span>
        </div>
        <div className="fr-glass">
          {loading ? (
            <StateLine icon={<Icons.clock size={16} />} text="Loading your schedule…" />
          ) : error ? (
            <StateLine icon={<Icons.alert size={16} />} text={error} />
          ) : todays.length > 0 ? (
            todays.map((c, i) => (
              <div key={c.id} style={{ borderTop: i ? '1px solid rgba(29,26,40,.07)' : undefined }}>
                <ConsultationCard consultation={c} t={t} onOpen={() => go(View.Consultations)} />
              </div>
            ))
          ) : (
            <StateLine
              icon={<Icons.calendar size={16} />}
              text={tt.noConsultationsToday ?? 'No consultations scheduled for today.'}
            />
          )}
        </div>
      </section>

      {/* ── service tiles, bare on the canvas (three tints, max is four) ── */}
      <section style={{ marginTop: 46 }}>
        <p className="fr-label">Go to</p>
        <div className="fr-tiles">
          {quickActions.map((a) => (
            <button key={a.label} className={`fr-tile ${a.tint}`} onClick={() => go(a.view)}>
              {a.icon}
              {a.label}
            </button>
          ))}
        </div>
      </section>

      {/* ── hairline activity list, no box ── */}
      <section style={{ marginTop: 34 }}>
        <p className="fr-label">Recent activity</p>
        <div className="timeline">
          {activity.map((a, i) => (
            <div className="tl-item" key={i}>
              <div className="tl-date">{a.when}</div>
              <div className="tl-body">
                <div className="tl-t">{a.t}</div>
                <div className="tl-d">{a.d}</div>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};

export default Dashboard;
