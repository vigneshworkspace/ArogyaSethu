import React from 'react';
import { Consultation, ConsultationStatus } from '../types';
import { Icons } from './ui/Icons';
import './styles/roles.css';

// Local status pill — uses the design-system `.status` vocabulary (incl. roles.css tones).
export const Pill: React.FC<{ tone: string; label: string }> = ({ tone, label }) => (
  <span className={`status ${tone}`}>
    <span className="dot" />
    {label}
  </span>
);

const statusMeta: Record<
  ConsultationStatus,
  { cls: string; tone: 'ok' | 'warn' | 'info' | 'live'; label: string }
> = {
  [ConsultationStatus.Completed]: { cls: 's-completed', tone: 'ok', label: 'Completed' },
  [ConsultationStatus.Planned]: { cls: 's-planned', tone: 'info', label: 'Planned' },
  [ConsultationStatus.InProgress]: { cls: 's-progress', tone: 'live', label: 'In Progress' },
};

export const ConsultationCard: React.FC<{
  consultation: Consultation;
  t?: any;
  onOpen?: () => void;
}> = ({ consultation, t, onOpen }) => {
  const meta = statusMeta[consultation.status];
  const isLive = consultation.status === ConsultationStatus.InProgress;

  return (
    <div className={`card cons-card ${meta.cls}`}>
      <div className="cons-top">
        <div style={{ flex: 1, minWidth: 0 }}>
          <h3 className="cons-title">{consultation.title}</h3>
          <div className="cons-pat">
            <Icons.user size={13} />
            {consultation.patientName}
          </div>
        </div>
        <Pill tone={meta.tone} label={meta.label} />
      </div>

      <div className="cons-meta">
        <div className="cm">
          <span className="cm-ico"><Icons.calendar size={15} /></span>
          <div>
            <div className="cm-t">Date</div>
            <div className="cm-v">{consultation.date}</div>
          </div>
        </div>
        <div className="cm">
          <span className="cm-ico"><Icons.clock size={15} /></span>
          <div>
            <div className="cm-t">Time</div>
            <div className="cm-v">{consultation.time}</div>
          </div>
        </div>
        <div className="cm">
          <span className="cm-ico"><Icons.stethoscope size={15} /></span>
          <div>
            <div className="cm-t">Clinician</div>
            <div className="cm-v">Dr. {consultation.doctor}</div>
          </div>
        </div>
        <div className="cm">
          <span className="cm-ico"><Icons.pin size={15} /></span>
          <div>
            <div className="cm-t">Room</div>
            <div className="cm-v">{consultation.room}</div>
          </div>
        </div>
      </div>

      <div className="cons-complaint">
        <div className="ccl">Chief complaint</div>
        <div className="ccv">{consultation.complaint}</div>
      </div>

      {consultation.notes && (
        <div className="cons-notes">
          <div className="cnl">Clinical notes</div>
          <div className="cnv">{consultation.notes}</div>
        </div>
      )}

      <div className="cons-actions">
        <button className={`btn btn-sm ${isLive ? 'btn-primary' : 'btn-ghost'}`} onClick={onOpen}>
          {isLive ? <Icons.video size={15} /> : <Icons.doc size={15} />}
          {isLive ? 'Join Call' : 'Open Record'}
        </button>
      </div>
    </div>
  );
};

export default ConsultationCard;
