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

interface DoctorCardProps {
    doc: Doctor;
    onProfile: (doc: Doctor) => void;
    onVideo: (doc: Doctor) => void;
}

const DoctorCard: React.FC<DoctorCardProps> = ({ doc, onProfile, onVideo }) => {
    const status = toUiStatus(doc.status);
    const available = status === 'Available';
    return (
        <div className="card doc-card">
            <div className="doc-top">
                <Avatar name={doc.name} size={48} />
                <div className="doc-id">
                    <h4 className="doc-name">{doc.name}</h4>
                    <div className="doc-spec">{doc.speciality}</div>
                </div>
                <StatusPill status={status} />
            </div>
            <div className="doc-meta"><Icons.pin size={15} /> {doc.hospitalName} · {doc.city}</div>
            <div className="doc-actions">
                <button className="btn btn-ghost btn-sm" onClick={() => onProfile(doc)}>Profile</button>
                <button
                    className={`btn btn-sm ${available ? 'btn-primary' : 'btn-disabled'}`}
                    disabled={!available}
                    onClick={() => available && onVideo(doc)}
                >
                    <Icons.video size={17} /> Video Call
                </button>
            </div>
        </div>
    );
};

export const FindDoctor: React.FC<FindDoctorProps> = ({ setActiveView, onStartCall }) => {
    const toast = useToast();
    const [query, setQuery] = useState('');
    const [filter, setFilter] = useState('All');

    const match = (d: Doctor) =>
        (filter === 'All' || d.speciality === filter) &&
        (query.trim() === '' || (d.name + d.speciality + d.hospitalName + d.city).toLowerCase().includes(query.toLowerCase()));

    const matched = mockDoctors.filter(match);
    const town = matched.filter((d) => d.city === 'Metropolis');
    const nearby = matched.filter((d) => d.city !== 'Metropolis');

    const onProfile = (doc: Doctor) => toast(`Opening ${doc.name}'s profile`);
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

            <div className="search-panel">
                <div className="field">
                    <Icons.search size={19} />
                    <input placeholder="Search by name, specialty, or location…" value={query} onChange={(e) => setQuery(e.target.value)} />
                </div>
                <button className="btn btn-primary" onClick={() => toast('Searching…')}><Icons.search size={18} /> Search</button>
            </div>

            <div className="filters">{SPECIALTIES.map((s) => (
                <button key={s} className={`chip ${filter === s ? 'active' : ''}`} onClick={() => setFilter(s)}>{s}</button>
            ))}</div>

            <div className="section">
                <div className="section-head">
                    <span style={{ color: 'var(--primary)', display: 'inline-flex' }}><Icons.pin size={19} /></span>
                    <h3>In Your Town</h3>
                    <span className="count">{town.length}</span>
                </div>
                {town.length
                    ? <div className="doc-grid">{town.map((d) => <DoctorCard key={d.id} doc={d} onProfile={onProfile} onVideo={onVideo} />)}</div>
                    : <p className="empty"><Icons.search size={16} /> No doctors match your search here.</p>}
            </div>

            <div className="section">
                <div className="section-head">
                    <span style={{ color: 'var(--ink-3)', display: 'inline-flex' }}><Icons.globe size={19} /></span>
                    <h3>Nearby Towns</h3>
                    <span className="count">{nearby.length}</span>
                </div>
                {nearby.length
                    ? <div className="doc-grid">{nearby.map((d) => <DoctorCard key={d.id} doc={d} onProfile={onProfile} onVideo={onVideo} />)}</div>
                    : <p className="empty"><Icons.search size={16} /> No doctors match your search nearby.</p>}
            </div>
        </div>
    );
};
