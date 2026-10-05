import React, { useState } from 'react';
import { Icons } from '../ui/Icons';
import { useToast } from '../ui/primitives';
import { apiFetch } from '../../services/api';
import { BodyModel3D } from './pain/BodyModel3D';
import { markerColorForLevel, PAIN_LABELS, toDoctorPayload, type PainPoint } from './pain/painShared';

// Patient 3D Pain Locator: rotate the body, pick a severity, tap where it
// hurts (multiple points allowed), then send. Only the compact coordinate
// payload goes to the doctor (POST /api/pain-reports/) — never the 3D model.

// Frosted Care: the 3D body is this screen's hero, so the canvas sits on a
// glass panel over the pearl canvas (BodyModel3D clears to transparent) and
// nothing else on the page is oversized. markerColorForLevel still drives the
// on-body marker colour, but on screen it only ever appears as a 10px dot —
// the selected severity itself reads as ink, per design.md §3.
const HAIRLINE_ROW = '1px solid rgba(29, 26, 40, .07)';

export const PainLocator: React.FC<{ t?: any }> = () => {
    const toast = useToast();
    const [level, setLevel] = useState(3);
    const [points, setPoints] = useState<PainPoint[]>([]);
    const [note, setNote] = useState('');
    const [sending, setSending] = useState(false);
    const [sent, setSent] = useState(false);

    const addPoint = (p: PainPoint) => { setPoints(ps => [...ps, p]); setSent(false); };
    const removePoint = (id: string) => setPoints(ps => ps.filter(p => p.id !== id));

    const submit = async () => {
        if (points.length === 0 || sending) return;
        setSending(true);
        try {
            await apiFetch('/pain-reports/', {
                method: 'POST',
                body: { points: toDoctorPayload(points), note },
            });
            setSent(true);
            toast('Pain report sent to your doctor.');
        } catch {
            toast('Could not send the report. Please try again.');
        } finally {
            setSending(false);
        }
    };

    return (
        <div className="content-inner fade-up">
            <div className="page-head">
                <div className="eyebrow">Tell us where it hurts</div>
                <h1 className="page-title">Pain Locator</h1>
                <p className="page-sub">Rotate the body, choose how strong the pain is, then tap the exact spot. Tap a marker to remove it.</p>
            </div>

            <div className="bento">
                {/* 3D canvas — glass panel, pearl canvas and ambient orbs showing through */}
                <div className="b8 fr-glass" style={{ padding: 0, borderRadius: 26, overflow: 'hidden' }}>
                    <div style={{ height: 520, minHeight: 480 }}>
                        <BodyModel3D level={level} points={points} onAddPoint={addPoint} onRemovePoint={removePoint} />
                    </div>
                </div>

                {/* Controls */}
                <div className="b4 fr-glass" style={{ borderRadius: 26 }}>
                    <p className="fr-label">Pain level</p>
                    <div style={{ display: 'flex', gap: 7 }}>
                        {[1, 2, 3, 4, 5].map(n => {
                            const on = level === n;
                            return (
                                <button
                                    key={n}
                                    onClick={() => setLevel(n)}
                                    aria-pressed={on}
                                    style={{
                                        flex: 1,
                                        minWidth: 0,
                                        height: 48,
                                        borderRadius: 14,
                                        cursor: 'pointer',
                                        display: 'flex',
                                        flexDirection: 'column',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        gap: 5,
                                        fontFamily: 'inherit',
                                        fontSize: 15,
                                        fontWeight: 500,
                                        border: on ? '1px solid #1D1A28' : '1px solid rgba(255, 255, 255, .75)',
                                        background: on ? 'var(--ink)' : 'rgba(255, 255, 255, .46)',
                                        backdropFilter: on ? undefined : 'blur(18px) saturate(180%)',
                                        WebkitBackdropFilter: on ? undefined : 'blur(18px) saturate(180%)',
                                        color: on ? '#fff' : 'var(--ink-2)',
                                        transition: 'background .14s',
                                    }}
                                >
                                    <span style={{ width: 10, height: 10, borderRadius: '50%', background: markerColorForLevel(n), flexShrink: 0 }} />
                                    {n}
                                </button>
                            );
                        })}
                    </div>
                    <div style={{ display: 'flex', alignItems: 'baseline', gap: 12, marginTop: 16, paddingTop: 14, borderTop: HAIRLINE_ROW }}>
                        <span style={{ fontSize: 15, color: 'var(--ink)' }}>{PAIN_LABELS[level - 1]}</span>
                        <span style={{ marginLeft: 'auto', fontSize: 12.5, color: 'var(--ink-2)' }}>Level {level} of 5</span>
                    </div>

                    <div style={{ marginTop: 34 }}>
                        <p className="fr-label">Marked spots ({points.length})</p>
                        <div style={{ maxHeight: 196, overflowY: 'auto' }}>
                            {points.length === 0 && (
                                <p style={{ margin: 0, fontSize: 13, color: 'var(--ink-2)' }}>Tap the body to add a spot.</p>
                            )}
                            {points.map((p, i) => (
                                <div
                                    key={p.id}
                                    style={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: 11,
                                        paddingRight: 0,
                                        borderTop: i === 0 ? 'none' : HAIRLINE_ROW,
                                    }}
                                >
                                    <span style={{ width: 10, height: 10, borderRadius: '50%', background: markerColorForLevel(p.level), flexShrink: 0 }} />
                                    <span style={{ fontSize: 15, color: 'var(--ink)', flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.region}</span>
                                    <span style={{ fontSize: 12.5, color: 'var(--ink-2)', whiteSpace: 'nowrap' }}>{p.levelLabel}</span>
                                    <button
                                        onClick={() => removePoint(p.id)}
                                        title="Remove"
                                        aria-label={`Remove ${p.region}`}
                                        style={{
                                            width: 44, height: 44, flexShrink: 0, marginRight: -10,
                                            border: 'none', background: 'none', borderRadius: '50%',
                                            cursor: 'pointer', color: 'var(--ink-3)',
                                            display: 'flex', alignItems: 'center', justifyContent: 'center',
                                        }}
                                    >
                                        <Icons.trash size={15} />
                                    </button>
                                </div>
                            ))}
                        </div>
                    </div>

                    <div style={{ marginTop: 34 }}>
                        <p className="fr-label">Note for the doctor</p>
                        <textarea
                            className="fr-field"
                            placeholder="Anything else the doctor should know? (optional)"
                            value={note}
                            onChange={(e) => setNote(e.target.value)}
                            rows={3}
                            style={{ resize: 'vertical' }}
                        />
                    </div>

                    <button
                        className="fr-btn fr-btn-ink"
                        style={{ width: '100%', marginTop: 18 }}
                        disabled={points.length === 0 || sending}
                        onClick={submit}
                    >
                        {sending ? 'Sending…' : sent ? (<><Icons.check size={15} /> Sent — send again</>) : 'Send to my doctor'}
                    </button>

                    <div className="fr-safety" style={{ marginTop: 16 }}>
                        <span className="bar" />
                        <p>Only the marked coordinates are shared — never images or the 3D model.</p>
                    </div>
                </div>
            </div>
        </div>
    );
};
