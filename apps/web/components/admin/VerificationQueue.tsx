import React, { useCallback, useEffect, useState } from 'react';
import { Icons } from '../ui/Icons';
import { VerificationItem, VerificationStatus } from '../../types';
import { apiFetch } from '../../services/api';

interface VerificationQueueProps {
  onOpen: (kind: 'doctor' | 'pharmacy', id: string | number) => void;
}

type StatusFilter = 'all' | VerificationStatus;
type KindFilter = 'all' | 'doctor' | 'pharmacy';

const STATUS_TABS: { key: StatusFilter; label: string }[] = [
  { key: 'pending', label: 'Pending' },
  { key: 'approved', label: 'Approved' },
  { key: 'rejected', label: 'Rejected' },
  { key: 'suspended', label: 'Suspended' },
  { key: 'all', label: 'All' },
];

const KIND_TABS: { key: KindFilter; label: string }[] = [
  { key: 'all', label: 'All kinds' },
  { key: 'doctor', label: 'Doctors' },
  { key: 'pharmacy', label: 'Pharmacies' },
];

// Tinted chip fills only — the alert accent is a 4px bar, never a red pill.
const STATUS_CHIP: Record<string, string> = {
  pending: 'fr-chip fr-chip-warn',
  approved: 'fr-chip fr-chip-ok',
  rejected: 'fr-chip fr-chip-mute',
  suspended: 'fr-chip fr-chip-mute',
};

const StatusBadge: React.FC<{ status: string }> = ({ status }) => (
  <span className={STATUS_CHIP[status] ?? STATUS_CHIP.pending} style={{ textTransform: 'capitalize' }}>
    {status}
  </span>
);

// Unwrap either a paginated ({results}) or plain-array response.
const unwrap = (data: unknown): VerificationItem[] => {
  if (Array.isArray(data)) return data as VerificationItem[];
  if (data && typeof data === 'object' && Array.isArray((data as any).results)) {
    return (data as any).results as VerificationItem[];
  }
  return [];
};

export const VerificationQueue: React.FC<VerificationQueueProps> = ({ onOpen }) => {
  const [status, setStatus] = useState<StatusFilter>('pending');
  const [kind, setKind] = useState<KindFilter>('all');
  const [items, setItems] = useState<VerificationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(() => {
    setLoading(true);
    setError('');
    const params = new URLSearchParams();
    if (status !== 'all') params.set('status', status);
    if (kind !== 'all') params.set('kind', kind);
    const qs = params.toString();
    apiFetch(`/admin/verifications/${qs ? `?${qs}` : ''}`)
      .then((data) => setItems(unwrap(data)))
      .catch(() => setError('Could not load the verification queue.'))
      .finally(() => setLoading(false));
  }, [status, kind]);

  useEffect(() => {
    load();
  }, [load]);

  // Caption for the one oversized numeral — tracks the active status filter so
  // the count is never mislabelled (defaults to the pending queue).
  const metricCaption = status === 'all'
    ? 'Applications\nin the queue'
    : `${STATUS_TABS.find((s) => s.key === status)?.label ?? 'Pending'}\napplications`;
  const [captionTop, captionBottom] = metricCaption.split('\n');

  return (
    <div className="content-inner fade-up">
      {/* The one oversized element: a 64px count of applications in the queue. */}
      <p className="fr-label">Provider verifications</p>
      <div style={{ display: 'flex', alignItems: 'flex-end', gap: 18 }}>
        <p className="fr-metric">{loading || error ? '—' : items.length}</p>
        <p style={{ margin: 0, fontSize: 13, color: 'var(--ink-2)', lineHeight: 1.4, maxWidth: 170 }}>
          {captionTop}<br />{captionBottom}
        </p>
      </div>
      <p style={{ margin: '18px 0 0', fontSize: 15, color: 'var(--ink)' }}>
        Review doctor and pharmacy applications and approve, reject, or suspend them.
      </p>

      <div style={{ marginTop: 34 }}>
        <p className="fr-label">Filter</p>
        <div className="filters" style={{ marginBottom: 9 }}>
          {STATUS_TABS.map((s) => (
            <button
              key={s.key}
              className={`chip ${status === s.key ? 'active' : ''}`}
              style={{ minHeight: 44 }}
              onClick={() => setStatus(s.key)}
            >
              {s.label}
            </button>
          ))}
        </div>
        <div className="filters" style={{ marginBottom: 0 }}>
          {KIND_TABS.map((k) => (
            <button
              key={k.key}
              className={`chip ${kind === k.key ? 'active' : ''}`}
              style={{ minHeight: 44 }}
              onClick={() => setKind(k.key)}
            >
              {k.label}
            </button>
          ))}
        </div>
      </div>

      <div style={{ marginTop: 46 }}>
        <p className="fr-label">Applications</p>
        {loading ? (
          <p className="empty" style={{ padding: '18px 0' }}><Icons.clock size={16} /> Loading…</p>
        ) : error ? (
          <p className="empty" style={{ padding: '18px 0' }}><Icons.alert size={16} /> {error}</p>
        ) : items.length === 0 ? (
          <p className="empty" style={{ padding: '18px 0' }}><Icons.search size={16} /> No applications match these filters.</p>
        ) : (
          <div>
            {items.map((it) => (
              <button
                key={`${it.kind}-${it.id}`}
                onClick={() => onOpen(it.kind, it.id)}
                style={{
                  display: 'flex', alignItems: 'center', gap: 16, width: '100%',
                  minHeight: 72, padding: '16px 2px', textAlign: 'left',
                  background: 'none', border: 'none',
                  borderTop: '1px solid var(--hairline-2)',
                  fontFamily: 'var(--font)', color: 'var(--ink)',
                }}
              >
                <span style={{ minWidth: 0, flex: 1 }}>
                  <span className="fr-name fr-name-sm" style={{ display: 'block' }}>{it.userName}</span>
                  <span style={{ display: 'block', marginTop: 5, fontSize: 12.5, color: 'var(--ink-2)' }}>
                    <span style={{ textTransform: 'capitalize' }}>{it.kind}</span>
                    {' · '}{it.userEmail}
                    {' · '}{it.credentialNumber || 'no credential no.'}
                    {' · '}{it.submittedAt ? new Date(it.submittedAt).toLocaleDateString() : 'not submitted'}
                  </span>
                </span>
                <StatusBadge status={it.verificationStatus} />
                <span style={{ display: 'inline-flex', color: 'var(--ink-4)' }}>
                  <Icons.chevronRight size={16} />
                </span>
              </button>
            ))}
            <div className="fr-rule" />
          </div>
        )}
      </div>
    </div>
  );
};
