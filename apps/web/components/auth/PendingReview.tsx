import React, { useEffect, useState } from 'react';
import { ProviderApplication } from '../../types';
import { apiFetch } from '../../services/api';

interface PendingReviewProps {
  // When true, this account was suspended after approval (uses different copy).
  suspended?: boolean;
  onSignOut: () => void;
}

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

export const PendingReview: React.FC<PendingReviewProps> = ({ suspended, onSignOut }) => {
  const [app, setApp] = useState<ProviderApplication | null>(null);

  useEffect(() => {
    let cancelled = false;
    apiFetch<ProviderApplication>('/providers/me/')
      .then((a) => {
        if (!cancelled) setApp(a);
      })
      .catch(() => {
        /* ignore — show generic copy */
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const summary: [string, string][] = [];
  if (app) {
    if (app.kind === 'doctor') {
      if (app.speciality) summary.push(['Speciality', app.speciality]);
      if (app.hospitalName) summary.push(['Hospital / clinic', app.hospitalName]);
      if (app.registrationCouncil) summary.push(['Council', app.registrationCouncil]);
    } else if (app.kind === 'pharmacy') {
      if (app.name) summary.push(['Pharmacy', app.name]);
      if (app.address) summary.push(['Address', app.address]);
    }
    if (app.city) summary.push(['City', app.city]);
    if (app.credentialNumber) summary.push(['Credential no.', app.credentialNumber]);
    if (app.submittedAt) summary.push(['Submitted', new Date(app.submittedAt).toLocaleString()]);
  }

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
          <div style={{ display: 'flex', alignItems: 'center', gap: 11, marginBottom: 34 }}>
            <span className="fr-avatar" style={{ width: 34, height: 34, fontSize: 14 }}>M</span>
            <span style={{ fontFamily: 'var(--display)', fontWeight: 600, fontSize: 19, letterSpacing: '-.02em' }}>
              Medic AI
            </span>
          </div>

          <div className="fr-glass">
            <span className={suspended ? 'fr-chip fr-chip-mute' : 'fr-chip fr-chip-warn'}>
              {suspended ? 'Access paused' : 'Under review'}
            </span>

            <h1 className="fr-greet" style={{ marginTop: 18 }}>
              {suspended ? 'Your account is suspended' : 'Your application is under review'}
            </h1>

            {suspended ? (
              <div className="fr-safety" style={{ marginTop: 18 }}>
                <span className="bar" />
                <p>
                  An administrator has suspended your provider access. Please contact support for
                  the next steps.
                </p>
              </div>
            ) : (
              <p className="fr-body" style={{ marginTop: 18 }}>
                Thanks for submitting your credentials. An administrator will verify them shortly —
                you can sign back in later to check your status.
              </p>
            )}

            {summary.length > 0 && (
              <div style={{ marginTop: 34 }}>
                <p className="fr-label">Application</p>
                <div>
                  {summary.map(([k, v], i) => (
                    <div
                      key={k}
                      style={{
                        display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 20,
                        padding: '13px 0',
                        borderTop: i === 0 ? 'none' : '1px solid var(--hairline)',
                      }}
                    >
                      <span style={{ fontSize: 13, color: 'var(--ink-2)', whiteSpace: 'nowrap' }}>{k}</span>
                      <span style={{ fontSize: 15, fontWeight: 500, textAlign: 'right' }}>{v}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={onSignOut}
              className="fr-btn fr-btn-ghost"
              style={{ width: '100%', marginTop: 34 }}
            >
              Sign out
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
