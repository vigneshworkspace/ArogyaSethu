import React, { useEffect, useState } from 'react';
import { Icons } from '../ui/Icons';
import { useToast } from '../ui/primitives';
import { Pill } from '../ConsultationCard';
import {
    listInventory,
    createInventoryItem,
    updateInventoryItem,
    deleteInventoryItem,
    ApiInventoryItem,
    InventoryWritePayload,
    ApiError,
} from '../../services/api';
import '../styles/roles.css';

type FormShape = {
    id?: number;
    name: string;
    brand: string;
    category: string;
    quantity: number;
    price: string;
    gstPercent: string;
    lowStockThreshold: number;
};

const emptyForm: FormShape = { name: '', brand: '', category: '', quantity: 0, price: '0', gstPercent: '0', lowStockThreshold: 0 };

const Field: React.FC<{ label: string; name: string; value: string | number; onChange: (e: React.ChangeEvent<HTMLInputElement>) => void; type?: string; step?: string; required?: boolean }> = ({ label, name, value, onChange, type = 'text', step, required }) => (
    <label style={{ display: 'block' }}>
        <span style={{ fontFamily: 'var(--mono)', fontSize: 10.5, fontWeight: 500, letterSpacing: '.1em', textTransform: 'uppercase', color: 'var(--ink-4)', display: 'block', marginBottom: 8 }}>{label}</span>
        <input name={name} type={type} step={step} value={value} onChange={onChange} required={required} style={{ width: '100%', height: 44, border: '1px solid var(--border)', background: 'rgba(255,255,255,.03)', borderRadius: 10, padding: '0 14px', fontFamily: 'inherit', fontSize: 14, color: 'var(--ink)' }} />
    </label>
);

const InventoryModal: React.FC<{ item: FormShape | null; isOpen: boolean; onClose: () => void; onSave: (f: FormShape) => void; t?: any }> = ({ item, isOpen, onClose, onSave, t }) => {
    const tt = t?.inventoryPage ?? {};
    const [formData, setFormData] = useState<FormShape>(emptyForm);
    useEffect(() => { setFormData(item ? { ...item } : emptyForm); }, [item]);
    if (!isOpen) return null;

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const { name, value } = e.target;
        const numeric = name === 'quantity' || name === 'lowStockThreshold';
        setFormData((prev) => ({ ...prev, [name]: numeric ? parseInt(value) || 0 : value }));
    };
    const handleSubmit = (e: React.FormEvent) => { e.preventDefault(); onSave(formData); };
    const isNew = !formData.id;

    return (
        <div onClick={onClose} style={{ position: 'fixed', inset: 0, background: 'rgba(5,7,12,.72)', backdropFilter: 'blur(6px)', display: 'grid', placeItems: 'center', zIndex: 100, padding: 20 }}>
            <form onClick={(e) => e.stopPropagation()} onSubmit={handleSubmit} className="card" style={{ width: '100%', maxWidth: 520, background: 'var(--panel-2)', borderColor: 'var(--border-2)', boxShadow: 'var(--shadow-lg)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '20px 24px', borderBottom: '1px solid var(--border)' }}>
                    <span className="ph-icon"><Icons.pill size={18} /></span>
                    <h3 style={{ margin: 0, fontSize: 17, fontWeight: 600 }}>{isNew ? tt.modalAddTitle ?? 'Add New Inventory Item' : tt.modalEditTitle ?? 'Edit Inventory Item'}</h3>
                    <button type="button" className="icon-act" style={{ marginLeft: 'auto' }} onClick={onClose}><Icons.trash size={15} /></button>
                </div>
                <div style={{ padding: 24, display: 'flex', flexDirection: 'column', gap: 16, maxHeight: '60vh', overflowY: 'auto' }}>
                    <Field label={tt.formName ?? 'Medication Name'} name="name" value={formData.name} onChange={handleChange} required />
                    <Field label={tt.formBrand ?? 'Brand'} name="brand" value={formData.brand} onChange={handleChange} required />
                    <Field label={tt.formCategory ?? 'Category'} name="category" value={formData.category} onChange={handleChange} required />
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
                        <Field label={tt.formQuantity ?? 'Quantity'} name="quantity" type="number" value={formData.quantity} onChange={handleChange} required />
                        <Field label={tt.formPrice ?? 'Price (₹)'} name="price" type="text" value={formData.price} onChange={handleChange} required />
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
                        <Field label="GST %" name="gstPercent" type="text" value={formData.gstPercent} onChange={handleChange} />
                        <Field label={tt.formLowStock ?? 'Low Stock Threshold'} name="lowStockThreshold" type="number" value={formData.lowStockThreshold} onChange={handleChange} required />
                    </div>
                </div>
                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, padding: '16px 24px', borderTop: '1px solid var(--border)' }}>
                    <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>{tt.formCancel ?? 'Cancel'}</button>
                    <button type="submit" className="btn btn-primary btn-sm"><Icons.check size={15} />{tt.formSave ?? 'Save'}</button>
                </div>
            </form>
        </div>
    );
};

