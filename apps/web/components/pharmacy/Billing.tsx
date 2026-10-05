import React, { useEffect, useMemo, useState } from 'react';
import { Icons } from '../ui/Icons';
import { useToast } from '../ui/primitives';
import { apiFetch, ApiError } from '../../services/api';
import '../styles/roles.css';

// Pharmacy POS billing (POST /api/sales/). The server prices every line and
// decrements stock atomically; the client just builds the cart.

interface InvRow {
    id: number;
    name: string;
    brand?: string;
    quantity: number;
    price: string | number;
    isLowStock?: boolean;
}

interface CartLine {
    item: InvRow;
    qty: number;
}

interface SaleReceipt {
    id: number;
    customerName: string;
    items: Array<{ name: string; quantity: number; unitPrice: string | number; lineTotal: string | number }>;
    subtotal: string | number;
    gstPercent: string | number;
    total: string | number;
    createdAt: string;
}

const unwrap = <T,>(data: unknown): T[] => {
    if (Array.isArray(data)) return data as T[];
    if (data && typeof data === 'object' && Array.isArray((data as any).results)) return (data as any).results;
    return [];
};

const inr = (v: string | number) => `₹${Number(v).toFixed(2)}`;

// Hairline row separator (design.md §3 — list rows).
const ROW = '1px solid rgba(29,26,40,.07)';

// Every currency figure except the one hero numeral stays 16px/500.
const MONEY: React.CSSProperties = { fontSize: 16, fontWeight: 500, color: 'var(--ink)' };

