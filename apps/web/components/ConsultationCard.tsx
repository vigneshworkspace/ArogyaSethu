import React from 'react';
import { Consultation, ConsultationStatus } from '../types';
import { Icons } from './ui/Icons';
import { Avatar } from './ui/primitives';
import './styles/roles.css';

// Status chip (design.md §6): 12px/600, 5px 11px, pill, tinted fill + darker
// text. Positive -> `.fr-chip-ok`, needs-attention -> `.fr-chip-warn`,
// everything else neutral glass. Never a red panel, never a coloured dot.
const chipClass = (tone: string): string =>
  tone === 'ok' ? 'fr-chip-ok' : tone === 'warn' || tone === 'live' ? 'fr-chip-warn' : 'fr-chip-mute';

export const Pill: React.FC<{ tone: string; label: string }> = ({ tone, label }) => (
  <span className={`fr-chip ${chipClass(tone)}`}>{label}</span>
);

const statusMeta: Record<ConsultationStatus, { tone: 'ok' | 'warn' | 'info'; label: string }> = {
  [ConsultationStatus.Completed]: { tone: 'ok', label: 'Completed' },
  [ConsultationStatus.Planned]: { tone: 'info', label: 'Planned' },
  [ConsultationStatus.InProgress]: { tone: 'warn', label: 'In Progress' },
};

// A consultation is a hairline *row*, not a card — the parent list block owns
// the glass and draws the `rgba(29,26,40,.07)` separator between rows.
export const ConsultationCard: React.FC<{
  consultation: Consultation;
  t?: any;
  onOpen?: () => void;
}> = ({ consultation, onOpen }) => {
  const meta = statusMeta[consultation.status];
  const isLive = consultation.status === ConsultationStatus.InProgress;

  const facts = [consultation.date, consultation.time, `Dr. ${consultation.doctor}`, consultation.room]
    .filter(Boolean)
    .join('   ·   ');

  return (
    <div style={{ display: 'flex', alignItems: 'flex-start', gap: 14, padding: '16px 0' }}>
      <Avatar name={consultation.patientName || consultation.title || 'Patient'} size={42} />

      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <h3 className="fr-name fr-name-sm">{consultation.title}</h3>
          <Pill tone={meta.tone} label={meta.label} />
        </div>

        <p className="fr-meta">{consultation.patientName}</p>

        {facts && <p style={{ margin: '9px 0 0', fontSize: 13, color: '#7C7890' }}>{facts}</p>}

        {consultation.complaint && (
          <p style={{ margin: '11px 0 0', fontSize: 15, color: '#1D1A28', lineHeight: 1.5 }}>
            <span style={{ color: '#8E8AA0' }}>Chief complaint </span>
            {consultation.complaint}
          </p>
        )}

        {consultation.notes && (
          <p className="quote" style={{ marginTop: 12, fontSize: 13.5 }}>
            {consultation.notes}
          </p>
        )}
      </div>

      <button
        className={`btn ${isLive ? 'btn-primary' : 'btn-ghost'}`}
        onClick={onOpen}
        style={{ flexShrink: 0 }}
      >
        {isLive ? <Icons.video size={15} /> : <Icons.doc size={15} />}
        {isLive ? 'Join Call' : 'Open Record'}
      </button>
    </div>
  );
};

export default ConsultationCard;
