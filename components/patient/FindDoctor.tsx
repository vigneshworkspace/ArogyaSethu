import React, { useState } from 'react';
import { Icons } from '../ui/Icons';
import { Avatar, StatusPill, useToast } from '../ui/primitives';
import { mockDoctors } from '../../data/mockData';
import { Doctor, DoctorStatus, View, User } from '../../types';

interface FindDoctorProps {
    t?: any;
    setActiveView?: (view: View) => void;
    user?: User | null;
    // Places a real video call to the chosen doctor (rings them via RTM and
    // navigates the patient into the consultation room). Provided by App.
    onStartCall?: (doc: Doctor) => void;
}

// Map domain DoctorStatus (free/busy/unavailable) -> design status labels.
type UiStatus = 'Available' | 'Busy' | 'Unavailable';
const toUiStatus = (s: DoctorStatus): UiStatus => {
    switch (s) {
        case DoctorStatus.Free: return 'Available';
        case DoctorStatus.Busy: return 'Busy';
        default: return 'Unavailable';
    }
};

const SPECIALTIES = ['All', 'Cardiologist', 'Neurologist', 'Pediatrician', 'Dermatologist', 'General Practitioner'];

// Specialty → accent colour token (matches the design's spec-tag palette).
const SPEC_COLORS: Record<string, string> = {
    Cardiologist: 'rose', Neurologist: 'violet', Pediatrician: 'sky',
    'Orthopedic Surgeon': 'amber', Dermatologist: 'green',
    'General Practitioner': 'primary', Oncologist: 'rose', Psychiatrist: 'violet',
};
const specColor = (spec: string): React.CSSProperties => {
    const c = SPEC_COLORS[spec] || 'primary';
    return { background: `var(--${c}-soft)`, color: `var(--${c})` };
};

interface DocRowProps {
    doc: Doctor;
    onVideo: (doc: Doctor) => void;
}
const DocRow: React.FC<DocRowProps> = ({ doc, onVideo }) => {
    const status = toUiStatus(doc.status);
    const available = status === 'Available';
    return (
        <div className="lv-row">
            <div className="lv-name"><Avatar name={doc.name} size={32} /><span className="nm">{doc.name}</span></div>
            <div><span className="spec-tag" style={specColor(doc.speciality)}>{doc.speciality}</span></div>
            <div className="lv-loc"><Icons.pin size={14} /><span>{doc.hospitalName} · {doc.city}</span></div>
            <StatusPill status={status} />
            <button
                className={`btn btn-sm ${available ? 'btn-primary' : 'btn-disabled'}`}
                disabled={!available}
                onClick={() => available && onVideo(doc)}
            >
                <Icons.video size={15} /> Video Call
            </button>
        </div>
    );
};

interface DocGroupProps {
    title: string;
    docs: Doctor[];
    onVideo: (doc: Doctor) => void;
}
const DocGroup: React.FC<DocGroupProps> = ({ title, docs, onVideo }) => {
    const [open, setOpen] = useState(true);
    return (
        <div className="lv-group">
            <button className={`lv-group-head ${open ? '' : 'collapsed'}`} onClick={() => setOpen((o) => !o)}>
                <span className="gcaret"><Icons.chevron size={15} /></span>
                <span className="gname">{title}</span>
                <span className="gcount">{docs.length}</span>
            </button>
            {open && (docs.length > 0 ? (
                <>
                    <div className="lv-head-row"><span>Doctor</span><span>Specialty</span><span>Location</span><span>Status</span><span /></div>
                    {docs.map((d) => <DocRow key={d.id} doc={d} onVideo={onVideo} />)}
                </>
            ) : <p className="empty"><Icons.search size={16} /> No doctors match your search.</p>)}
        </div>
    );
};

export const FindDoctor: React.FC<FindDoctorProps> = ({ setActiveView, onStartCall }) => {
    const toast = useToast();
    const [query, setQuery] = useState('');
    const [filter, setFilter] = useState('All');

    const q = query.trim().toLowerCase();
    const match = (d: Doctor) =>
        (filter === 'All' || d.speciality === filter) &&
        (q === '' || (d.name + d.speciality + d.hospitalName + d.city).toLowerCase().includes(q));

    // One pass: filter + partition into town/nearby.
    const town: Doctor[] = [];
    const nearby: Doctor[] = [];
    for (const d of mockDoctors) {
        if (match(d)) (d.city === 'Metropolis' ? town : nearby).push(d);
    }

    // Rings the doctor over RTM and takes the patient into the call room.
    // Falls back to navigating into the per-doctor room if App didn't wire a handler.
    const onVideo = (doc: Doctor) => {
        toast(`Calling ${doc.name}…`);
        if (onStartCall) onStartCall(doc);
        else setActiveView?.(View.VideoCall);
    };

    return (
        <div className="content-inner fade-up">
            <div className="page-head">
                <div className="eyebrow">Care network</div>
                <h1 className="page-title">Find a Doctor</h1>
                <p className="page-sub">Search specialists and book a video consultation.</p>
            </div>

            <div className="lv-top">
                <div className="lv-search">
                    <Icons.search size={17} />
                    <input placeholder="Search by name, specialty, or location…" value={query} onChange={(e) => setQuery(e.target.value)} />
                </div>
                <div className="seg">
                    <button className="active" title="List"><Icons.list size={16} /></button>
                    <button title="Board" onClick={() => toast('Board view coming soon')}><Icons.grid size={16} /></button>
                </div>
            </div>

            <div className="filters">{SPECIALTIES.map((s) => (
                <button key={s} className={`chip ${filter === s ? 'active' : ''}`} onClick={() => setFilter(s)}>{s}</button>
            ))}</div>

            <DocGroup title="In Your Town" docs={town} onVideo={onVideo} />
            <DocGroup title="Nearby Towns" docs={nearby} onVideo={onVideo} />
        </div>
    );
};
