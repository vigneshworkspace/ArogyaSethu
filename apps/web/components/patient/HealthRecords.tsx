import React, { useEffect, useState } from 'react';
import { Icons } from '../ui/Icons';
import { useToast } from '../ui/primitives';
import { apiFetch } from '../../services/api';

interface HealthRecordsProps {
    t?: any;
}

// Backend rows (camelCase on the wire via djangorestframework-camel-case).
// Field lists mirror backend/clinical/serializers.py — the server scopes every
// list to the signed-in patient, so no client-side filtering is needed.
interface HealthRecordRow {
    id: number | string;
    patient?: number | string | null;
    visitDate?: string | null;
    visitType?: string;
    provider?: string;
    diagnosis?: string;
    summary?: string;
}
interface MedicationRow {
    id: number | string;
    patient?: number | string | null;
    name: string;
    dosage?: string;
    frequency?: string;
    prescribedBy?: string;
    active?: boolean;
}
interface AllergyRow {
    id: number | string;
    patient?: number | string | null;
    allergen: string;
    reaction?: string;
    severity?: string;
}
interface LabResultRow {
    id: number | string;
    patient?: number | string | null;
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

// "2024-07-20" -> "Jul 20, 2024" (falls back to the raw string when unparsable).
const fmtDate = (iso?: string | null): string => {
    if (!iso) return '';
    const d = new Date(iso);
    return Number.isNaN(d.getTime())
        ? String(iso)
        : d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
};

export const HealthRecords: React.FC<HealthRecordsProps> = () => {
    const toast = useToast();
    const [visits, setVisits] = useState<HealthRecordRow[]>([]);
    const [medications, setMedications] = useState<MedicationRow[]>([]);
    const [allergies, setAllergies] = useState<AllergyRow[]>([]);
    const [labs, setLabs] = useState<LabResultRow[]>([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        let cancelled = false;
        setLoading(true);
        // Each section loads independently; a failed fetch simply leaves that
        // section on its friendly empty state instead of breaking the page.
        const load = <T,>(path: string, set: React.Dispatch<React.SetStateAction<T[]>>) =>
            apiFetch(path)
                .then((data) => {
                    if (!cancelled) set(unwrap<T>(data));
                })
                .catch(() => {
                    /* keep the empty state */
                });
        Promise.all([
            load<HealthRecordRow>('/health-records/', setVisits),
            load<MedicationRow>('/medications/', setMedications),
            load<AllergyRow>('/allergies/', setAllergies),
            load<LabResultRow>('/lab-results/', setLabs),
        ]).finally(() => {
            if (!cancelled) setLoading(false);
        });
        return () => {
            cancelled = true;
        };
    }, []);

    const activeMedCount = medications.filter((m) => m.active !== false).length;

    // ── Display-only derivations for the metric block (no data flow change) ──
    // Marker position = share of prescriptions still active, clamped so the
    // 11px dot never hangs off either end of the 3px track.
    const activeShare = medications.length > 0 ? Math.round((activeMedCount / medications.length) * 100) : 0;
    const markerPct = Math.min(96, Math.max(4, activeShare));
    const abnormalLabs = labs.filter((l) => l.abnormal).length;
    const lastVisit = (() => {
        const stamps = visits.map((v) => v.visitDate).filter((d): d is string => Boolean(d));
        if (stamps.length === 0) return '—';
        return fmtDate(stamps.reduce((a, b) => (new Date(a) > new Date(b) ? a : b)));
    })();

    const dash = (n: number) => (loading ? '—' : String(n));

    return (
        <div className="content-inner fade-up">
            <div className="page-head">
                <div className="eyebrow">Medical history</div>
                <h1 className="page-title">My Health Records</h1>
                <p className="page-sub">A comprehensive overview of your medical history.</p>
            </div>

            {/* ── The one oversized element: a metric block on hairlines, never a card ── */}
            <section>
                <p className="fr-label">Care summary</p>
                <div style={{ display: 'flex', alignItems: 'flex-end', gap: 16 }}>
                    <p className="fr-metric">{loading ? '—' : activeMedCount}</p>
                    <p style={{ margin: '0 0 7px', fontSize: 13, lineHeight: 1.35, color: 'var(--ink-2)' }}>
                        active<br />medications
                    </p>
                </div>
                <div className="fr-track" style={{ marginTop: 24 }}><i style={{ left: `${markerPct}%` }} /></div>
                <div className="fr-facts" style={{ marginTop: 18 }}>
                    <div><p className="k">Visits</p><p className="v">{dash(visits.length)}</p></div>
                    <div><p className="k">Allergies</p><p className="v">{dash(allergies.length)}</p></div>
                    <div><p className="k">Flagged labs</p><p className="v">{dash(abnormalLabs)}</p></div>
                    <div><p className="k">Last visit</p><p className="v">{loading ? '—' : lastVisit}</p></div>
                </div>
                <hr className="fr-rule" style={{ marginTop: 24 }} />
            </section>

            {/* ── Primary list block — earns glass ── */}
            <section style={{ marginTop: 46 }}>
                <p className="fr-label">Medications</p>
                <div className="fr-glass" style={{ padding: '10px 20px' }}>
                    {loading ? (
                        <p className="fr-meta" style={{ margin: '12px 0' }}>Loading medications…</p>
                    ) : medications.length === 0 ? (
                        <p className="fr-meta" style={{ margin: '12px 0' }}>No medications on record.</p>
                    ) : (
                        medications.map((m) => (
                            <div className="med-row" key={m.id}>
                                <div>
                                    <div className="mn">{[m.name, m.dosage].filter(Boolean).join(' ')}</div>
                                    <div className="md">{[m.frequency, m.prescribedBy].filter(Boolean).join(' · ')}</div>
                                </div>
                                <span
                                    className={`fr-chip ${m.active === false ? 'fr-chip-mute' : 'fr-chip-ok'}`}
                                    style={{ marginLeft: 'auto' }}
                                >
                                    {m.active === false ? 'Inactive' : 'Active'}
                                </span>
                            </div>
                        ))
                    )}
                </div>
            </section>

            {/* ── Hairline data section: bare on the background ── */}
            <section style={{ marginTop: 34 }}>
                <p className="fr-label">Recent visits &amp; consultations</p>
                {loading ? (
                    <p className="fr-meta" style={{ margin: 0 }}>Loading visits…</p>
                ) : visits.length === 0 ? (
                    <p className="fr-meta" style={{ margin: 0 }}>No visits recorded yet.</p>
                ) : (
                    visits.map((v) => (
                        <div className="visit" key={v.id}>
                            <div className="vdate">{fmtDate(v.visitDate)}</div>
                            <div className="vbody">
                                <div className="vt">{[v.visitType, v.provider].filter(Boolean).join(' · ')}</div>
                                <div className="vd">{[v.diagnosis, v.summary].filter(Boolean).join(' — ')}</div>
                            </div>
                        </div>
                    ))
                )}
            </section>

            <section style={{ marginTop: 34 }}>
                <p className="fr-label">Allergies</p>
                {loading ? (
                    <p className="fr-meta" style={{ margin: 0 }}>Loading allergies…</p>
                ) : allergies.length === 0 ? (
                    <p className="fr-meta" style={{ margin: 0 }}>No known allergies.</p>
                ) : (
                    <div className="allergy-tags">
                        {allergies.map((a) => (
                            <span className="allergy-tag" key={a.id}>
                                {a.allergen}{a.severity ? ` · ${a.severity}` : ''}
                            </span>
                        ))}
                    </div>
                )}
            </section>

            {/* ── Closing secondary glass block ── */}
            <section style={{ marginTop: 46 }}>
                <p className="fr-label">Lab results</p>
                <div className="fr-glass-2" style={{ padding: '10px 20px 20px' }}>
                    {loading ? (
                        <p className="fr-meta" style={{ margin: '12px 0' }}>Loading lab results…</p>
                    ) : labs.length === 0 ? (
                        <p className="fr-meta" style={{ margin: '12px 0' }}>No lab results yet.</p>
                    ) : (
                        labs.map((l) => (
                            <div className="lab-row" key={l.id}>
                                <div className="ln">{l.testName}</div>
                                {l.abnormal ? <span className="fr-chip fr-chip-warn">Out of range</span> : null}
                                <div style={{ textAlign: 'right' }}>
                                    <span style={{ fontSize: 16, fontWeight: 500, color: 'var(--ink)' }}>{l.value}</span>{' '}
                                    <span className="lu">{l.unit}</span>
                                    <div className="lu">
                                        {fmtDate(l.resultDate)}
                                        {l.referenceRange ? ` · Ref ${l.referenceRange}` : ''}
                                    </div>
                                </div>
                            </div>
                        ))
                    )}
                    <button className="fr-btn fr-btn-ink" style={{ marginTop: 18 }} onClick={() => toast('Downloading full report…')}>
                        <Icons.doc size={16} /> Download full report
                    </button>
                </div>
            </section>
        </div>
    );
};
