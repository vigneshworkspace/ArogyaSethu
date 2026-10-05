import React, { useEffect, useState } from 'react';
import { ProviderApplication } from '../../types';
import { apiFetch } from '../../services/api';

interface RejectedReviewProps {
  onResubmit: () => void;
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

export const RejectedReview: React.FC<RejectedReviewProps> = ({ onResubmit, onSignOut }) => {
  const [reviewNote, setReviewNote] = useState<string>('');

  useEffect(() => {
    let cancelled = false;
    apiFetch<ProviderApplication>('/providers/me/')
      .then((a) => {
        if (!cancelled) setReviewNote(a?.reviewNote ?? '');
      })
      .catch(() => {
        /* ignore */
      });
    return () => {
      cancelled = true;
    };
  }, []);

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
            <span className="fr-chip fr-chip-mute">Not approved</span>

            <h1 className="fr-greet" style={{ marginTop: 18 }}>Application not approved</h1>
            <p className="fr-body" style={{ marginTop: 18 }}>
              Your credentials could not be verified this time. Please review the reason below,
              then resubmit with the corrected details.
            </p>

            <div style={{ marginTop: 34 }}>
              <p className="fr-label">Reason</p>
              <div className="fr-safety" role="alert">
                <span className="bar" />
                <p>{reviewNote || 'No specific reason was provided. Please resubmit your credentials.'}</p>
              </div>
            </div>

            <div className="fr-btn-row" style={{ marginTop: 34 }}>
              <button type="button" onClick={onResubmit} className="fr-btn fr-btn-ink">
                Resubmit application
              </button>
              <button type="button" onClick={onSignOut} className="fr-btn fr-btn-ghost">
                Sign out
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
