import React, { useEffect, useMemo, useState } from 'react';
import { Icons } from './ui/Icons';
import { useToast } from './ui/primitives';
import { Pill } from './ConsultationCard';
import { apiFetch } from '../services/api';
import { User } from '../types';

// Doctor prescription composer. The medicine picker reads LIVE pharmacy stock
// (GET /api/inventory/ — doctors have read access) so the doctor sees
// in-stock / low / out-of-stock while deciding. Submitting posts to the
// pharmacy queue (POST /api/prescriptions/) linked to the inventory item, so
// filling later decrements stock server-side.

interface InvRow {
    id: number;
    name: string;
    brand?: string;
    category?: string;
    quantity: number;
    lowStockThreshold?: number;
    isLowStock?: boolean;
}

const unwrap = (data: unknown): InvRow[] => {
    if (Array.isArray(data)) return data as InvRow[];
    if (data && typeof data === 'object' && Array.isArray((data as any).results)) return (data as any).results;
    return [];
};

const stockMeta = (item: InvRow): { tone: 'ok' | 'warn' | 'bad'; label: string } => {
    if (item.quantity <= 0) return { tone: 'bad', label: 'Out of stock' };
    if (item.isLowStock) return { tone: 'warn', label: `Low · ${item.quantity} left` };
    return { tone: 'ok', label: `In stock · ${item.quantity}` };
};

// Field label — uppercase 11.5px muted, tight to its control (design.md §4).
const fieldLabel: React.CSSProperties = {
    display: 'block',
    marginBottom: 8,
    fontSize: 11.5,
    letterSpacing: '.11em',
    textTransform: 'uppercase',
    color: '#8E8AA0',
};

