import React, { useEffect, useState } from 'react';
import { User } from '../types';
import { Icons } from './ui/Icons';
import { Avatar, useToast } from './ui/primitives';
import { getPatientProfile, savePatientProfile, PatientProfile } from '../services/patientProfile';

interface ProfileProps {
  user: User;
  t?: any;
  onUpdateUser?: (user: User) => void;
}

// The avatar + name header is this screen's one big thing (design.md §1/§4),
// so the role sits beneath it as a section label rather than as a second
// heading. `.fr-label` is the uppercase 11.5px/.11em treatment; only its
// margin is overridden here.
const ROLE_LABEL: React.CSSProperties = { margin: '10px 0 0' };
const FIELD: React.CSSProperties = { marginTop: 8 };

const GENDER_LABEL: Record<string, string> = {
  '': 'Not specified', female: 'Female', male: 'Male', other: 'Other',
};

// Reads/writes the shared patient-profile store, so whatever a patient enters
// during onboarding shows up here and round-trips on edit. Read-only fields
// (ID / Role) come straight from the authenticated user.
export const Profile: React.FC<ProfileProps> = ({ user, onUpdateUser }) => {
  const toast = useToast();
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState<PatientProfile>({});

  const load = () => {
    const stored = getPatientProfile(user.id);
    setForm({
      name: stored.name || user.name,
      age: stored.age || '',
      gender: stored.gender || '',
      location: stored.location || '',
      phone: stored.phone || '',
    });
  };

  useEffect(load, [user.id, user.name]);

  const set = (k: keyof PatientProfile) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
      setForm((f) => ({ ...f, [k]: e.target.value }));

  const handleSave = async () => {
    setSaving(true);
    await savePatientProfile(user.id, form); // never throws (tolerated PUT)
    setSaving(false);
    setEditing(false);
    const newName = (form.name || '').trim();
    if (onUpdateUser && newName && newName !== user.name) {
      onUpdateUser({ ...user, name: newName });
    }
    toast('Profile saved');
  };

  const handleCancel = () => {
    load();
    setEditing(false);
  };

  const displayName = (form.name || user.name || '').trim();
  const roleLabel = user.role.charAt(0).toUpperCase() + user.role.slice(1);

  // One hairline key/value grid on one glass panel: `.kv-grid` paints the
  // hairline, each `.kv` cell is the glass (styles/frosted.css).
  const editableField = (
    label: string,
    key: keyof PatientProfile,
    opts: { type?: string; placeholder?: string; select?: boolean } = {},
  ) => {
    const raw = (form[key] as string) || '';
    let view = raw || '—';
    if (key === 'gender') view = GENDER_LABEL[raw] ?? (raw || '—');
    return (
      <div className="kv">
        <div className="k">{label}</div>
        {editing ? (
          opts.select ? (
            <select className="fr-field" style={FIELD} value={raw} onChange={set(key)}>
              <option value="">Prefer not to say</option>
              <option value="female">Female</option>
              <option value="male">Male</option>
              <option value="other">Other</option>
            </select>
          ) : (
            <input
              className="fr-field"
              style={FIELD}
              type={opts.type ?? 'text'}
              value={raw}
              placeholder={opts.placeholder}
              onChange={set(key)}
            />
          )
        ) : (
          <div className="v">{view}</div>
        )}
      </div>
    );
  };

  const readOnlyField = (label: string, value: string) => (
    <div className="kv">
      <div className="k">{label}</div>
      <div className="v">{value}</div>
    </div>
  );

  return (
    <div className="content-inner fade-up">
      <header style={{ display: 'flex', alignItems: 'center', gap: 18 }}>
        <Avatar name={displayName} size={46} />
        <div style={{ minWidth: 0 }}>
          <h1 className="fr-greet">{displayName}</h1>
          <p className="fr-label" style={ROLE_LABEL}>{roleLabel}</p>
        </div>
        <div style={{ marginLeft: 'auto', display: 'flex', gap: 9 }}>
          {editing ? (
            <>
              <button className="fr-btn fr-btn-ghost" onClick={handleCancel} disabled={saving}>
                Cancel
              </button>
              <button className="fr-btn fr-btn-ink" onClick={handleSave} disabled={saving}>
                <Icons.check size={16} /> {saving ? 'Saving…' : 'Save'}
              </button>
            </>
          ) : (
            <button className="fr-btn fr-btn-ghost" onClick={() => setEditing(true)}>
              <Icons.user size={17} /> Edit profile
            </button>
          )}
        </div>
      </header>

      {/* 46px before a new major idea (design.md §7) */}
      <section style={{ marginTop: 46 }}>
        <p className="fr-label">Details</p>
        <div className="kv-grid">
          {editableField('Full name', 'name', { placeholder: 'Your name' })}
          {editableField('Age', 'age', { type: 'number', placeholder: 'e.g. 34' })}
          {editableField('Gender', 'gender', { select: true })}
          {editableField('Place', 'location', { placeholder: 'Village / town, district' })}
          {editableField('Phone', 'phone', { type: 'tel', placeholder: 'Contact number' })}
          {readOnlyField('User ID', user.id)}
        </div>
      </section>
    </div>
  );
};
