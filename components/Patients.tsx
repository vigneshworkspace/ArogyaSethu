import React, { useState } from 'react';
import { mockPatients } from '../data/mockData';
import { Patient } from '../types';
import { Icons } from './ui/Icons';
import { Avatar, useToast } from './ui/primitives';
import './styles/roles.css';

const PatientCard: React.FC<{ patient: Patient; t?: any; onView: () => void; onEdit: () => void }> = ({
  patient,
  t,
  onView,
  onEdit,
}) => {
  const tt = t?.patientsPage ?? {};
  return (
    <div className="card roster-card">
      <div className="rc-top">
        <Avatar name={patient.name} size={44} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="lr-name">{patient.name}</div>
          <div className="lr-sub">
            <Icons.pin size={13} />
            {patient.location}
          </div>
        </div>
        <span className="rc-mrn">{patient.mrn}</span>
      </div>

      <div className="rc-meta">
        <div className="rc-kv">
          <div className="rk">{tt.ageGenderHeader ?? 'Age / Gender'}</div>
          <div className="rv">
            {patient.age} · {patient.gender}
          </div>
        </div>
        <div className="rc-kv">
          <div className="rk">Phone</div>
          <div className="rv lr-mono">{patient.phone}</div>
        </div>
        <div className="rc-kv full">
          <div className="rk">Email</div>
          <div className="rv" style={{ wordBreak: 'break-all' }}>{patient.email}</div>
        </div>
      </div>

      <div className="rc-actions">
        <button className="btn btn-ghost btn-sm" onClick={onView}>
          <Icons.records size={15} />
          View
        </button>
        <button className="btn btn-soft btn-sm" onClick={onEdit}>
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

  const filtered = mockPatients.filter(
    (p) =>
      p.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      p.mrn.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="content-inner fade-up">
      <div className="toolbar">
        <div className="page-head" style={{ marginBottom: 0 }}>
          <div className="eyebrow">Roster</div>
          <h1 className="page-title">{tt.title ?? 'Patients'}</h1>
          <p className="page-sub">{tt.subtitle ?? 'Manage your patient records.'}</p>
        </div>
        <button className="btn btn-primary" onClick={() => toast(tt.newPatient ?? 'Add patient')}>
          <Icons.user size={16} />
          {tt.newPatient ?? 'Add New Patient'}
        </button>
      </div>

      <div className="search-panel">
        <div className="field">
          <Icons.search size={18} />
          <input
            type="text"
            placeholder={tt.searchPlaceholder ?? 'Search by name or MRN...'}
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>
      </div>

      <div className="section-head">
        <h3>{tt.title ?? 'Patients'}</h3>
        <span className="count">{filtered.length}</span>
      </div>

      {filtered.length > 0 ? (
        <div className="roster-grid">
          {filtered.map((p) => (
            <PatientCard
              key={p.id}
              patient={p}
              t={t}
              onView={() => toast(`Opening ${p.name}`)}
              onEdit={() => toast(`Message to ${p.name}`)}
            />
          ))}
        </div>
      ) : (
        <div className="card panel">
          <div className="empty-block">
            <span className="eb-ico"><Icons.user size={28} /></span>
            <div>{tt.noPatientsFound ?? 'No patients found matching your search.'}</div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Patients;
