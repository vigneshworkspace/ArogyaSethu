import React, { useEffect, useMemo, useState } from 'react';
import { apiFetch } from '../services/api';
import { Icons } from './ui/Icons';
import { Avatar } from './ui/primitives';
import './styles/roles.css';

// Doctor global search over live backend data: the doctor's patient roster
// (/patients/ — RBAC'd to consulted patients), their consultations, and the
// pharmacy inventory (doctors have read access for prescribing). Fetched once
// on mount, filtered client-side as you type.

type Scope = 'all' | 'patients' | 'consultations' | 'inventory';

interface PatientRow { id: number | string; name: string; mrn: string; location: string; }
interface ConsultationRow { id: number | string; title: string; patientName: string; date: string; complaint: string; }
interface InventoryRow { id: number | string; name: string; brand: string; category: string; quantity: number; }

const unwrap = <T,>(data: unknown): T[] => {
  if (Array.isArray(data)) return data as T[];
  if (data && typeof data === 'object' && Array.isArray((data as any).results)) return (data as any).results;
  return [];
};

// A result row: hairline separator above every row but the first in its group.
const rowStyle = (i: number): React.CSSProperties => ({
  display: 'flex',
  alignItems: 'center',
  gap: 14,
  padding: '14px 0',
  borderTop: i ? '1px solid rgba(29,26,40,.07)' : undefined,
});

