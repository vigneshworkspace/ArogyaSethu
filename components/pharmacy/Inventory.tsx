import React, { useState } from 'react';
import { mockInventory } from '../../data/mockData';
import { InventoryItem } from '../../types';
import { Icons } from '../ui/Icons';
import { useToast } from '../ui/primitives';
import { Pill } from '../ConsultationCard';
import '../styles/roles.css';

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
    <span
      style={{
        fontFamily: 'var(--mono)',
        fontSize: 10.5,
        fontWeight: 500,
        letterSpacing: '.1em',
        textTransform: 'uppercase',
        color: 'var(--ink-4)',
        display: 'block',
        marginBottom: 8,
      }}
    >
      {label}
    </span>
    <input
      name={name}
      type={type}
      step={step}
      value={value}
      onChange={onChange}
      required={required}
      style={{
        width: '100%',
        height: 44,
        border: '1px solid var(--border)',
        background: 'rgba(255,255,255,.03)',
        borderRadius: 10,
        padding: '0 14px',
        fontFamily: 'inherit',
        fontSize: 14,
        color: 'var(--ink)',
      }}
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
        background: 'rgba(5,7,12,.72)',
        backdropFilter: 'blur(6px)',
        display: 'grid',
        placeItems: 'center',
        zIndex: 100,
        padding: 20,
      }}
    >
      <form
        onClick={(e) => e.stopPropagation()}
        onSubmit={handleSubmit}
        className="card"
        style={{ width: '100%', maxWidth: 520, background: 'var(--panel-2)', borderColor: 'var(--border-2)', boxShadow: 'var(--shadow-lg)' }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '20px 24px', borderBottom: '1px solid var(--border)' }}>
          <span className="ph-icon"><Icons.pill size={18} /></span>
          <h3 style={{ margin: 0, fontSize: 17, fontWeight: 600 }}>
            {isNew ? tt.modalAddTitle ?? 'Add New Inventory Item' : tt.modalEditTitle ?? 'Edit Inventory Item'}
          </h3>
          <button type="button" className="icon-act" style={{ marginLeft: 'auto' }} onClick={onClose}>
            <Icons.trash size={15} />
          </button>
        </div>
        <div style={{ padding: 24, display: 'flex', flexDirection: 'column', gap: 16, maxHeight: '60vh', overflowY: 'auto' }}>
          <Field label={tt.formName ?? 'Medication Name'} name="name" value={formData.name || ''} onChange={handleChange} required />
          <Field label={tt.formBrand ?? 'Brand'} name="brand" value={formData.brand || ''} onChange={handleChange} required />
          <Field label={tt.formCategory ?? 'Category'} name="category" value={formData.category || ''} onChange={handleChange} required />
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
            <Field label={tt.formQuantity ?? 'Quantity'} name="quantity" type="number" value={formData.quantity ?? 0} onChange={handleChange} required />
            <Field label={tt.formPrice ?? 'Price'} name="price" type="number" step="0.01" value={formData.price ?? 0} onChange={handleChange} required />
          </div>
          <Field label={tt.formLowStock ?? 'Low Stock Threshold'} name="lowStockThreshold" type="number" value={formData.lowStockThreshold ?? 0} onChange={handleChange} required />
        </div>
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, padding: '16px 24px', borderTop: '1px solid var(--border)' }}>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>
            {tt.formCancel ?? 'Cancel'}
          </button>
          <button type="submit" className="btn btn-primary btn-sm">
            <Icons.check size={15} />
            {tt.formSave ?? 'Save'}
          </button>
        </div>
      </form>
    </div>
  );
};

export const Inventory: React.FC<{ t?: any }> = ({ t }) => {
  const tt = t?.inventoryPage ?? {};
  const toast = useToast();
  const [inventoryList, setInventoryList] = useState<InventoryItem[]>(mockInventory);
  const [searchTerm, setSearchTerm] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [currentItem, setCurrentItem] = useState<Partial<InventoryItem> | null>(null);

  const handleOpenModal = (item: InventoryItem | null) => {
    setCurrentItem(item ? { ...item } : {});
    setIsModalOpen(true);
  };

  const handleCloseModal = () => {
    setIsModalOpen(false);
    setCurrentItem(null);
  };

  const handleSaveItem = (item: InventoryItem) => {
    if (item.id) {
      setInventoryList((prev) => prev.map((i) => (i.id === item.id ? item : i)));
      toast(`Updated ${item.name}`);
    } else {
      const newItem = { ...item, id: `med${Date.now()}` };
      setInventoryList((prev) => [newItem, ...prev]);
      toast(`Added ${item.name}`);
    }
    handleCloseModal();
  };

  const handleDeleteItem = (item: InventoryItem) => {
    setInventoryList((prev) => prev.filter((i) => i.id !== item.id));
    toast(`Removed ${item.name}`);
  };

  const filtered = inventoryList.filter(
    (item) =>
      item.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      item.brand.toLowerCase().includes(searchTerm.toLowerCase()) ||
      item.category.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const lowCount = filtered.filter((i) => i.quantity <= i.lowStockThreshold).length;

  return (
    <div className="content-inner fade-up">
      <InventoryModal item={currentItem} isOpen={isModalOpen} onClose={handleCloseModal} onSave={handleSaveItem} t={t} />

      <div className="toolbar">
        <div className="page-head" style={{ marginBottom: 0 }}>
          <div className="eyebrow">Pharmacy</div>
          <h1 className="page-title">{tt.title ?? 'Pharmacy Inventory'}</h1>
          <p className="page-sub">{tt.subtitle ?? 'Manage your medication stock.'}</p>
        </div>
        <button className="btn btn-primary" onClick={() => handleOpenModal(null)}>
          <Icons.pill size={16} />
          {tt.addNew ?? 'Add New Item'}
        </button>
      </div>

      <div className="search-panel">
        <div className="field">
          <Icons.search size={18} />
          <input
            type="text"
            placeholder={tt.searchPlaceholder ?? 'Search by name, brand, or category...'}
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>
      </div>

      <div className="section-head">
        <h3>{tt.title ?? 'Inventory'}</h3>
        <span className="count">{filtered.length}</span>
        {lowCount > 0 && <Pill tone="warn" label={`${lowCount} low`} />}
      </div>

      <div className="card panel" style={{ padding: '20px 22px' }}>
        {filtered.length > 0 ? (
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
                {filtered.map((item) => {
                  const isLow = item.quantity <= item.lowStockThreshold;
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
                      <td className="td-price">₹{item.price.toFixed(2)}</td>
                      <td>
                        <Pill tone={isLow ? 'warn' : 'ok'} label={isLow ? tt.statusLow ?? 'Low Stock' : tt.statusInStock ?? 'In Stock'} />
                      </td>
                      <td className="td-actions">
                        <span style={{ display: 'inline-flex', gap: 8 }}>
                          <button className="icon-act" onClick={() => handleOpenModal(item)} aria-label="Edit">
                            <Icons.doc size={15} />
                          </button>
                          <button className="icon-act danger" onClick={() => handleDeleteItem(item)} aria-label="Delete">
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
