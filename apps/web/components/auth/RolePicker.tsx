import React, { useState } from 'react';
import { Stethoscope, User as UserIcon, Pill } from 'lucide-react';
import { UserRole } from '../../types';
import { apiFetch, ApiError } from '../../services/api';
import { clearRoleChoice } from './roleChoice';

interface RolePickerProps {
  // Commit the chosen role server-side then refetch /auth/me/ (App re-gates).
  onChosen: () => void | Promise<void>;
  onSignOut: () => void;
}

type Role = UserRole.Patient | UserRole.Doctor | UserRole.Pharmacy;

// Three of the four sanctioned service tints (design.md §3) — never a fifth.
const ROLES: { key: Role; label: string; desc: string; tint: string; icon: React.ReactNode }[] = [
  {
    key: UserRole.Patient,
    label: 'Patient',
    desc: 'Get care, chat with AI, consult doctors.',
    tint: 'fr-tile-records',
    icon: <UserIcon size={22} />,
  },
  {
    key: UserRole.Doctor,
    label: 'Doctor',
    desc: 'Treat patients after credential verification.',
    tint: 'fr-tile-doctors',
    icon: <Stethoscope size={22} />,
  },
  {
    key: UserRole.Pharmacy,
    label: 'Pharmacy',
    desc: 'Fill prescriptions after license verification.',
    tint: 'fr-tile-meds',
    icon: <Pill size={22} />,
  },
];

// This gate renders outside the .workspace shell, so it builds its own
// Frosted canvas + the two ambient orbs the glass refracts (design.md §2).
const canvas: React.CSSProperties = {
  position: 'relative',
  minHeight: '100vh',
  overflow: 'hidden',
  background: 'linear-gradient(180deg,#F7F7F9 0%,#F2F2F5 52%,#EDEDF1 100%)',
  color: 'var(--ink)',
  fontFamily: 'var(--font)',
};
const orbTop: React.CSSProperties = {
  position: 'absolute', top: 90, left: -90, width: 300, height: 300, borderRadius: '50%',
  background: 'radial-gradient(circle at 40% 40%,rgba(143,123,216,.16),rgba(143,123,216,0) 70%)',
  pointerEvents: 'none',
};
const orbBottom: React.CSSProperties = {
  position: 'absolute', bottom: 60, right: -100, width: 320, height: 320, borderRadius: '50%',
  background: 'radial-gradient(circle at 40% 40%,rgba(200,168,150,.16),rgba(200,168,150,0) 70%)',
  pointerEvents: 'none',
};

// Shown once to a freshly signed-UP Clerk user (default role `patient`). Lets
// them declare doctor/pharmacy (→ provider-apply flow) or stay a patient.
// Admin is never selectable here (minted via the backend set_role command).
export const RolePicker: React.FC<RolePickerProps> = ({ onChosen, onSignOut }) => {
  const [role, setRole] = useState<Role>(UserRole.Patient);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleContinue = async () => {
    setError('');
    setSubmitting(true);
    try {
      // Backend accepts patient|doctor|pharmacy; patient is the default but we
      // POST regardless so the intent is explicit and idempotent.
      await apiFetch('/auth/set-role/', { method: 'POST', body: { role } });
      clearRoleChoice();
      await onChosen();
    } catch (err) {
      if (err instanceof ApiError) {
        setError('Could not set your role. Please try again.');
      } else {
        setError('Unable to reach the server. Check your connection and try again.');
      }
      setSubmitting(false);
    }
  };

  return (
    <div style={canvas}>
      <div style={orbTop} aria-hidden="true" />
      <div style={orbBottom} aria-hidden="true" />

      <div
        style={{
          position: 'relative', zIndex: 1, minHeight: '100vh',
          display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '46px 24px',
        }}
      >
        <div style={{ width: '100%', maxWidth: 520 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, marginBottom: 34 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 11 }}>
              <span className="fr-avatar" style={{ width: 34, height: 34, fontSize: 14 }}>M</span>
              <span style={{ fontFamily: 'var(--display)', fontWeight: 600, fontSize: 19, letterSpacing: '-.02em' }}>
                Medic AI
              </span>
            </div>
            <button type="button" onClick={onSignOut} className="fr-btn fr-btn-ghost">
              Sign out
            </button>
          </div>

          <div className="fr-glass">
            <h1 className="fr-greet">How will you use Medic&nbsp;AI?</h1>
            <p className="fr-body" style={{ marginTop: 18 }}>
              Choose your role. Patients get instant access; doctors and pharmacies verify
              their credentials before going live.
            </p>

            <div style={{ marginTop: 34 }}>
              <p className="fr-label">I am a</p>
              <div style={{ display: 'grid', gap: 11 }}>
                {ROLES.map((r) => {
                  const selected = role === r.key;
                  return (
                    <button
                      type="button"
                      key={r.key}
                      onClick={() => setRole(r.key)}
                      aria-pressed={selected}
                      className={selected ? 'fr-tile' : `fr-tile ${r.tint}`}
                      style={selected ? { background: 'var(--ink)', borderColor: 'var(--ink)', color: '#fff' } : undefined}
                    >
                      {r.icon}
                      <span style={{ display: 'grid', gap: 3, minWidth: 0 }}>
                        <span style={{ fontSize: 14, fontWeight: 600 }}>{r.label}</span>
                        <span
                          style={{
                            fontSize: 12.5, fontWeight: 400,
                            color: selected ? 'rgba(255,255,255,.72)' : 'var(--ink-2)',
                          }}
                        >
                          {r.desc}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {error && (
              <div className="fr-safety" role="alert" style={{ marginTop: 34 }}>
                <span className="bar" />
                <p>{error}</p>
              </div>
            )}

            <button
              type="button"
              onClick={handleContinue}
              className="fr-btn fr-btn-ink"
              style={{ width: '100%', marginTop: 34 }}
              disabled={submitting}
            >
              {submitting ? 'Saving…' : 'Continue'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
