import React, { useEffect, useState } from 'react';
import { InventoryItem } from '../../types';
import { Icons } from '../ui/Icons';
import { useToast } from '../ui/primitives';
import { apiFetch } from '../../services/api';
import '../styles/roles.css';

// Wired to Django /api/inventory/ (approved-pharmacy writes, doctor reads).

interface InventoryRow {
    id: number | string;
    name: string;
    brand?: string;
    category?: string;
    quantity?: number;
    price?: string | number; // DRF Decimal serializes as string
    lowStockThreshold?: number;
}

const unwrapRows = (data: unknown): InventoryRow[] => {
    if (Array.isArray(data)) return data as InventoryRow[];
    if (data && typeof data === 'object' && Array.isArray((data as any).results)) return (data as any).results;
    return [];
};

const toItem = (r: InventoryRow): InventoryItem => ({
    id: String(r.id),
    name: r.name,
    brand: r.brand ?? '',
    category: r.category ?? '',
    quantity: r.quantity ?? 0,
    price: Number(r.price ?? 0),
    lowStockThreshold: r.lowStockThreshold ?? 0,
});

// Hairline row separator (design.md §3 — list rows).
const ROW = '1px solid rgba(29,26,40,.07)';

const TH: React.CSSProperties = {
  textAlign: 'left',
  fontFamily: 'var(--font)',
  fontSize: 11.5,
  fontWeight: 400,
  letterSpacing: '.11em',
  textTransform: 'uppercase',
  color: '#8E8AA0',
  padding: '0 16px 14px 0',
  borderBottom: ROW,
  whiteSpace: 'nowrap',
};

const td = (first: boolean): React.CSSProperties => ({
  padding: '15px 16px 15px 0',
  borderTop: first ? 'none' : ROW,
  verticalAlign: 'middle',
});

const Field: React.FC<{
  label: string;
  name: string;
  value: string | number;
  onChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  type?: string;
  step?: string;
  required?: boolean;
}> = ({ label, name, value, onChange, type = 'text', step, required }) => (
  <label style={{ display: 'block' }}>
    <span className="fr-label" style={{ display: 'block', marginBottom: 9 }}>{label}</span>
    <input
      name={name}
      type={type}
      step={step}
      value={value}
      onChange={onChange}
      required={required}
      className="fr-field"
    />
  </label>
);

const InventoryModal: React.FC<{
  item: Partial<InventoryItem> | null;
  isOpen: boolean;
  onClose: () => void;
  onSave: (item: InventoryItem) => void;
  t?: any;
}> = ({ item, isOpen, onClose, onSave, t }) => {
  const tt = t?.inventoryPage ?? {};
  const [formData, setFormData] = useState<Partial<InventoryItem>>({});

  React.useEffect(() => {
    setFormData(item ? { ...item } : {});
  }, [item]);

  if (!isOpen) return null;

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    const numeric = name === 'price' || name === 'quantity' || name === 'lowStockThreshold';
    setFormData((prev) => ({ ...prev, [name]: numeric ? parseFloat(value) || 0 : value }));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave(formData as InventoryItem);
  };

  const isNew = !formData.id;

  return (
    <div
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(237,237,241,.72)',
        backdropFilter: 'blur(10px)',
        WebkitBackdropFilter: 'blur(10px)',
        display: 'grid',
        placeItems: 'center',
        zIndex: 100,
        padding: 20,
      }}
    >
      <form
        onClick={(e) => e.stopPropagation()}
        onSubmit={handleSubmit}
        className="fr-glass"
        style={{ width: '100%', maxWidth: 520, padding: 0 }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '20px 20px 18px', borderBottom: '1px solid var(--hairline)' }}>
          <p className="fr-name" style={{ flex: 1, minWidth: 0 }}>
            {isNew ? tt.modalAddTitle ?? 'Add New Inventory Item' : tt.modalEditTitle ?? 'Edit Inventory Item'}
          </p>
          <button type="button" className="fr-icon-btn" onClick={onClose} aria-label={tt.formCancel ?? 'Cancel'}>
            <Icons.plus size={17} style={{ transform: 'rotate(45deg)' }} />
          </button>
        </div>
        <div style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 16, maxHeight: '60vh', overflowY: 'auto' }}>
          <Field label={tt.formName ?? 'Medication Name'} name="name" value={formData.name || ''} onChange={handleChange} required />
          <Field label={tt.formBrand ?? 'Brand'} name="brand" value={formData.brand || ''} onChange={handleChange} required />
          <Field label={tt.formCategory ?? 'Category'} name="category" value={formData.category || ''} onChange={handleChange} required />
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
            <Field label={tt.formQuantity ?? 'Quantity'} name="quantity" type="number" value={formData.quantity ?? 0} onChange={handleChange} required />
            <Field label={tt.formPrice ?? 'Price'} name="price" type="number" step="0.01" value={formData.price ?? 0} onChange={handleChange} required />
          </div>
          <Field label={tt.formLowStock ?? 'Low Stock Threshold'} name="lowStockThreshold" type="number" value={formData.lowStockThreshold ?? 0} onChange={handleChange} required />
        </div>
        <div style={{ padding: '18px 20px 20px', borderTop: '1px solid var(--hairline)' }}>
          <div className="fr-btn-row">
            <button type="button" className="fr-btn fr-btn-ghost" onClick={onClose}>
              {tt.formCancel ?? 'Cancel'}
            </button>
            <button type="submit" className="fr-btn fr-btn-ink">
              <Icons.check size={15} />
              {tt.formSave ?? 'Save'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};