export const Search: React.FC<{ t?: any }> = ({ t }) => {
  const tt = t?.searchPage ?? {};
  const [query, setQuery] = useState('');
  const [scope, setScope] = useState<Scope>('all');
  const [patients, setPatients] = useState<PatientRow[]>([]);
  const [consultations, setConsultations] = useState<ConsultationRow[]>([]);
  const [inventory, setInventory] = useState<InventoryRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    // Partial failures degrade gracefully — a section that fails just stays empty.
    Promise.allSettled([
      apiFetch('/patients/'),
      apiFetch('/consultations/'),
      apiFetch('/inventory/'),
    ]).then(([p, c, i]) => {
      if (cancelled) return;
      if (p.status === 'fulfilled') setPatients(unwrap<PatientRow>(p.value));
      if (c.status === 'fulfilled') setConsultations(unwrap<ConsultationRow>(c.value));
      if (i.status === 'fulfilled') setInventory(unwrap<InventoryRow>(i.value));
      setLoading(false);
    });
    return () => { cancelled = true; };
  }, []);

  const q = query.trim().toLowerCase();

  const results = useMemo(() => {
    if (!q) return { patients: [], consultations: [], inventory: [] };
    return {
      patients:
        scope === 'all' || scope === 'patients'
          ? patients.filter(
              (p) => (p.name ?? '').toLowerCase().includes(q) || (p.mrn ?? '').toLowerCase().includes(q) || (p.location ?? '').toLowerCase().includes(q)
            )
          : [],
      consultations:
        scope === 'all' || scope === 'consultations'
          ? consultations.filter(
              (c) => (c.title ?? '').toLowerCase().includes(q) || (c.patientName ?? '').toLowerCase().includes(q) || (c.complaint ?? '').toLowerCase().includes(q)
            )
          : [],
      inventory:
        scope === 'all' || scope === 'inventory'
          ? inventory.filter(
              (i) => (i.name ?? '').toLowerCase().includes(q) || (i.brand ?? '').toLowerCase().includes(q) || (i.category ?? '').toLowerCase().includes(q)
            )
          : [],
    };
  }, [q, scope, patients, consultations, inventory]);

  const total = results.patients.length + results.consultations.length + results.inventory.length;

  const chips: { label: string; value: Scope }[] = [
    { label: 'All', value: 'all' },
    { label: t?.sidebar?.patients ?? 'Patients', value: 'patients' },
    { label: t?.sidebar?.consultations ?? 'Consultations', value: 'consultations' },
    { label: t?.sidebar?.inventory ?? 'Inventory', value: 'inventory' },
  ];

  // Three of the four service tints — never more than four on a screen.
  const scopes = [
    { ico: <Icons.user size={20} />, t: t?.sidebar?.patients ?? 'Patients', d: 'Search the roster by name, MRN, or city.', tint: 'fr-tile-doctors' },
    { ico: <Icons.stethoscope size={20} />, t: t?.sidebar?.consultations ?? 'Consultations', d: 'Find visits by title, complaint, or patient.', tint: 'fr-tile-labs' },
    { ico: <Icons.pill size={20} />, t: t?.sidebar?.inventory ?? 'Inventory', d: 'Look up medications, brands, and categories.', tint: 'fr-tile-meds' },
  ];

  const groupLabel = (label: string, count: number) => (
    <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, marginBottom: 16 }}>
      <p className="fr-label" style={{ margin: 0 }}>{label}</p>
      <span style={{ fontSize: 12, color: '#8E8AA0' }}>{count}</span>
    </div>
  );

  return (
    <div className="content-inner fade-up">
      <header>
        <p className="fr-label" style={{ marginBottom: 10 }}>Command</p>
        {/* the one oversized element on this screen */}
        <h1 className="fr-greet">{tt.title ?? 'Global Search'}</h1>
        <p className="fr-meta" style={{ marginTop: 12 }}>
          {tt.subtitle ?? 'Search for patients, reports, or consultations.'}
        </p>
      </header>

      {/* glass 1/2 — the search field, plus one ink action */}
      <form
        onSubmit={(e) => e.preventDefault()}
        style={{ display: 'flex', gap: 9, marginTop: 34, alignItems: 'center', flexWrap: 'wrap' }}
      >
        <div style={{ position: 'relative', flex: 1, minWidth: 240 }}>
          <span
            style={{
              position: 'absolute',
              left: 20,
              top: '50%',
              transform: 'translateY(-50%)',
              display: 'flex',
              color: '#8E8AA0',
              pointerEvents: 'none',
            }}
          >
            <Icons.search size={18} />
          </span>
          <input
            className="fr-field"
            style={{ height: 50, borderRadius: 999, padding: '0 20px 0 50px', fontSize: 15 }}
            type="text"
            placeholder={tt.searchPlaceholder ?? 'Enter your search query...'}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            autoFocus
          />
        </div>
        <button type="submit" className="btn btn-primary" style={{ height: 50 }}>
          <Icons.search size={16} />
          {t?.search ?? 'Search'}
        </button>
      </form>

      <div className="filters" style={{ marginTop: 18, marginBottom: 0 }}>
        {chips.map((c) => (
          <button
            key={c.value}
            className={`chip ${scope === c.value ? 'active' : ''}`}
            style={{ minHeight: 44 }}
            onClick={() => setScope(c.value)}
          >
            {c.label}
          </button>
        ))}
      </div>

      {!q ? (
        /* Idle state: bare on the canvas — the tinted tiles carry it, no glass box. */
        <section style={{ marginTop: 46 }}>
          <h2 className="fr-name">{tt.emptyTitle ?? 'Search the system'}</h2>
          <p className="fr-meta" style={{ maxWidth: 460 }}>
            {tt.emptySubtitle ?? 'Find information quickly by entering keywords.'}
          </p>
          <div className="fr-tiles" style={{ marginTop: 22 }}>
            {scopes.map((s) => (
              <div
                key={s.t}
                className={`fr-tile ${s.tint}`}
                style={{ cursor: 'default', flexDirection: 'column', alignItems: 'flex-start', gap: 9 }}
              >
                <span style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  {s.ico}
                  {s.t}
                </span>
                <span style={{ fontSize: 12.5, fontWeight: 400, lineHeight: 1.5, opacity: 0.86 }}>{s.d}</span>
              </div>
            ))}
          </div>
        </section>
      ) : loading ? (
        <p style={{ margin: '34px 0 0', display: 'flex', alignItems: 'center', gap: 10, fontSize: 15, color: '#7C7890' }}>
          <Icons.clock size={16} /> Loading data…
        </p>
      ) : total === 0 ? (
        <p style={{ margin: '34px 0 0', display: 'flex', alignItems: 'center', gap: 10, fontSize: 15, color: '#7C7890' }}>
          <Icons.search size={16} /> No results for &ldquo;{query}&rdquo;.
        </p>
      ) : (
        /* glass 2/2 — one primary list block holding every result group */
        <div className="fr-glass" style={{ marginTop: 34 }}>
          {results.patients.length > 0 && (
            <div>
              {groupLabel(t?.sidebar?.patients ?? 'Patients', results.patients.length)}
              {results.patients.map((p, i) => (
                <div key={p.id} style={rowStyle(i)}>
                  <Avatar name={p.name || 'Patient'} size={42} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <h3 className="fr-name fr-name-sm">{p.name}</h3>
                    <p className="fr-meta">
                      {p.mrn} · {p.location}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}

          {results.consultations.length > 0 && (
            <div style={{ marginTop: results.patients.length > 0 ? 30 : 0 }}>
              {results.patients.length > 0 && <hr className="fr-rule" style={{ marginBottom: 26 }} />}
              {groupLabel(t?.sidebar?.consultations ?? 'Consultations', results.consultations.length)}
              {results.consultations.map((c, i) => (
                <div key={c.id} style={rowStyle(i)}>
                  <Avatar name={c.patientName || c.title || 'Patient'} size={42} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <h3 className="fr-name fr-name-sm">{c.title}</h3>
                    <p className="fr-meta">
                      {c.patientName} · {c.date}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}

          {results.inventory.length > 0 && (
            <div style={{ marginTop: results.patients.length > 0 || results.consultations.length > 0 ? 30 : 0 }}>
              {(results.patients.length > 0 || results.consultations.length > 0) && (
                <hr className="fr-rule" style={{ marginBottom: 26 }} />
              )}
              {groupLabel(t?.sidebar?.inventory ?? 'Inventory', results.inventory.length)}
              {results.inventory.map((i, idx) => (
                <div key={i.id} style={rowStyle(idx)}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <h3 className="fr-name fr-name-sm">{i.name}</h3>
                    <p className="fr-meta" style={{ display: 'flex', alignItems: 'center', gap: 9, flexWrap: 'wrap' }}>
                      {i.brand}
                      <span className="fr-chip fr-chip-mute">{i.category}</span>
                    </p>
                  </div>
                  <span style={{ fontSize: 16, fontWeight: 500, color: '#1D1A28', flexShrink: 0 }}>
                    {i.quantity} units
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default Search;