export const Inventory: React.FC<{ t?: any }> = ({ t }) => {
    const tt = t?.inventoryPage ?? {};
    const toast = useToast();
    const [items, setItems] = useState<ApiInventoryItem[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(false);
    const [searchTerm, setSearchTerm] = useState('');
    const [debounced, setDebounced] = useState('');
    const [reloadKey, setReloadKey] = useState(0);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [currentItem, setCurrentItem] = useState<FormShape | null>(null);

    useEffect(() => {
        const id = setTimeout(() => setDebounced(searchTerm.trim()), 300);
        return () => clearTimeout(id);
    }, [searchTerm]);

    const refetch = () => setReloadKey((k) => k + 1);

    useEffect(() => {
        const ctrl = new AbortController();
        setLoading(true);
        setError(false);
        listInventory(debounced || undefined)
            .then((res) => { if (!ctrl.signal.aborted) { setItems(res.results ?? []); setLoading(false); } })
            .catch(() => { if (!ctrl.signal.aborted) { setError(true); setLoading(false); } });
        return () => ctrl.abort();
    }, [debounced, reloadKey]);

    const openModal = (item: ApiInventoryItem | null) => {
        setCurrentItem(item ? { id: item.id, name: item.name, brand: item.brand, category: item.category, quantity: item.quantity, price: item.price, gstPercent: item.gstPercent, lowStockThreshold: item.lowStockThreshold } : null);
        setIsModalOpen(true);
    };
    const closeModal = () => { setIsModalOpen(false); setCurrentItem(null); };

    const save = async (f: FormShape) => {
        const payload: InventoryWritePayload = {
            name: f.name, brand: f.brand, category: f.category,
            quantity: f.quantity, price: f.price, gstPercent: f.gstPercent, lowStockThreshold: f.lowStockThreshold,
        };
        try {
            if (f.id) { await updateInventoryItem(f.id, payload); toast(`Updated ${f.name}`); }
            else { await createInventoryItem(payload); toast(`Added ${f.name}`); }
            closeModal();
            refetch();
        } catch (e) {
            const detail = e instanceof ApiError ? (e.body?.detail || `Error ${e.status}`) : 'Save failed';
            toast(String(detail));
        }
    };

    const remove = async (item: ApiInventoryItem) => {
        try {
            await deleteInventoryItem(item.id);
            toast(`Removed ${item.name}`);
            refetch();
        } catch (e) {
            const msg = e instanceof ApiError && e.status >= 400
                ? 'Item is referenced by past bills and cannot be deleted'
                : 'Delete failed';
            toast(msg);
            refetch();
        }
    };

    const lowCount = items.filter((i) => i.isLowStock).length;

    return (
        <div className="content-inner fade-up">
            <InventoryModal item={currentItem} isOpen={isModalOpen} onClose={closeModal} onSave={save} t={t} />

            <div className="toolbar">
                <div className="page-head" style={{ marginBottom: 0 }}>
                    <div className="eyebrow">Pharmacy</div>
                    <h1 className="page-title">{tt.title ?? 'Pharmacy Inventory'}</h1>
                    <p className="page-sub">{tt.subtitle ?? 'Manage your medication stock.'}</p>
                </div>
                <button className="btn btn-primary" onClick={() => openModal(null)}><Icons.pill size={16} />{tt.addNew ?? 'Add New Item'}</button>
            </div>

            <div className="search-panel">
                <div className="field">
                    <Icons.search size={18} />
                    <input type="text" placeholder={tt.searchPlaceholder ?? 'Search by name, brand, or category...'} value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} />
                </div>
            </div>

            <div className="section-head">
                <h3>{tt.title ?? 'Inventory'}</h3>
                <span className="count">{items.length}</span>
                {lowCount > 0 && <Pill tone="warn" label={`${lowCount} low`} />}
            </div>

            <div className="card panel" style={{ padding: '20px 22px' }}>
                {loading ? (
                    <div className="empty-block"><div>Loading…</div></div>
                ) : error ? (
                    <div className="empty-block" style={{ display: 'flex', gap: 12, alignItems: 'center', justifyContent: 'center' }}>
                        <Icons.alert size={20} /> Couldn’t load inventory.
                        <button className="btn btn-soft btn-sm" onClick={refetch}>Retry</button>
                    </div>
                ) : items.length > 0 ? (
                    <div style={{ overflowX: 'auto' }}>
                        <table className="tbl" style={{ minWidth: 760 }}>
                            <thead>
                                <tr>
                                    <th>{tt.headerName ?? 'Name'}</th>
                                    <th>{tt.headerBrand ?? 'Brand'}</th>
                                    <th>{tt.headerCategory ?? 'Category'}</th>
                                    <th className="num">{tt.headerQuantity ?? 'Quantity'}</th>
                                    <th className="num">{tt.headerPrice ?? 'Price'}</th>
                                    <th>{tt.headerStatus ?? 'Status'}</th>
                                    <th className="num">{tt.headerActions ?? 'Actions'}</th>
                                </tr>
                            </thead>
                            <tbody>
                                {items.map((item) => {
                                    const isLow = item.isLowStock;
                                    const pct = Math.min(100, Math.round((item.quantity / Math.max(1, item.lowStockThreshold * 2)) * 100));
                                    return (
                                        <tr key={item.id} className={isLow ? 'low' : ''}>
                                            <td className="td-name">{item.name}</td>
                                            <td>{item.brand}</td>
                                            <td><span className="cat-tag">{item.category}</span></td>
                                            <td className="td-num">
                                                <span className="qty-meter">
                                                    <span className={`qty-bar ${isLow ? 'low' : ''}`}><i style={{ width: `${pct}%` }} /></span>
                                                    {item.quantity}
                                                </span>
                                            </td>
                                            <td className="td-price">₹{item.price}</td>
                                            <td><Pill tone={isLow ? 'warn' : 'ok'} label={isLow ? tt.statusLow ?? 'Low Stock' : tt.statusInStock ?? 'In Stock'} /></td>
                                            <td className="td-actions">
                                                <span style={{ display: 'inline-flex', gap: 8 }}>
                                                    <button className="icon-act" onClick={() => openModal(item)} aria-label="Edit"><Icons.doc size={15} /></button>
                                                    <button className="icon-act danger" onClick={() => remove(item)} aria-label="Delete"><Icons.trash size={15} /></button>
                                                </span>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                ) : (
                    <div className="empty-block">
                        <span className="eb-ico"><Icons.pill size={28} /></span>
                        <div>{tt.noItemsFound ?? 'No items found.'}</div>
                    </div>
                )}
            </div>
        </div>
    );
};

export default Inventory;
