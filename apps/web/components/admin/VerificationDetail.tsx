import React, { useCallback, useEffect, useState } from 'react';
import { Icons } from '../ui/Icons';
import { useToast } from '../ui/primitives';
import { ProviderApplication } from '../../types';
import { apiFetch, ApiError } from '../../services/api';

interface VerificationDetailProps {
  kind: 'doctor' | 'pharmacy';
  id: string | number;
  onBack: () => void;
  // Called after an action so the parent can refresh the queue if it wants.
  onActionDone?: () => void;
}

const STATUS_CHIP: Record<string, string> = {
  pending: 'fr-chip fr-chip-warn',
  approved: 'fr-chip fr-chip-ok',
  rejected: 'fr-chip fr-chip-mute',
  suspended: 'fr-chip fr-chip-mute',
};

// Render a document reference: inline image for images, a link otherwise (PDF).
const DocView: React.FC<{ label: string; url?: string | null }> = ({ label, url }) => {
  const isImage = !!url && /\.(png|jpe?g|gif|webp|bmp)$/i.test(url.split('?')[0]);
  return (
    <div style={{ flex: 1, minWidth: 220 }}>
      <p className="fr-label">{label}</p>
      {!url ? (
        <p style={{ margin: 0, color: 'var(--ink-2)', fontSize: 13 }}>Not provided</p>
      ) : isImage ? (
        <a href={url} target="_blank" rel="noreferrer">
          <img
            src={url}
            alt={label}
            style={{ maxWidth: '100%', borderRadius: 20, border: '1px solid rgba(255,255,255,.8)', display: 'block' }}
          />
        </a>
      ) : (
        <a href={url} target="_blank" rel="noreferrer" className="fr-btn fr-btn-ghost">
          <Icons.doc size={15} /> View document
        </a>
      )}
    </div>
  );
};

export const VerificationDetail: React.FC<VerificationDetailProps> = ({ kind, id, onBack, onActionDone }) => {
  const toast = useToast();
  const [app, setApp] = useState<ProviderApplication | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    setLoading(true);
    setError('');
    apiFetch<ProviderApplication>(`/admin/verifications/${kind}/${id}/`)
      .then((data) => setApp(data))
      .catch(() => setError('Could not load this application.'))
      .finally(() => setLoading(false));
  }, [kind, id]);

  useEffect(() => {
    load();
  }, [load]);

  const runAction = async (action: 'approve' | 'reject' | 'suspend', reason?: string) => {
    setBusy(true);
    try {
      await apiFetch(`/admin/verifications/${kind}/${id}/${action}/`, {
        method: 'POST',
        body: action === 'approve' ? undefined : { reason },
      });
      toast(`Application ${action}${action === 'approve' ? 'd' : 'ed'}.`);
      load();
      onActionDone?.();
    } catch (err) {
      if (err instanceof ApiError && err.status === 400) {
        toast('A reason is required.');
      } else {
        toast('Action failed. Please try again.');
      }
    } finally {
      setBusy(false);
    }
  };

  const approve = () => runAction('approve');
  const reject = () => {
    const reason = window.prompt('Reason for rejection (required):', '');
    if (reason === null) return; // cancelled
    if (!reason.trim()) {
      toast('A reason is required to reject.');
      return;
    }
    runAction('reject', reason.trim());
  };
  const suspend = () => {
    const reason = window.prompt('Reason for suspension (optional):', '') ?? '';
    runAction('suspend', reason.trim());
  };

  const rows: [string, string | undefined][] = app
    ? kind === 'doctor'
      ? [
          ['Applicant', app.userName],
          ['Email', app.userEmail],
          ['Speciality', app.speciality],
          ['Hospital / clinic', app.hospitalName],
          ['City', app.city],
          ['Qualification', app.qualification],
          ['Registration council', app.registrationCouncil],
          ['Registration number', app.credentialNumber],
        ]
      : [
          ['Pharmacy', app.name],
          ['Applicant', app.userName],
          ['Email', app.userEmail],
          ['Address', app.address],
          ['City', app.city],
          ['Pincode', app.pincode],
          ['Phone', app.phone],
          ['License number', app.credentialNumber],
        ]
    : [];

  return (
    <div className="content-inner fade-up">
      <button className="fr-btn fr-btn-ghost" onClick={onBack} style={{ marginBottom: 34 }}>
        <span style={{ display: 'inline-flex', transform: 'rotate(90deg)' }}>
          <Icons.chevron size={15} />
        </span>{' '}
        Back to queue
      </button>

      {loading ? (
        <p className="empty" style={{ padding: '18px 0' }}><Icons.clock size={16} /> Loading…</p>
      ) : error || !app ? (
        <p className="empty" style={{ padding: '18px 0' }}><Icons.alert size={16} /> {error || 'Not found.'}</p>
      ) : (
        <>
          {/* The one oversized element: the 40px applicant name. */}
          <p className="fr-label">{kind} application</p>
          <h1 className="fr-greet">{app.userName || app.name || 'Applicant'}</h1>
          <p style={{ margin: '18px 0 0' }}>
            <span className={STATUS_CHIP[app.verificationStatus] ?? STATUS_CHIP.pending} style={{ textTransform: 'capitalize' }}>
              {app.verificationStatus}
            </span>
          </p>

          <div style={{ marginTop: 46 }}>
            <p className="fr-label">Details</p>
            <div>
              {rows.map(([k, v], i) => (
                <div
                  key={k}
                  style={{
                    display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 20,
                    padding: '14px 2px',
                    borderTop: i === 0 ? 'none' : '1px solid var(--hairline-2)',
                  }}
                >
                  <span style={{ fontSize: 13, color: 'var(--ink-2)', whiteSpace: 'nowrap' }}>{k}</span>
                  <span style={{ fontSize: 15, fontWeight: 500, textAlign: 'right' }}>{v || '—'}</span>
                </div>
              ))}
              <div className="fr-rule" />
            </div>

            {app.reviewNote && (
              <div className="fr-safety" style={{ marginTop: 18 }}>
                <span className="bar" />
                <p><strong style={{ fontWeight: 600 }}>Review note:</strong> {app.reviewNote}</p>
              </div>
            )}
          </div>

          <div className="fr-glass" style={{ marginTop: 46 }}>
            <div style={{ display: 'flex', gap: 24, flexWrap: 'wrap' }}>
              <DocView label="Credential document" url={app.credentialDocUrl} />
              <DocView label="ID proof" url={app.idProofDocUrl} />
            </div>
          </div>

          <div style={{ display: 'flex', gap: 9, flexWrap: 'wrap', marginTop: 34 }}>
            <button className="fr-btn fr-btn-ink" onClick={approve} disabled={busy}>
              <Icons.check size={16} /> Approve
            </button>
            <button className="fr-btn fr-btn-ghost" onClick={reject} disabled={busy}>
              Reject
            </button>
            <button className="fr-btn fr-btn-ghost" onClick={suspend} disabled={busy}>
              Suspend
            </button>
          </div>
        </>
      )}
    </div>
  );
};
