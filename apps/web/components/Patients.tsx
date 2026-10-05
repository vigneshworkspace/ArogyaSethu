import React, { useEffect, useState } from 'react';
import { apiFetch } from '../services/api';
import { Patient } from '../types';
import { Icons } from './ui/Icons';
import { Avatar, useToast } from './ui/primitives';
import './styles/roles.css';

// Backend GET /api/patients/ row (camelCase via djangorestframework-camel-case).
// RBAC: a doctor only sees patients they share consultations with — possibly none.
interface PatientRow {
  id: number | string;
  name?: string;
  mrn?: string;
  age?: number;
  gender?: string;
  location?: string;
  phone?: string;
  email?: string;
}

// Unwrap either a paginated ({results}) or plain-array response.
const unwrap = <T,>(data: unknown): T[] => {
  if (Array.isArray(data)) return data as T[];
  if (data && typeof data === 'object' && Array.isArray((data as any).results)) return (data as any).results;
  return [];
};

const toPatient = (r: PatientRow): Patient => ({
  id: String(r.id),
  name: r.name ?? '',
  mrn: r.mrn ?? '',
  age: r.age ?? 0,
  gender: r.gender ?? '',
  location: r.location ?? '',
  phone: r.phone ?? '',
  email: r.email ?? '',
});

// A patient is a hairline row, not a card. The roster block owns the glass and
// draws the separators; this renders only the row's contents.
const PatientCard: React.FC<{ patient: Patient; t?: any; onView: () => void; onEdit: () => void }> = ({
  patient,
  t,
  onView,
  onEdit,
}) => {
  const tt = t?.patientsPage ?? {};
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 16, padding: '16px 0', flexWrap: 'wrap' }}>
      <Avatar name={patient.name || 'Patient'} size={42} />

      <div style={{ flex: 1, minWidth: 190 }}>
        <h3 className="fr-name fr-name-sm">{patient.name}</h3>
        <p className="fr-meta" style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
          <Icons.pin size={13} />
          {patient.location}
        </p>
      </div>

      <div className="fr-facts" style={{ flexShrink: 0 }}>
        <div>
          <p className="k">{tt.ageGenderHeader ?? 'Age / Gender'}</p>
          <p className="v">
            {patient.age} · {patient.gender}
          </p>
        </div>
        <div>
          <p className="k">Phone</p>
          <p className="v">{patient.phone}</p>
        </div>
        <div style={{ minWidth: 0 }}>
          <p className="k">Email</p>
          <p className="v" style={{ wordBreak: 'break-all' }}>{patient.email}</p>
        </div>
      </div>

      <span className="fr-chip fr-chip-mute">{patient.mrn}</span>

      <div style={{ display: 'flex', gap: 9, flexShrink: 0 }}>
        <button className="btn btn-ghost" onClick={onView}>
          <Icons.records size={15} />
          View
        </button>
        <button className="btn btn-ghost" onClick={onEdit}>
          <Icons.message size={15} />
          Message
        </button>
      </div>
    </div>
  );
};

export const Patients: React.FC<{ t?: any }> = ({ t }) => {
  const tt = t?.patientsPage ?? {};
  const toast = useToast();
  const [searchTerm, setSearchTerm] = useState('');
  const [patients, setPatients] = useState<Patient[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');
    apiFetch('/patients/')
      .then((data) => {
        if (cancelled) return;
        setPatients(unwrap<PatientRow>(data).map(toPatient));
      })
      .catch(() => {
        if (!cancelled) setError('Could not load your patient roster.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const filtered = patients.filter(
    (p) =>
      p.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      p.mrn.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const state = loading
    ? { icon: <Icons.clock size={16} />, text: 'Loading patients…' }
    : error
    ? { icon: <Icons.alert size={16} />, text: error }
    : filtered.length === 0
    ? {
        icon: <Icons.user size={16} />,
        text:
          patients.length === 0
            ? 'No patients yet — patients appear here once you have consultations with them.'
            : tt.noPatientsFound ?? 'No patients found matching your search.',
      }
    : null;

  return (
    <div className="content-inner fade-up">
      <div className="toolbar" style={{ marginBottom: 0 }}>
        <header>
          <p className="fr-label" style={{ marginBottom: 10 }}>Roster</p>
          {/* the one oversized element on this screen */}
          <h1 className="fr-greet">{tt.title ?? 'Patients'}</h1>
          <p className="fr-meta" style={{ marginTop: 12 }}>{tt.subtitle ?? 'Manage your patient records.'}</p>
        </header>
        <button className="btn btn-primary" onClick={() => toast(tt.newPatient ?? 'Add patient')}>
          <Icons.user size={16} />
          {tt.newPatient ?? 'Add New Patient'}
        </button>
      </div>

      {/* glass 1/2 — the search field */}
      <div style={{ position: 'relative', marginTop: 34 }}>
        <span
          style={{
            position: 'absolute',
            left: 20,
            top: '50%',
            transform: 'translateY(-50%)',
            display: 'flex',
            color: '#8E8AA0',
            pointerEvents: 'none',
          }}
        >
          <Icons.search size={18} />
        </span>
        <input
          className="fr-field"
          style={{ height: 50, borderRadius: 999, padding: '0 20px 0 50px', fontSize: 15 }}
          type="text"
          placeholder={tt.searchPlaceholder ?? 'Search by name or MRN...'}
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
        />
      </div>

      {/* glass 2/2 — the primary list block */}
      <section style={{ marginTop: 34 }}>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, marginBottom: 16 }}>
          <p className="fr-label" style={{ margin: 0 }}>{tt.title ?? 'Patients'}</p>
          <span style={{ fontSize: 12, color: '#8E8AA0' }}>{filtered.length}</span>
        </div>

        <div className="fr-glass">
          {state ? (
            <p style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 10, fontSize: 15, color: '#7C7890' }}>
              {state.icon}
              {state.text}
            </p>
          ) : (
            filtered.map((p, i) => (
              <div key={p.id} style={{ borderTop: i ? '1px solid rgba(29,26,40,.07)' : undefined }}>
                <PatientCard
                  patient={p}
                  t={t}
                  onView={() => toast(`Opening ${p.name}`)}
                  onEdit={() => toast(`Message to ${p.name}`)}
                />
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
};

export default Patients;
