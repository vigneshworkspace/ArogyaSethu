import React, { useEffect, useState } from 'react';
import { Icons } from './ui/Icons';
import { Avatar } from './ui/primitives';
import { apiFetch } from '../services/api';
import { BodyModel3D } from './patient/pain/BodyModel3D';
import { markerColorForLevel, type PainPoint } from './patient/pain/painShared';

// Doctor view of patient-submitted 3D pain reports (GET /api/pain-reports/).
// The submitted coordinates are re-projected onto the same body model — the
// model itself never travelled over the wire.

interface ReportRow {
    id: number;
    patientName: string;
    points: Array<{ id: string; region: string; level: number; levelLabel: string; point: { x: number; y: number; z: number } }>;
    note: string;
    createdAt: string;
}

const unwrap = (data: unknown): ReportRow[] => {
    if (Array.isArray(data)) return data as ReportRow[];
    if (data && typeof data === 'object' && Array.isArray((data as any).results)) return (data as any).results;
    return [];
};

const toPainPoints = (r: ReportRow): PainPoint[] =>
    (r.points ?? []).map((p, i) => ({
        id: p.id ?? `r-${r.id}-${i}`,
        region: p.region,
        level: p.level,
        levelLabel: p.levelLabel,
        point: p.point,
    }));

const stateLine = (icon: React.ReactNode, text: string) => (
    <p style={{ margin: '34px 0 0', display: 'flex', alignItems: 'center', gap: 10, fontSize: 15, color: '#7C7890' }}>
        {icon}
        {text}
    </p>
);

export const PainReports: React.FC<{ t?: any }> = () => {
    const [reports, setReports] = useState<ReportRow[]>([]);
    const [selected, setSelected] = useState<ReportRow | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    useEffect(() => {
        let cancelled = false;
        apiFetch('/pain-reports/')
            .then((data) => {
                if (cancelled) return;
                const rows = unwrap(data);
                setReports(rows);
                setSelected(rows[0] ?? null);
            })
            .catch(() => { if (!cancelled) setError('Could not load pain reports.'); })
            .finally(() => { if (!cancelled) setLoading(false); });
        return () => { cancelled = true; };
    }, []);

    const points = selected ? toPainPoints(selected) : [];
    // Severity never becomes a red fill — it earns the 4px alert bar instead.
    const severe = points.some((p) => p.level >= 4);

    return (
        <div className="content-inner fade-up">
            <header>
                <p className="fr-label" style={{ marginBottom: 10 }}>Patient-reported</p>
                {/* the one oversized element on this screen */}
                <h1 className="fr-greet">Pain Reports</h1>
                <p className="fr-meta" style={{ marginTop: 12 }}>
                    Where your patients say it hurts — pinpointed on the 3D body model.
                </p>
            </header>

            {loading ? (
                stateLine(<Icons.clock size={16} />, 'Loading reports…')
            ) : error ? (
                stateLine(<Icons.alert size={16} />, error)
            ) : reports.length === 0 ? (
                stateLine(<Icons.records size={16} />, 'No pain reports yet.')
            ) : (
                <div className="bento" style={{ marginTop: 46 }}>
                    {/* glass 1/2 — the primary list block, hairline rows inside */}
                    <div className="b4 fr-glass" style={{ maxHeight: 620, overflowY: 'auto' }}>
                        <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, marginBottom: 16 }}>
                            <p className="fr-label" style={{ margin: 0 }}>Reports</p>
                            <span style={{ fontSize: 12, color: '#8E8AA0' }}>{reports.length}</span>
                        </div>

                        {reports.map((r, i) => {
                            const active = selected?.id === r.id;
                            const count = (r.points ?? []).length;
                            return (
                                <button
                                    key={r.id}
                                    onClick={() => setSelected(r)}
                                    style={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: 13,
                                        width: '100%',
                                        minHeight: 44,
                                        padding: '13px 12px',
                                        borderTop: i ? '1px solid rgba(29,26,40,.07)' : undefined,
                                        borderLeft: 'none',
                                        borderRight: 'none',
                                        borderBottom: 'none',
                                        borderRadius: active ? 16 : 0,
                                        background: active ? 'rgba(255,255,255,.62)' : 'transparent',
                                        boxShadow: active ? 'inset 0 1px 0 rgba(255,255,255,.9)' : 'none',
                                        textAlign: 'left',
                                        cursor: 'pointer',
                                        fontFamily: 'inherit',
                                    }}
                                >
                                    <Avatar name={r.patientName || 'Patient'} size={38} />
                                    <span style={{ flex: 1, minWidth: 0 }}>
                                        <span
                                            style={{
                                                display: 'block',
                                                fontFamily: "'League Spartan', sans-serif",
                                                fontWeight: 600,
                                                fontSize: 19,
                                                letterSpacing: '-.02em',
                                                color: '#1D1A28',
                                            }}
                                        >
                                            {r.patientName || 'Patient'}
                                        </span>
                                        <span style={{ display: 'block', marginTop: 4, fontSize: 13, color: '#7C7890' }}>
                                            {count} spot{count === 1 ? '' : 's'} · {new Date(r.createdAt).toLocaleString()}
                                        </span>
                                    </span>
                                </button>
                            );
                        })}
                    </div>

                    {/* glass 2/2 — the primary object: the report on the body model */}
                    <div className="b8 fr-glass" style={{ padding: 0, overflow: 'hidden' }}>
                        {selected ? (
                            <>
                                {/* a pearl stage, never a dark or coloured header */}
                                <div style={{ height: 400, background: 'rgba(255,255,255,.34)' }}>
                                    <BodyModel3D points={points} readOnly />
                                </div>

                                <div style={{ padding: 20 }}>
                                    <p className="fr-label" style={{ marginBottom: 14 }}>Reported spots</p>
                                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                                        {points.map((p) => (
                                            <span
                                                key={p.id}
                                                className="fr-chip fr-chip-mute"
                                                style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}
                                            >
                                                {/* the dot keys the chip to its marker on the model */}
                                                <span
                                                    style={{
                                                        width: 8,
                                                        height: 8,
                                                        borderRadius: '50%',
                                                        background: markerColorForLevel(p.level),
                                                    }}
                                                />
                                                {p.region} · {p.levelLabel}
                                            </span>
                                        ))}
                                    </div>

                                    {severe && (
                                        <div className="fr-safety" style={{ marginTop: 18 }}>
                                            <span className="bar" />
                                            <p>At least one spot was reported at severe level or worse — review promptly.</p>
                                        </div>
                                    )}

                                    {selected.note && (
                                        <>
                                            <hr className="fr-rule" style={{ margin: '20px 0' }} />
                                            <p className="fr-label" style={{ marginBottom: 8 }}>Patient note</p>
                                            <p className="fr-body">{selected.note}</p>
                                        </>
                                    )}
                                </div>
                            </>
                        ) : (
                            <p style={{ margin: 0, padding: 20, display: 'flex', alignItems: 'center', gap: 10, fontSize: 15, color: '#7C7890' }}>
                                <Icons.records size={16} /> Select a report.
                            </p>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
};
