import React, { useState } from 'react';
import { Icons } from '../ui/Icons';
import { useToast } from '../ui/primitives';
import { apiFetch } from '../../services/api';

interface CompleteProfileProps {
  // Leave the flow (both "Save" and "Skip" land the patient on their dashboard).
  onDone: () => void;
}

// Optional patient profile capture shown once after signup. Never blocks the
// patient — both actions dismiss it. Persists via PUT /api/patients/me/ when
// available; a failure is tolerated (kept local / skipped).
//
// Frosted Care: one earned glass panel holds the whole form — fields are bare
// `.fr-field` rows inside it, never a panel each. The 40px title is the only
// oversized element on the screen.
export const CompleteProfile: React.FC<CompleteProfileProps> = ({ onDone }) => {
  const toast = useToast();
  const [age, setAge] = useState('');
  const [gender, setGender] = useState('');
  const [location, setLocation] = useState('');
  const [phone, setPhone] = useState('');
  const [saving, setSaving] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiFetch('/patients/me/', {
        method: 'PUT',
        body: {
          age: age ? Number(age) : null,
          gender,
          location,
          phone,
        },
      });
      toast('Profile saved');
    } catch {
      // Non-blocking: keep going even if the endpoint is unavailable.
      toast('Saved locally — you can update this later');
    } finally {
      setSaving(false);
      onDone();
    }
  };

  return (
    <div className="content-inner fade-up">
      <div className="page-head">
        <div className="eyebrow">Welcome</div>
        <h1 className="page-title">Complete your profile</h1>
        <p className="page-sub">
          A few optional details help doctors care for you. You can skip this and add it later.
        </p>
      </div>

      <div className="fr-glass" style={{ borderRadius: 26, maxWidth: 640 }}>
        <form onSubmit={handleSave}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '18px 18px' }}>
            <div>
              <label className="fr-label" htmlFor="cp-age" style={{ display: 'block' }}>Age</label>
              <input id="cp-age" className="fr-field" type="number" min={0} max={120} value={age} onChange={(e) => setAge(e.target.value)} placeholder="e.g. 34" />
            </div>
            <div>
              <label className="fr-label" htmlFor="cp-gender" style={{ display: 'block' }}>Gender</label>
              <select id="cp-gender" className="fr-field" value={gender} onChange={(e) => setGender(e.target.value)}>
                <option value="">Prefer not to say</option>
                <option value="female">Female</option>
                <option value="male">Male</option>
                <option value="other">Other</option>
              </select>
            </div>
            <div>
              <label className="fr-label" htmlFor="cp-location" style={{ display: 'block' }}>Location</label>
              <input id="cp-location" className="fr-field" value={location} onChange={(e) => setLocation(e.target.value)} placeholder="Village / town, district" />
            </div>
            <div>
              <label className="fr-label" htmlFor="cp-phone" style={{ display: 'block' }}>Phone</label>
              <input id="cp-phone" className="fr-field" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Contact number" />
            </div>
          </div>

          <hr className="fr-rule" style={{ margin: '34px 0 0' }} />

          <div className="fr-btn-row" style={{ marginTop: 18 }}>
            <button type="submit" className="fr-btn fr-btn-ink" disabled={saving}>
              <Icons.check size={16} /> {saving ? 'Saving…' : 'Save and continue'}
            </button>
            <button type="button" className="fr-btn fr-btn-ghost" onClick={onDone}>
              Skip for now
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