export const Prescribe: React.FC<{ t?: any; user?: User | null }> = ({ user }) => {
    const toast = useToast();
    const [inventory, setInventory] = useState<InvRow[]>([]);
    const [loading, setLoading] = useState(true);
    const [search, setSearch] = useState('');
    const [selected, setSelected] = useState<InvRow | null>(null);
    const [patientName, setPatientName] = useState('');
    const [dosage, setDosage] = useState('');
    const [quantity, setQuantity] = useState('1');
    const [instructions, setInstructions] = useState('');
    const [sending, setSending] = useState(false);

    useEffect(() => {
        let cancelled = false;
        apiFetch('/inventory/')
            .then((data) => { if (!cancelled) setInventory(unwrap(data)); })
            .catch(() => { if (!cancelled) toast('Could not load pharmacy stock.'); })
            .finally(() => { if (!cancelled) setLoading(false); });
        return () => { cancelled = true; };
    }, []);

    const q = search.trim().toLowerCase();
    const filtered = useMemo(
        () => inventory.filter(i => q === '' || (i.name + (i.brand ?? '') + (i.category ?? '')).toLowerCase().includes(q)),
        [inventory, q],
    );

    const submit = async () => {
        if (!patientName.trim() || !selected || sending) return;
        setSending(true);
        try {
            await apiFetch('/prescriptions/', {
                method: 'POST',
                body: {
                    patientName: patientName.trim(),
                    doctorName: user?.name ?? '',
                    medication: selected.name,
                    inventoryItem: selected.id,
                    dosage,
                    quantity: Math.max(1, parseInt(quantity, 10) || 1),
                    instructions,
                },
            });
            toast(`Prescription for ${patientName.trim()} sent to the pharmacy queue.`);
            setSelected(null);
            setPatientName('');
            setDosage('');
            setQuantity('1');
            setInstructions('');
        } catch {
            toast('Could not create the prescription — approved providers only.');
        } finally {
            setSending(false);
        }
    };

    return (
        <div className="content-inner fade-up">
            <header>
                <p className="fr-label" style={{ marginBottom: 10 }}>Clinic</p>
                {/* the one oversized element on this screen */}
                <h1 className="fr-greet">Prescribe</h1>
                <p className="fr-meta" style={{ marginTop: 12 }}>
                    Pick from live pharmacy stock — availability shown as you choose.
                </p>
            </header>

            <div className="bento" style={{ marginTop: 46 }}>
                {/* glass 1/2 — the primary list block: the medicine picker */}
                <div className="b7 fr-glass">
                    <p className="fr-label">Pharmacy stock</p>

                    {/* the search field (light glass, the one extra glass level allowed) */}
                    <div className="lv-search" style={{ marginBottom: 18 }}>
                        <Icons.search size={16} />
                        <input placeholder="Search medicines…" value={search} onChange={(e) => setSearch(e.target.value)} />
                    </div>

                    <div style={{ maxHeight: 440, overflowY: 'auto' }}>
                        {loading ? (
                            <p style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 10, fontSize: 15, color: '#7C7890' }}>
                                <Icons.clock size={16} /> Loading stock…
                            </p>
                        ) : filtered.length === 0 ? (
                            <p style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 10, fontSize: 15, color: '#7C7890' }}>
                                <Icons.search size={16} /> No medicines match.
                            </p>
                        ) : filtered.map((item, i) => {
                            const meta = stockMeta(item);
                            const active = selected?.id === item.id;
                            return (
                                <button
                                    key={item.id}
                                    onClick={() => setSelected(item)}
                                    className="fr-todo"
                                    style={{
                                        width: '100%',
                                        minHeight: 52,
                                        padding: '13px 0',
                                        border: 'none',
                                        borderTop: i ? '1px solid rgba(29,26,40,.07)' : undefined,
                                        background: 'transparent',
                                        textAlign: 'left',
                                        cursor: 'pointer',
                                        fontFamily: 'inherit',
                                    }}
                                >
                                    {/* selection marker: dashed ring -> ink disc, the design's own idiom */}
                                    <span className={`ck${active ? ' done' : ''}`}>
                                        {active && <Icons.check size={12} />}
                                    </span>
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
                                            {item.name}
                                        </span>
                                        <span style={{ display: 'block', marginTop: 4, fontSize: 13, color: '#7C7890' }}>
                                            {[item.brand, item.category].filter(Boolean).join(' · ')}
                                        </span>
                                    </span>
                                    <Pill tone={meta.tone} label={meta.label} />
                                </button>
                            );
                        })}
                    </div>
                </div>

                {/* glass 2/2 — the prescription itself */}
                <div className="b5 fr-glass">
                    <p className="fr-label">Prescription</p>

                    <div>
                        <label style={fieldLabel}>Patient name</label>
                        <input
                            className="fr-field"
                            value={patientName}
                            onChange={(e) => setPatientName(e.target.value)}
                            placeholder="e.g. John Doe"
                        />
                    </div>

                    {/* the chosen medicine, closed by a hairline — no nested box */}
                    <div style={{ marginTop: 20 }}>
                        <p className="fr-label" style={{ marginBottom: 8 }}>Selected</p>
                        {selected ? (
                            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                                <span className="fr-name fr-name-sm">{selected.name}</span>
                                <Pill tone={stockMeta(selected).tone} label={stockMeta(selected).label} />
                            </div>
                        ) : (
                            <p style={{ margin: 0, fontSize: 15, color: '#7C7890' }}>Select a medicine from the stock list.</p>
                        )}
                        <hr className="fr-rule" style={{ marginTop: 18 }} />
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, marginTop: 18 }}>
                        <div>
                            <label style={fieldLabel}>Dosage</label>
                            <input
                                className="fr-field"
                                value={dosage}
                                onChange={(e) => setDosage(e.target.value)}
                                placeholder="500mg twice daily"
                            />
                        </div>
                        <div>
                            <label style={fieldLabel}>Quantity</label>
                            <input
                                className="fr-field"
                                type="number"
                                min={1}
                                value={quantity}
                                onChange={(e) => setQuantity(e.target.value)}
                            />
                        </div>
                    </div>

                    <div style={{ marginTop: 18 }}>
                        <label style={fieldLabel}>Instructions</label>
                        <textarea
                            className="fr-field"
                            value={instructions}
                            onChange={(e) => setInstructions(e.target.value)}
                            rows={3}
                            placeholder="After food. Finish the full course."
                            style={{ resize: 'vertical' }}
                        />
                    </div>

                    {/* a caution is a 4px alert bar, never a tinted alarm panel */}
                    {selected && selected.quantity < Math.max(1, parseInt(quantity, 10) || 1) && (
                        <div className="fr-safety" style={{ marginTop: 18 }}>
                            <span className="bar" />
                            <p>Only {selected.quantity} in stock — the pharmacy may not be able to fill this.</p>
                        </div>
                    )}

                    <button
                        className="fr-btn fr-btn-ink"
                        style={{ width: '100%', marginTop: 20 }}
                        disabled={!patientName.trim() || !selected || sending}
                        onClick={submit}
                    >
                        {sending ? 'Sending…' : (<><Icons.send size={15} /> Send to pharmacy queue</>)}
                    </button>
                </div>
            </div>
        </div>
    );
};
