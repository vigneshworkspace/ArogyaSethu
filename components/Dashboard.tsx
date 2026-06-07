import React from 'react';
import { StatCard } from './StatCard';
import { ConsultationCard } from './ConsultationCard';
import { mockPatients, mockConsultations } from '../data/mockData';
import { ConsultationStatus, View } from '../types';
import { Icons } from './ui/Icons';
import './styles/roles.css';

export const Dashboard: React.FC<{ t?: any; setActiveView?: (view: View) => void }> = ({ t, setActiveView }) => {
  const tt = t?.dashboardPage ?? {};

  const todays = mockConsultations.filter(
    (c) => c.status !== ConsultationStatus.Completed
  );
  const inProgress = mockConsultations.filter((c) => c.status === ConsultationStatus.InProgress);
  const planned = mockConsultations.filter((c) => c.status === ConsultationStatus.Planned);

  const go = (v: View) => setActiveView && setActiveView(v);

  const quickActions: { label: string; icon: React.ReactNode; view: View }[] = [
    { label: t?.sidebar?.patients ?? 'Patient roster', icon: <Icons.user size={16} />, view: View.Patients },
    { label: t?.sidebar?.consultations ?? 'Consultations', icon: <Icons.stethoscope size={16} />, view: View.Consultations },
    { label: t?.sidebar?.search ?? 'Global search', icon: <Icons.search size={16} />, view: View.Search },
  ];

  const activity = [
    { when: 'Today · 10:42', t: 'Lab results posted', d: 'CBC panel for John Doe (MRN001) flagged for review.' },
    { when: 'Today · 09:15', t: 'Consultation started', d: 'Knee pain follow-up with Robert Johnson is now in progress.' },
    { when: 'Yesterday · 16:30', t: 'Prescription dispatched', d: 'Amoxicillin 500mg sent to pharmacy queue.' },
    { when: 'Yesterday · 14:02', t: 'New patient registered', d: 'Maria Garcia (MRN004) added to the roster.' },
  ];

  return (
    <div className="content-inner fade-up">
      <div className="page-head">
        <div className="eyebrow">Clinician</div>
        <h1 className="page-title">{tt.title ?? 'Dashboard'}</h1>
        <p className="page-sub">{tt.subtitle ?? 'Welcome back, Dr. Carter!'}</p>
      </div>

      <div className="stat-grid" style={{ marginBottom: 20 }}>
        <StatCard
          label={tt.totalPatients ?? 'Total Patients'}
          value={mockPatients.length}
          icon={<Icons.user size={18} />}
          tone="primary"
          trend={{ dir: 'up', text: '+2 this week' }}
          spark={[3, 4, 4, 5, 5, 6, 6]}
        />
        <StatCard
          label={tt.todayConsultations ?? "Today's Consultations"}
          value={todays.length}
          icon={<Icons.stethoscope size={18} />}
          tone="info"
          foot={`${inProgress.length} in progress`}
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

      <div className="bento">
        {/* Today's consultations */}
        <div className="b8 card panel">
          <div className="panel-head">
            <span className="ph-icon"><Icons.calendar size={18} /></span>
            <h3>{tt.todaySchedule ?? "Today's Schedule"}</h3>
            <span className="ph-tag">{todays.length} active</span>
          </div>
          <div className="panel-body">
            {todays.length > 0 ? (
              <div className="cons-grid">
                {todays.map((c) => (
                  <ConsultationCard key={c.id} consultation={c} t={t} onOpen={() => go(View.Consultations)} />
                ))}
              </div>
            ) : (
              <div className="empty-block">
                <span className="eb-ico"><Icons.calendar size={28} /></span>
                <div>{tt.noConsultationsToday ?? 'No consultations scheduled for today.'}</div>
              </div>
            )}
          </div>
        </div>

        {/* Quick actions + upcoming summary */}
        <div className="b4 card panel">
          <div className="panel-head">
            <span className="ph-icon"><Icons.arrow size={18} /></span>
            <h3>Quick Actions</h3>
          </div>
          <div className="panel-body" style={{ marginBottom: 8 }}>
            {quickActions.map((a) => (
              <button key={a.label} className="qa-link" onClick={() => go(a.view)}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 11 }}>
                  {a.icon}
                  {a.label}
                </span>
                <Icons.chevron size={16} />
              </button>
            ))}
          </div>

          <div className="appt-when" style={{ marginTop: 10 }}>
            {(tt.upcomingConsultations ?? 'Upcoming').toUpperCase()}
          </div>
          {planned.length > 0 ? (
            <>
              <div className="appt-doc">{planned[0].title}</div>
              <div className="appt-type">{planned[0].patientName}</div>
              <div className="appt-meta">
                <Icons.clock size={14} />
                {planned[0].date} · {planned[0].time}
              </div>
            </>
          ) : (
            <p className="empty" style={{ marginTop: 10 }}>
              {tt.noUpcomingConsultations ?? 'No upcoming consultations.'}
            </p>
          )}
        </div>

        {/* Recent activity timeline */}
        <div className="b12 card panel">
          <div className="panel-head">
            <span className="ph-icon"><Icons.activity size={18} /></span>
            <h3>Recent Activity</h3>
            <span className="ph-tag">Live feed</span>
          </div>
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
        </div>
      </div>
    </div>
  );
};

export default Dashboard;
