import React, { useEffect, useMemo, useState } from 'react';
import { Icons } from './ui/Icons';
import { apiFetch } from '../services/api';
import { getPatientProfile } from '../services/patientProfile';
import { Doctor, DoctorStatus, View, User } from '../types';
import { initials } from './ui/primitives';

// Patient Web Dashboard — desktop expression of Frosted Care (design.md +
// the "Patient Web Dashboard" claude.ai/design screen). Two columns: the
// main column keeps the §7 order (greeting → primary object on glass →
// hairline data → service grid → secondary glass block); the 356px rail
// holds the Care Assistant card, today's medications and the latest labs.

interface PatientDashboardProps {
    t?: any;
    setActiveView?: (view: View) => void;
    user?: User | null;
}

// Backend GET /api/doctors/ row (camelCase via djangorestframework-camel-case).
interface DoctorRow {
    id: number | string;
    name: string;
    speciality?: string;
    hospitalName?: string;
    city?: string;
    latitude?: number | null;
    longitude?: number | null;
    status?: string;
}

interface MedicationRow {
    id: number | string;
    name: string;
    dosage?: string;
    frequency?: string;
    prescribedBy?: string;
    active?: boolean;
}

interface LabResultRow {
    id: number | string;
    testName: string;
    value?: string | number;
    unit?: string;
    referenceRange?: string;
    resultDate?: string | null;
    abnormal?: boolean;
}

// Unwrap either a paginated ({results}) or plain-array response.
const unwrap = <T,>(data: unknown): T[] => {
    if (Array.isArray(data)) return data as T[];
    if (data && typeof data === 'object' && Array.isArray((data as any).results)) return (data as any).results;
    return [];
};

const toDoctor = (r: DoctorRow): Doctor => ({
    id: String(r.id),
    name: r.name,
    speciality: r.speciality ?? '',
    hospitalName: r.hospitalName ?? '',
    city: r.city ?? '',
    latitude: r.latitude ?? null,
    longitude: r.longitude ?? null,
    status: (r.status as DoctorStatus) ?? DoctorStatus.Unavailable,
});

const greetingFor = (hour: number): string => {
    if (hour < 12) return 'Morning';
    if (hour < 17) return 'Afternoon';
    return 'Evening';
};

// TODO(user): there is no appointments endpoint yet — the doctor comes from the
// live directory (GET /api/doctors/) but the slot is a placeholder. Swap this
// for the real appointment once the endpoint lands.
const APPOINTMENT_SLOT = 'Thu 12 Mar, 7:00 PM';
const APPOINTMENT_WHEN = 'In 2 days';

// TODO(user): body metrics are not captured anywhere yet (patientProfile stores
// age/gender/location/phone only). Height/weight/BMI/BP/HR are placeholders;
// age is real when the patient completed their profile.
const BODY = {
    bmi: '22.4', band: 'Healthy range', bmiPct: 41,
    height: '165 cm', weight: '61 kg', bp: '118 / 76', hr: '64 bpm',
};

// The 11.5px uppercase section label §4 uses in place of headings.
const Label: React.FC<{ children: React.ReactNode; style?: React.CSSProperties }> = ({ children, style }) => (
    <p className="fr-label" style={style}>{children}</p>
);

// Four lines cross-fading on a 14s loop at 3.5s offsets (§6) — the rail
// composer that hands off to the Care Assistant.
const PILL_QUESTIONS = [
    'Ask about your health…',
    'Is it my medication?',
    'Refill my prescription',
    'Summarise my last visit',
];

const PREP_TOTAL = 6;
const PREP_DONE = 2;
const PREP_OPEN = [
    { text: 'Confirm your 10-hour fasting window', mark: 'Wed', warn: true },
    { text: 'Log two more blood-pressure readings', mark: '2 left', warn: false },
    { text: 'Upload your previous ECG report', mark: 'Optional', warn: false },
];