export const Inventory: React.FC<{ t?: any }> = ({ t }) => {
  const tt = t?.inventoryPage ?? {};
  const toast = useToast();
  const [inventoryList, setInventoryList] = useState<InventoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [currentItem, setCurrentItem] = useState<Partial<InventoryItem> | null>(null);

  useEffect(() => {
    let cancelled = false;
    apiFetch('/inventory/')
      .then((data) => { if (!cancelled) setInventoryList(unwrapRows(data).map(toItem)); })
      .catch(() => { if (!cancelled) toast('Could not load inventory.'); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, []);

  const handleOpenModal = (item: InventoryItem | null) => {
    setCurrentItem(item ? { ...item } : {});
    setIsModalOpen(true);
  };

  const handleCloseModal = () => {
    setIsModalOpen(false);
    setCurrentItem(null);
  };

  const handleSaveItem = async (item: InventoryItem) => {
    const body = {
      name: item.name,
      brand: item.brand,
      category: item.category,
      quantity: item.quantity,
      price: item.price,
      lowStockThreshold: item.lowStockThreshold,
    };
    try {
      if (item.id) {
        const saved = toItem(await apiFetch<InventoryRow>(`/inventory/${item.id}/`, { method: 'PUT', body }));
        setInventoryList((prev) => prev.map((i) => (i.id === saved.id ? saved : i)));
        toast(`Updated ${saved.name}`);
      } else {
        const saved = toItem(await apiFetch<InventoryRow>('/inventory/', { method: 'POST', body }));
        setInventoryList((prev) => [saved, ...prev]);
        toast(`Added ${saved.name}`);
      }
      handleCloseModal();
    } catch {
      toast('Save failed — only an approved pharmacy can edit stock.');
    }
  };

  const handleDeleteItem = async (item: InventoryItem) => {
    try {
      await apiFetch(`/inventory/${item.id}/`, { method: 'DELETE' });
      setInventoryList((prev) => prev.filter((i) => i.id !== item.id));
      toast(`Removed ${item.name}`);
    } catch {
      toast('Delete failed — only an approved pharmacy can edit stock.');
    }
  };

  const filtered = inventoryList.filter(
    (item) =>
      item.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      item.brand.toLowerCase().includes(searchTerm.toLowerCase()) ||
      item.category.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const lowCount = filtered.filter((i) => i.quantity <= i.lowStockThreshold).length;
  const stockValue = filtered.reduce((sum, i) => sum + i.price * i.quantity, 0);

  return (
    <div className="content-inner fade-up">
      <InventoryModal item={currentItem} isOpen={isModalOpen} onClose={handleCloseModal} onSave={handleSaveItem} t={t} />

      {/* ---- the one oversized element: the 40px greeting ---- */}
      <div style={{ display: 'flex', alignItems: 'flex-end', gap: 20, flexWrap: 'wrap' }}>
        <div style={{ flex: 1, minWidth: 260 }}>
          <p className="fr-label" style={{ marginBottom: 13 }}>Pharmacy</p>
          <h1 className="fr-greet">{tt.title ?? 'Pharmacy Inventory'}</h1>
          <p className="fr-body" style={{ marginTop: 13, color: 'var(--ink-2)' }}>
            {tt.subtitle ?? 'Manage your medication stock.'}
          </p>
        </div>
        <button className="fr-btn fr-btn-ink" onClick={() => handleOpenModal(null)}>
          <Icons.plus size={16} />
          {tt.addNew ?? 'Add New Item'}
        </button>
      </div>

      {/* ---- search field (light glass) ---- */}
      <div className="fr-search" style={{ marginTop: 34, maxWidth: 520 }}>
        <Icons.search size={17} />
        <input
          type="text"
          placeholder={tt.searchPlaceholder ?? 'Search by name, brand, or category...'}
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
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

      {/* ---- hairline data section ---- */}
      <section style={{ marginTop: 34 }}>
        <p className="fr-label">Stock at a glance</p>
        <div className="fr-facts">
          <div>
            <p className="k">Items</p>
            <p className="v">{loading ? '—' : filtered.length}</p>
          </div>
          <div>
            <p className="k">{tt.statusLow ?? 'Low Stock'}</p>
            <p className="v">{loading ? '—' : lowCount}</p>
          </div>
          <div>
            <p className="k">Stock value</p>
            <p className="v">{loading ? '—' : `₹${Math.round(stockValue).toLocaleString('en-IN')}`}</p>
          </div>
        </div>
        <hr className="fr-rule" style={{ marginTop: 18 }} />
      </section>

      {/* ---- low stock: a 4px alert bar on glass, never a red panel ---- */}
      {!loading && lowCount > 0 && (
        <div className="fr-safety" style={{ marginTop: 34 }}>
          <span className="bar" />
          <p>
            {lowCount} {lowCount === 1 ? 'medicine is' : 'medicines are'} at or below the reorder threshold. Restock
            before the shelf runs dry.
          </p>
        </div>
      )}

      {/* ---- the table: bare on the background, hairline rows ---- */}
      <section style={{ marginTop: 34 }}>
        {loading ? (
          <p className="fr-meta" style={{ margin: 0 }}>Loading inventory…</p>
        ) : filtered.length > 0 ? (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', minWidth: 720, borderCollapse: 'collapse' }}>
              <thead>
                <tr>
                  <th style={TH}>{tt.headerName ?? 'Name'}</th>
                  <th style={{ ...TH, textAlign: 'right' }}>{tt.headerQuantity ?? 'Quantity'}</th>
                  <th style={{ ...TH, textAlign: 'right' }}>{tt.headerPrice ?? 'Price'}</th>
                  <th style={TH}>{tt.headerStatus ?? 'Status'}</th>
                  <th style={{ ...TH, textAlign: 'right', paddingRight: 0 }}>{tt.headerActions ?? 'Actions'}</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((item, idx) => {
                  const isLow = item.quantity <= item.lowStockThreshold;
                  return (
                    <tr key={item.id}>
                      <td style={td(idx === 0)}>
                        <p className="fr-name fr-name-sm">{item.name}</p>
                        <p className="fr-meta" style={{ fontSize: 12.5 }}>
                          {[item.brand, item.category].filter(Boolean).join(' · ')}
                        </p>
                      </td>
                      <td style={{ ...td(idx === 0), textAlign: 'right' }}>
                        <p style={{ margin: 0, fontSize: 16, fontWeight: 500, color: 'var(--ink)' }}>{item.quantity}</p>
                        <p className="fr-meta" style={{ fontSize: 12 }}>of {item.lowStockThreshold} min</p>
                      </td>
                      <td style={{ ...td(idx === 0), textAlign: 'right', fontSize: 16, fontWeight: 500 }}>
                        ₹{item.price.toFixed(2)}
                      </td>
                      <td style={td(idx === 0)}>
                        <span className={`fr-chip ${isLow ? 'fr-chip-warn' : 'fr-chip-ok'}`}>
                          {isLow ? tt.statusLow ?? 'Low Stock' : tt.statusInStock ?? 'In Stock'}
                        </span>
                      </td>
                      <td style={{ ...td(idx === 0), paddingRight: 0 }}>
                        <span style={{ display: 'flex', gap: 9, justifyContent: 'flex-end' }}>
                          <button className="fr-icon-btn" onClick={() => handleOpenModal(item)} aria-label="Edit">
                            <Icons.doc size={15} />
                          </button>
                          <button className="fr-icon-btn" onClick={() => handleDeleteItem(item)} aria-label="Delete">
                            <Icons.trash size={15} />
                          </button>
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="fr-meta" style={{ margin: 0 }}>{tt.noItemsFound ?? 'No items found.'}</p>
        )}
      </section>
    </div>
  );
};

export default Inventory;