export const Billing: React.FC<{ t?: any }> = () => {
    const toast = useToast();
    const [inventory, setInventory] = useState<InvRow[]>([]);
    const [search, setSearch] = useState('');
    const [cart, setCart] = useState<CartLine[]>([]);
    const [customer, setCustomer] = useState('');
    const [gst, setGst] = useState('12');
    const [saving, setSaving] = useState(false);
    const [receipt, setReceipt] = useState<SaleReceipt | null>(null);

    const loadInventory = () => {
        apiFetch('/inventory/')
            .then((data) => setInventory(unwrap<InvRow>(data)))
            .catch(() => toast('Could not load inventory.'));
    };
    useEffect(loadInventory, []);

    const q = search.trim().toLowerCase();
    const results = useMemo(
        () => (q === '' ? [] : inventory.filter(i => (i.name + (i.brand ?? '')).toLowerCase().includes(q)).slice(0, 6)),
        [inventory, q],
    );

    const addToCart = (item: InvRow) => {
        setCart((prev) => {
            const existing = prev.find(l => l.item.id === item.id);
            if (existing) return prev.map(l => (l.item.id === item.id ? { ...l, qty: l.qty + 1 } : l));
            return [...prev, { item, qty: 1 }];
        });
        setSearch('');
    };

    const setQty = (id: number, qty: number) =>
        setCart(prev => prev.map(l => (l.item.id === id ? { ...l, qty: Math.max(1, qty) } : l)));
    const removeLine = (id: number) => setCart(prev => prev.filter(l => l.item.id !== id));

    const subtotal = cart.reduce((s, l) => s + Number(l.item.price) * l.qty, 0);
    const gstPct = Number(gst) || 0;
    const total = subtotal * (1 + gstPct / 100);

    const completeSale = async () => {
        if (cart.length === 0 || saving) return;
        setSaving(true);
        try {
            const sale = await apiFetch<SaleReceipt>('/sales/', {
                method: 'POST',
                body: {
                    customerName: customer,
                    gstPercent: gstPct,
                    items: cart.map(l => ({ inventoryItem: l.item.id, quantity: l.qty })),
                },
            });
            setReceipt(sale);
            setCart([]);
            setCustomer('');
            loadInventory(); // stock changed server-side
            toast(`Sale #${sale.id} completed.`);
        } catch (e) {
            const detail = e instanceof ApiError && ((e.data as any)?.detail || JSON.stringify(e.data));
            toast(detail || 'Sale failed — approved pharmacy only.');
        } finally {
            setSaving(false);
        }
    };

    // The hero figure follows the receipt once a sale is rung up.
    const heroTotal = receipt ? Number(receipt.total) : total;
    const heroSubtotal = receipt ? Number(receipt.subtotal) : subtotal;
    const heroGstPct = receipt ? Number(receipt.gstPercent) : gstPct;
    const heroUnits = receipt
        ? receipt.items.reduce((s, i) => s + Number(i.quantity), 0)
        : cart.reduce((s, l) => s + l.qty, 0);

    return (
        <div className="content-inner fade-up">
            <p className="fr-label" style={{ marginBottom: 13 }}>Pharmacy</p>
            <p className="fr-name">Billing</p>
            <p className="fr-body" style={{ marginTop: 11, color: 'var(--ink-2)' }}>
                Ring up a sale — stock is priced and decremented server-side.
            </p>

            {/* ---- the one oversized element: the 64px bill total ---- */}
            <section style={{ marginTop: 46 }}>
                <p className="fr-label">{receipt ? `Sale #${receipt.id} · paid` : 'Bill total'}</p>
                <div style={{ display: 'flex', alignItems: 'flex-end', gap: 18 }}>
                    <div style={{ display: 'flex', alignItems: 'flex-start', gap: 5 }}>
                        <span style={{ fontFamily: 'var(--font)', fontSize: 24, fontWeight: 500, color: 'var(--ink)', marginTop: 5 }}>₹</span>
                        <p className="fr-metric">{heroTotal.toFixed(2)}</p>
                    </div>
                    <p style={{ margin: '0 0 5px', fontSize: 13, lineHeight: 1.45, color: '#7C7890', maxWidth: 170 }}>
                        {heroUnits} {heroUnits === 1 ? 'unit' : 'units'} in the bill<br />including {heroGstPct}% GST
                    </p>
                </div>
                <div className="fr-facts" style={{ marginTop: 22 }}>
                    <div>
                        <p className="k">Lines</p>
                        <p className="v">{receipt ? receipt.items.length : cart.length}</p>
                    </div>
                    <div>
                        <p className="k">Subtotal</p>
                        <p className="v">{inr(heroSubtotal)}</p>
                    </div>
                    <div>
                        <p className="k">GST</p>
                        <p className="v">{inr(heroTotal - heroSubtotal)}</p>
                    </div>
                </div>
                <hr className="fr-rule" style={{ marginTop: 18 }} />
            </section>

            <div
                style={{
                    marginTop: 46,
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit,minmax(320px,1fr))',
                    gap: 34,
                    alignItems: 'start',
                }}
            >
                {/* ---- the primary object, on glass ---- */}
                <section className="fr-glass">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16 }}>
                        <p className="fr-label" style={{ marginBottom: 0, flex: 1 }}>The bill</p>
                        <span className="fr-chip fr-chip-mute">{cart.length} {cart.length === 1 ? 'line' : 'lines'}</span>
                    </div>

                    <div style={{ position: 'relative' }}>
                        <div className="fr-search">
                            <Icons.search size={17} />
                            <input
                                placeholder="Search medicines to add…"
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                style={{
                                    flex: 1,
                                    minWidth: 0,
                                    height: 44,
                                    border: 'none',
                                    background: 'transparent',
                                    fontFamily: 'var(--font)',
                                    fontSize: 15,
                                    color: 'var(--ink)',
                                }}
                            />
                        </div>
                        {results.length > 0 && (
                            <div
                                className="fr-float"
                                style={{
                                    position: 'absolute',
                                    top: 'calc(100% + 8px)',
                                    left: 0,
                                    right: 0,
                                    zIndex: 20,
                                    borderRadius: 22,
                                    overflow: 'hidden',
                                }}
                            >
                                {results.map((r, idx) => (
                                    <button
                                        key={r.id}
                                        onClick={() => addToCart(r)}
                                        disabled={r.quantity <= 0}
                                        style={{
                                            display: 'flex',
                                            alignItems: 'center',
                                            gap: 12,
                                            width: '100%',
                                            minHeight: 52,
                                            padding: '11px 18px',
                                            border: 'none',
                                            borderTop: idx === 0 ? 'none' : ROW,
                                            background: 'none',
                                            cursor: r.quantity > 0 ? 'pointer' : 'not-allowed',
                                            textAlign: 'left',
                                            opacity: r.quantity > 0 ? 1 : 0.5,
                                        }}
                                    >
                                        <span style={{ flex: 1, minWidth: 0 }}>
                                            <span className="fr-name fr-name-sm" style={{ display: 'block' }}>{r.name}</span>
                                            <span className="fr-meta" style={{ display: 'block', fontSize: 12.5 }}>{inr(r.price)} each</span>
                                        </span>
                                        <span className={`fr-chip ${r.quantity <= 0 ? 'fr-chip-mute' : r.isLowStock ? 'fr-chip-warn' : 'fr-chip-ok'}`}>
                                            {r.quantity <= 0 ? 'Out' : `${r.quantity} left`}
                                        </span>
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>

                    {cart.length === 0 ? (
                        <p className="fr-meta" style={{ marginTop: 18 }}>Search and add items to start a bill.</p>
                    ) : (
                        <div style={{ marginTop: 18 }}>
                            {cart.map((l, idx) => (
                                <div
                                    key={l.item.id}
                                    style={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: 12,
                                        flexWrap: 'wrap',
                                        padding: '15px 0',
                                        borderTop: idx === 0 ? 'none' : ROW,
                                    }}
                                >
                                    <div style={{ flex: 1, minWidth: 150 }}>
                                        <p className="fr-name fr-name-sm">{l.item.name}</p>
                                        <p className="fr-meta" style={{ fontSize: 12.5 }}>
                                            {inr(l.item.price)} each · {l.item.quantity} in stock
                                        </p>
                                    </div>
                                    <input
                                        type="number" min={1} max={l.item.quantity} value={l.qty}
                                        onChange={(e) => setQty(l.item.id, parseInt(e.target.value, 10) || 1)}
                                        className="fr-field"
                                        style={{ width: 72, padding: '11px 8px', textAlign: 'center' }}
                                    />
                                    <span style={{ ...MONEY, width: 92, textAlign: 'right' }}>
                                        {inr(Number(l.item.price) * l.qty)}
                                    </span>
                                    <button className="fr-icon-btn" onClick={() => removeLine(l.item.id)} aria-label="Remove">
                                        <Icons.trash size={15} />
                                    </button>
                                </div>
                            ))}
                        </div>
                    )}
                </section>

                {/* ---- checkout / receipt: bare, hairline rows ---- */}
                <section>
                    {receipt ? (
                        <>
                            <p className="fr-label">Receipt</p>
                            <p className="fr-meta" style={{ margin: 0 }}>
                                {receipt.customerName || 'Walk-in customer'} · {new Date(receipt.createdAt).toLocaleString()}
                            </p>
                            <div style={{ marginTop: 16 }}>
                                {receipt.items.map((it, i) => (
                                    <div
                                        key={i}
                                        style={{
                                            display: 'flex',
                                            alignItems: 'center',
                                            gap: 14,
                                            padding: '14px 0',
                                            borderTop: i === 0 ? 'none' : ROW,
                                        }}
                                    >
                                        <div style={{ flex: 1, minWidth: 0 }}>
                                            <p className="fr-name fr-name-sm">{it.name}</p>
                                            <p className="fr-meta" style={{ fontSize: 12.5 }}>
                                                {inr(it.unitPrice)} × {it.quantity}
                                            </p>
                                        </div>
                                        <span style={MONEY}>{inr(it.lineTotal)}</span>
                                    </div>
                                ))}
                            </div>
                            <hr className="fr-rule" style={{ marginTop: 18 }} />
                            <div className="fr-btn-row" style={{ marginTop: 18 }}>
                                <button className="fr-btn fr-btn-ghost" onClick={() => window.print()}>
                                    <Icons.doc size={15} /> Print
                                </button>
                                <button className="fr-btn fr-btn-ink" onClick={() => setReceipt(null)}>
                                    New bill
                                </button>
                            </div>
                        </>
                    ) : (
                        <>
                            <p className="fr-label">Checkout</p>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
                                <label style={{ display: 'block' }}>
                                    <span className="fr-label" style={{ display: 'block', marginBottom: 9 }}>
                                        Customer name (optional)
                                    </span>
                                    <input
                                        value={customer}
                                        onChange={(e) => setCustomer(e.target.value)}
                                        placeholder="Walk-in"
                                        className="fr-field"
                                    />
                                </label>
                                <label style={{ display: 'block' }}>
                                    <span className="fr-label" style={{ display: 'block', marginBottom: 9 }}>GST %</span>
                                    <input
                                        type="number" min={0} max={28} value={gst}
                                        onChange={(e) => setGst(e.target.value)}
                                        className="fr-field"
                                    />
                                </label>
                            </div>
                            <hr className="fr-rule" style={{ marginTop: 18 }} />
                            <div style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '15px 0' }}>
                                <p className="fr-body" style={{ flex: 1, color: 'var(--ink-2)' }}>Due now</p>
                                <span style={MONEY}>{inr(total)}</span>
                            </div>
                            <button
                                className="fr-btn fr-btn-ink"
                                style={{ width: '100%', marginTop: 4 }}
                                disabled={cart.length === 0 || saving}
                                onClick={completeSale}
                            >
                                {saving ? 'Completing…' : (<><Icons.check size={15} /> Complete sale</>)}
                            </button>
                        </>
                    )}
                </section>
            </div>
        </div>
    );
};

export default Billing;