export const PatientDashboard: React.FC<PatientDashboardProps> = ({ setActiveView, user }) => {
    const go = (view: View) => setActiveView?.(view);

    const profile = useMemo(() => (user?.id ? getPatientProfile(user.id) : {}), [user?.id]);
    const displayName = (profile.name?.trim() || user?.name?.trim() || '').trim();
    const firstName = displayName.split(' ')[0] || 'there';

    const now = new Date();
    const greeting = greetingFor(now.getHours());
    const dateLine = now.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'long' });

    // Live data: doctor directory (approved doctors only), the patient's own
    // medications and lab results (RBAC-scoped server-side).
    const [doctors, setDoctors] = useState<Doctor[]>([]);
    const [docsLoading, setDocsLoading] = useState(true);
    const [docsError, setDocsError] = useState(false);
    const [meds, setMeds] = useState<MedicationRow[]>([]);
    const [labs, setLabs] = useState<LabResultRow[]>([]);

    useEffect(() => {
        let cancelled = false;
        setDocsLoading(true);
        setDocsError(false);
        apiFetch('/doctors/')
            .then((data) => {
                if (!cancelled) setDoctors(unwrap<DoctorRow>(data).map(toDoctor));
            })
            .catch(() => {
                if (!cancelled) setDocsError(true);
            })
            .finally(() => {
                if (!cancelled) setDocsLoading(false);
            });
        apiFetch('/medications/')
            .then((data) => { if (!cancelled) setMeds(unwrap<MedicationRow>(data)); })
            .catch(() => { /* keep the empty state */ });
        apiFetch('/lab-results/')
            .then((data) => { if (!cancelled) setLabs(unwrap<LabResultRow>(data)); })
            .catch(() => { /* keep the empty state */ });
        return () => {
            cancelled = true;
        };
    }, []);

    const nextDoctor = doctors[0] ?? null;
    const activeMeds = meds.filter((m) => m.active !== false);
    const railMeds = [...meds].sort((a, b) => Number(a.active === false) - Number(b.active === false)).slice(0, 3);
    const flaggedLabs = labs.filter((l) => l.abnormal).length;
    const railLabs = [...labs].sort((a, b) => Number(Boolean(b.abnormal)) - Number(Boolean(a.abnormal))).slice(0, 3);
    const prepLeft = PREP_TOTAL - PREP_DONE;

    // Service tiles carry a live sub-line each (design: "4 in your care team").
    const tiles = [
        {
            key: 'doctors', label: 'Doctors', tint: 'fr-tile-doctors', view: View.FindDoctor,
            icon: <Icons.pin size={22} />, sub: doctors.length ? `${doctors.length} in your care team` : 'Browse the directory',
        },
        {
            key: 'meds', label: 'Meds', tint: 'fr-tile-meds', view: View.HealthRecords,
            icon: <Icons.pill size={22} />, sub: activeMeds.length ? `${activeMeds.length} active` : 'Nothing on record',
        },
        {
            key: 'records', label: 'Records', tint: 'fr-tile-records', view: View.HealthRecords,
            icon: <Icons.records size={22} />, sub: 'View your history',
        },
        {
            key: 'labs', label: 'Labs', tint: 'fr-tile-labs', view: View.HealthRecords,
            icon: <Icons.flask size={22} />, sub: flaggedLabs ? `${flaggedLabs} values flagged` : 'All in range',
        },
    ];

    // 48px ring, r=20.5, stroke-width 4 (§6). Circumference ≈ 129.
    const ringLen = 2 * Math.PI * 20.5;
    const ringOffset = ringLen * (1 - PREP_DONE / PREP_TOTAL);

    return (
        <div className="content-inner fade-up fr-web" style={{ maxWidth: 1280 }}>
            {/* ════ main column ═══════════════════════════════════════════ */}
            <main style={{ minWidth: 0 }}>
                {/* ── greeting: the ONE big thing on this screen ─────────── */}
                <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 24, marginBottom: 30 }}>
                    <div style={{ minWidth: 0 }}>
                        <p className="fr-date">{dateLine}</p>
                        <h1 className="fr-greet">{greeting}, {firstName}</h1>
                    </div>
                    <p className="fr-note">{prepLeft} prep steps left<br />before your next visit</p>
                </div>

                {/* ── the ONE primary object, on heavy glass ─────────────── */}
                <div className="fr-glass fr-hero" style={{ marginBottom: 34, padding: '22px 24px' }}>
                    {docsLoading ? (
                        <p className="fr-meta" style={{ margin: 0 }}>Loading your care team…</p>
                    ) : !nextDoctor ? (
                        <>
                            <div style={{ flex: 1, minWidth: 0 }}>
                                <span className="fr-label" style={{ display: 'block', marginBottom: 5 }}>Next</span>
                                <p className="fr-name">Nothing scheduled</p>
                                <p className="fr-meta">
                                    {docsError ? 'Could not reach the directory right now.' : 'Book a consultation to see it here.'}
                                </p>
                            </div>
                            <button className="fr-btn fr-btn-ink" onClick={() => go(View.FindDoctor)}>
                                <Icons.search size={15} /> Find a doctor
                            </button>
                        </>
                    ) : (
                        <>
                            <span className="fr-avatar" style={{ width: 52, height: 52, fontSize: 16, flexShrink: 0 }}>
                                {initials(nextDoctor.name)}
                            </span>
                            <div style={{ flex: 1, minWidth: 0 }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 5 }}>
                                    <span className="fr-label" style={{ margin: 0 }}>Next</span>
                                    <span className="fr-chip fr-chip-ok">{APPOINTMENT_WHEN}</span>
                                </div>
                                <p className="fr-name">{nextDoctor.name}</p>
                                <p className="fr-meta">
                                    {[nextDoctor.speciality, APPOINTMENT_SLOT].filter(Boolean).join(' · ')}
                                </p>
                            </div>
                            <div style={{ display: 'flex', gap: 9, flexShrink: 0 }}>
                                <button className="fr-btn fr-btn-ink" onClick={() => go(View.FindDoctor)}>
                                    <Icons.video size={15} /> Join video
                                </button>
                                <button className="fr-btn fr-btn-ghost" onClick={() => go(View.FindDoctor)}>
                                    Reschedule
                                </button>
                            </div>
                        </>
                    )}
                </div>

                {/* ── hairline data section: the ONE oversized numeral ───── */}
                <div className="fr-body-grid" style={{ marginBottom: 34 }}>
                    <div>
                        <Label>Body</Label>
                        <div style={{ display: 'flex', alignItems: 'flex-end', gap: 14 }}>
                            <p className="fr-metric">{BODY.bmi}</p>
                            <div style={{ paddingBottom: 5 }}>
                                <p style={{ margin: 0, fontSize: 13, fontWeight: 500, color: 'var(--ink)' }}>BMI</p>
                                <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--ok)' }}>{BODY.band}</p>
                            </div>
                        </div>
                    </div>
                    <div>
                        <div className="fr-track" style={{ marginBottom: 22 }}>
                            <i style={{ left: `${BODY.bmiPct}%` }} />
                        </div>
                        <div className="fr-facts" style={{ gap: 26 }}>
                            <div><p className="k">Age</p><p className="v">{profile.age?.trim() || '—'}</p></div>
                            <div style={{ whiteSpace: 'nowrap' }}><p className="k">Height</p><p className="v">{BODY.height}</p></div>
                            <div style={{ whiteSpace: 'nowrap' }}><p className="k">Weight</p><p className="v">{BODY.weight}</p></div>
                            <div style={{ whiteSpace: 'nowrap' }}><p className="k">Blood pressure</p><p className="v">{BODY.bp}</p></div>
                            <div style={{ whiteSpace: 'nowrap' }}><p className="k">Resting HR</p><p className="v">{BODY.hr}</p></div>
                        </div>
                    </div>
                </div>

                {/* ── service grid ───────────────────────────────────────── */}
                <Label style={{ marginBottom: 16 }}>Go to</Label>
                <div className="fr-tiles" style={{ gap: 12, marginBottom: 40 }}>
                    {tiles.map((s) => (
                        <button key={s.key} className={`fr-tile fr-tile-v ${s.tint}`} onClick={() => go(s.view)}>
                            {s.icon}
                            <span>
                                <span className="tt" style={{ display: 'block' }}>{s.label}</span>
                                <span className="ts" style={{ display: 'block' }}>{s.sub}</span>
                            </span>
                        </button>
                    ))}
                </div>

                {/* ── secondary glass block ──────────────────────────────── */}
                <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: 16 }}>
                    <Label style={{ margin: 0 }}>Prep for your visit</Label>
                    <button
                        onClick={() => go(View.HealthRecords)}
                        style={{ border: 'none', background: 'none', padding: 0, fontSize: 13, fontWeight: 500, color: 'var(--primary)', cursor: 'pointer' }}
                    >
                        All {PREP_TOTAL}
                    </button>
                </div>
                <div className="fr-glass-2 fr-prep" style={{ padding: '22px 24px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 15 }}>
                        <div className="fr-ring">
                            <svg width="48" height="48" viewBox="0 0 48 48">
                                <circle cx="24" cy="24" r="20.5" fill="none" stroke="rgba(29,26,40,.1)" strokeWidth="4" />
                                <circle
                                    cx="24" cy="24" r="20.5" fill="none"
                                    stroke="#8F7BD8" strokeWidth="4" strokeLinecap="round"
                                    strokeDasharray={ringLen} strokeDashoffset={ringOffset}
                                    transform="rotate(-90 24 24)"
                                />
                            </svg>
                            <span>{PREP_DONE}/{PREP_TOTAL}</span>
                        </div>
                        <div style={{ flex: 1, minWidth: 0 }}>
                            <p style={{ margin: 0, fontSize: 15, fontWeight: 500, color: 'var(--ink)' }}>Two steps done</p>
                            <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--ink-2)', lineHeight: 1.45 }}>
                                Finish the rest before your visit.
                            </p>
                        </div>
                    </div>
                    <div className="list">
                        {PREP_OPEN.map((item) => (
                            <div className="fr-todo" key={item.text}>
                                <span className="ck" />
                                <p style={{ margin: 0, flex: 1, fontSize: 15, color: 'var(--ink)' }}>{item.text}</p>
                                <span style={{ fontSize: 12, fontWeight: 500, color: item.warn ? 'var(--warn)' : 'var(--ink-3)' }}>
                                    {item.mark}
                                </span>
                            </div>
                        ))}
                    </div>
                </div>
            </main>

            {/* ════ rail: assistant · meds · labs ═════════════════════════ */}
            <aside style={{ minWidth: 0, display: 'flex', flexDirection: 'column', gap: 28 }}>
                {/* Care Assistant card — the rail's only heavy-glass element. */}
                <div className="fr-float" style={{ borderRadius: 26, padding: 20 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 18 }}>
                        <span className="fr-orb" style={{ width: 34, height: 34 }} />
                        <div style={{ flex: 1, minWidth: 0 }}>
                            <p className="fr-name fr-name-sm">Care Assistant</p>
                            <p style={{ margin: '2px 0 0', fontSize: 12, color: 'var(--ink-3)' }}>Not a diagnosis · clinician reviewed</p>
                        </div>
                    </div>
                    <div className="fr-bubble-ai" style={{ marginBottom: 14 }}>
                        <p>
                            {flaggedLabs > 0
                                ? `Your latest labs came back with ${flaggedLabs} flagged value${flaggedLabs === 1 ? '' : 's'}. Want me to walk through them before your visit?`
                                : 'Ask me about symptoms, your medications or lab results — or let me prep you for your next visit.'}
                        </p>
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 16 }}>
                        <button className="fr-suggest" onClick={() => go(View.MedChat)}>Explain my lab results</button>
                        <button className="fr-suggest" onClick={() => go(View.MedChat)}>Prep me for my next visit</button>
                    </div>
                    <button className="fr-pill-inline" onClick={() => go(View.MedChat)} title="Ask the care assistant">
                        <span className="fr-pill-qs">
                            {PILL_QUESTIONS.map((q, i) => (
                                <p key={q} style={{ animationDelay: `${i * 3.5}s` }}>{q}</p>
                            ))}
                        </span>
                        <span className="fr-pill-go"><Icons.arrow size={16} /></span>
                    </button>
                </div>

                {/* Today's meds — bare rows on the canvas, hairline separated. */}
                <div>
                    <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: 16 }}>
                        <Label style={{ margin: 0 }}>Today's meds</Label>
                        <button
                            onClick={() => go(View.HealthRecords)}
                            style={{ border: 'none', background: 'none', padding: 0, fontSize: 13, fontWeight: 500, color: 'var(--primary)', cursor: 'pointer' }}
                        >
                            All
                        </button>
                    </div>
                    {railMeds.length === 0 ? (
                        <p className="fr-meta" style={{ margin: 0 }}>No medications on record.</p>
                    ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                            {railMeds.map((m) => (
                                <div className="fr-li" key={m.id}>
                                    {/* ponytail: no dose-schedule data yet — active reads as due
                                        (dashed), inactive as completed (check). */}
                                    {m.active === false ? (
                                        <span className="fr-ck done"><Icons.check size={12} /></span>
                                    ) : (
                                        <span className="fr-ck" />
                                    )}
                                    <div style={{ flex: 1, minWidth: 0 }}>
                                        <p className="li-t">{[m.name, m.dosage].filter(Boolean).join(' ')}</p>
                                        <p className="li-s">{[m.frequency, m.prescribedBy].filter(Boolean).join(' · ') || (m.active === false ? 'Completed' : 'Active')}</p>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>

                {/* Latest labs — accent bar is the only colour (4px, §6). */}
                <div>
                    <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: 16 }}>
                        <Label style={{ margin: 0 }}>Latest labs</Label>
                        <button
                            onClick={() => go(View.HealthRecords)}
                            style={{ border: 'none', background: 'none', padding: 0, fontSize: 13, fontWeight: 500, color: 'var(--primary)', cursor: 'pointer' }}
                        >
                            View panel
                        </button>
                    </div>
                    {railLabs.length === 0 ? (
                        <p className="fr-meta" style={{ margin: 0 }}>No lab results yet.</p>
                    ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                            {railLabs.map((l) => (
                                <div className="fr-li" key={l.id}>
                                    <span
                                        className="fr-lab-bar"
                                        style={{ background: l.abnormal ? 'var(--alert)' : 'rgba(78,156,127,.6)' }}
                                    />
                                    <div style={{ flex: 1, minWidth: 0 }}>
                                        <p className="li-t">{l.testName}</p>
                                        <p className="li-s">{l.referenceRange ? `Ref ${l.referenceRange}` : (l.unit || '')}</p>
                                    </div>
                                    <p className="li-v">{l.value ?? '—'}</p>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            </aside>
        </div>
    );
};
