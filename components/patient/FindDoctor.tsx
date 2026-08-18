import React, { useEffect, useState } from 'react';
import { Icons } from '../ui/Icons';
import { Avatar, StatusPill, useToast } from '../ui/primitives';
import { Doctor, DoctorStatus, View, User } from '../../types';
import { matchDoctors, DoctorMatchDto } from '../../services/api';

interface FindDoctorProps {
    t?: any;
    setActiveView?: (view: View) => void;
    user?: User | null;
    // Places a real video call to the chosen doctor. Provided by App.
    onStartCall?: (doc: Doctor) => void;
    // Specialty handoff from a triage result card (Task 8). Preselects the chip.
    initialSpeciality?: string | null;
    onHintConsumed?: () => void;
}

// §8.4 canonical specialities (match seeded data, unlike the old mock list).
const SPECIALTIES = [
    'All',
    'General Physician',
    'Cardiologist',
    'Neurologist',
    'Pediatrician',
    'Dermatologist',
    'Orthopedic',
    'Gastroenterologist',
    'Pulmonologist',
    'ENT',
    'Gynecologist',
];

const toUiStatus = (s: DoctorStatus | string): 'Available' | 'Busy' | 'Unavailable' => {
    switch (s) {
        case DoctorStatus.Free:
        case 'free':
            return 'Available';
        case DoctorStatus.Busy:
        case 'busy':
            return 'Busy';
        default:
            return 'Unavailable';
    }
};

const dtoToDoctor = (d: DoctorMatchDto): Doctor => ({
    id: String(d.id),
    name: d.name,
    speciality: d.speciality,
    hospitalName: d.hospitalName,
    city: d.city,
    status: (d.status as DoctorStatus) ?? DoctorStatus.Unavailable,
    pincode: d.pincode,
    rating: d.rating,
    userId: d.userId,
    nextFreeSlot: d.nextFreeSlot,
});

const slotLabel = (slot: DoctorMatchDto['nextFreeSlot']): string => {
    if (!slot) return 'No free slots';
    try {
        const dt = new Date(slot.startsAt);
        return `Next slot ${dt.toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}`;
    } catch {
        return 'Slot available';
    }
};

const DoctorCard: React.FC<{ doc: DoctorMatchDto; onProfile: (d: Doctor) => void; onVideo: (d: Doctor) => void }> = ({ doc, onProfile, onVideo }) => {
    const mapped = dtoToDoctor(doc);
    const status = toUiStatus(doc.status);
    const available = status !== 'Unavailable';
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
            <div className="doc-meta" style={{ display: 'flex', gap: 12 }}>
                {typeof doc.rating === 'number' && <span>★ {doc.rating.toFixed(1)}</span>}
                <span><Icons.clock size={14} /> {slotLabel(doc.nextFreeSlot)}</span>
            </div>
            <div className="doc-actions">
                <button className="btn btn-ghost btn-sm" onClick={() => onProfile(mapped)}>Profile</button>
                <button
                    className={`btn btn-sm ${available ? 'btn-primary' : 'btn-disabled'}`}
                    disabled={!available}
                    onClick={() => available && onVideo(mapped)}
                >
                    <Icons.video size={17} /> Video Call
                </button>
            </div>
        </div>
    );
};

export const FindDoctor: React.FC<FindDoctorProps> = ({ setActiveView, onStartCall, initialSpeciality, onHintConsumed }) => {
    const toast = useToast();
    const [query, setQuery] = useState('');
    const [filter, setFilter] = useState<string>('All');
    const [doctors, setDoctors] = useState<DoctorMatchDto[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(false);
    const [reloadKey, setReloadKey] = useState(0);

    // Apply the specialty hint once (falls back to "All" if not in the chip list).
    useEffect(() => {
        if (initialSpeciality) {
            setFilter(SPECIALTIES.includes(initialSpeciality) ? initialSpeciality : 'All');
            onHintConsumed?.();
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    useEffect(() => {
        const ctrl = new AbortController();
        setLoading(true);
        setError(false);
        matchDoctors({ speciality: filter === 'All' ? undefined : filter })
            .then((list) => {
                if (ctrl.signal.aborted) return;
                setDoctors(Array.isArray(list) ? list : []);
                setLoading(false);
            })
            .catch(() => {
                if (ctrl.signal.aborted) return;
                setError(true);
                setLoading(false);
            });
        return () => ctrl.abort();
    }, [filter, reloadKey]);

    const q = query.trim().toLowerCase();
    const matched = doctors.filter(
        (d) => q === '' || (d.name + d.speciality + d.hospitalName + d.city).toLowerCase().includes(q),
    );

    const onProfile = (doc: Doctor) => toast(`Opening ${doc.name}'s profile`);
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
                <p className="page-sub">Search specialists and start a video consultation.</p>
            </div>

            <div className="search-panel">
                <div className="field">
                    <Icons.search size={19} />
                    <input placeholder="Search by name, specialty, or location…" value={query} onChange={(e) => setQuery(e.target.value)} />
                </div>
            </div>

            <div className="filters">{SPECIALTIES.map((s) => (
                <button key={s} className={`chip ${filter === s ? 'active' : ''}`} onClick={() => setFilter(s)}>{s}</button>
            ))}</div>

            <div className="section">
                <div className="section-head">
                    <span style={{ color: 'var(--primary)', display: 'inline-flex' }}><Icons.stethoscope size={19} /></span>
                    <h3>Available doctors</h3>
                    <span className="count">{matched.length}</span>
                </div>

                {loading ? (
                    <p className="empty"><Icons.search size={16} /> Loading doctors…</p>
                ) : error ? (
                    <div className="empty" style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
                        <Icons.alert size={16} /> Couldn’t load doctors.
                        <button className="btn btn-soft btn-sm" onClick={() => setReloadKey((k) => k + 1)}>Retry</button>
                    </div>
                ) : matched.length ? (
                    <div className="doc-grid">
                        {matched.map((d) => <DoctorCard key={d.id} doc={d} onProfile={onProfile} onVideo={onVideo} />)}
                    </div>
                ) : (
                    <p className="empty"><Icons.search size={16} /> No doctors match your search.</p>
                )}
            </div>
        </div>
    );
};
