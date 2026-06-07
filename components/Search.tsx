import React, { useMemo, useState } from 'react';
import { mockPatients, mockConsultations, mockInventory } from '../data/mockData';
import { Icons } from './ui/Icons';
import { Avatar } from './ui/primitives';
import './styles/roles.css';

type Scope = 'all' | 'patients' | 'consultations' | 'inventory';

export const Search: React.FC<{ t?: any }> = ({ t }) => {
  const tt = t?.searchPage ?? {};
  const [query, setQuery] = useState('');
  const [scope, setScope] = useState<Scope>('all');

  const q = query.trim().toLowerCase();

  const results = useMemo(() => {
    if (!q) return { patients: [], consultations: [], inventory: [] };
    return {
      patients:
        scope === 'all' || scope === 'patients'
          ? mockPatients.filter(
              (p) => p.name.toLowerCase().includes(q) || p.mrn.toLowerCase().includes(q) || p.location.toLowerCase().includes(q)
            )
          : [],
      consultations:
        scope === 'all' || scope === 'consultations'
          ? mockConsultations.filter(
              (c) => c.title.toLowerCase().includes(q) || c.patientName.toLowerCase().includes(q) || c.complaint.toLowerCase().includes(q)
            )
          : [],
      inventory:
        scope === 'all' || scope === 'inventory'
          ? mockInventory.filter(
              (i) => i.name.toLowerCase().includes(q) || i.brand.toLowerCase().includes(q) || i.category.toLowerCase().includes(q)
            )
          : [],
    };
  }, [q, scope]);

  const total = results.patients.length + results.consultations.length + results.inventory.length;

  const chips: { label: string; value: Scope }[] = [
    { label: 'All', value: 'all' },
    { label: t?.sidebar?.patients ?? 'Patients', value: 'patients' },
    { label: t?.sidebar?.consultations ?? 'Consultations', value: 'consultations' },
    { label: t?.sidebar?.inventory ?? 'Inventory', value: 'inventory' },
  ];

  const scopes = [
    { ico: <Icons.user size={18} />, t: t?.sidebar?.patients ?? 'Patients', d: 'Search the roster by name, MRN, or city.' },
    { ico: <Icons.stethoscope size={18} />, t: t?.sidebar?.consultations ?? 'Consultations', d: 'Find visits by title, complaint, or patient.' },
    { ico: <Icons.pill size={18} />, t: t?.sidebar?.inventory ?? 'Inventory', d: 'Look up medications, brands, and categories.' },
  ];

  return (
    <div className="content-inner fade-up">
      <div className="page-head">
        <div className="eyebrow">Command</div>
        <h1 className="page-title">{tt.title ?? 'Global Search'}</h1>
        <p className="page-sub">{tt.subtitle ?? 'Search for patients, reports, or consultations.'}</p>
      </div>

      <form className="search-panel" onSubmit={(e) => e.preventDefault()}>
        <div className="field">
          <Icons.search size={18} />
          <input
            type="text"
            placeholder={tt.searchPlaceholder ?? 'Enter your search query...'}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            autoFocus
          />
        </div>
        <button type="submit" className="btn btn-primary">
          <Icons.search size={16} />
          {t?.search ?? 'Search'}
        </button>
      </form>

      <div className="filters">
        {chips.map((c) => (
          <button key={c.value} className={`chip ${scope === c.value ? 'active' : ''}`} onClick={() => setScope(c.value)}>
            {c.label}
          </button>
        ))}
      </div>

      {!q ? (
        <div className="card panel">
          <div className="search-empty">
            <span className="se-badge"><Icons.search size={26} /></span>
            <h3>{tt.emptyTitle ?? 'Search the system'}</h3>
            <p>{tt.emptySubtitle ?? 'Find information quickly by entering keywords.'}</p>
            <div className="scope-grid">
              {scopes.map((s) => (
                <div className="scope-card" key={s.t}>
                  <div className="sc-ico">{s.ico}</div>
                  <div className="sc-t">{s.t}</div>
                  <div className="sc-d">{s.d}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : total === 0 ? (
        <div className="card panel">
          <div className="empty-block">
            <span className="eb-ico"><Icons.search size={28} /></span>
            <div>No results for &ldquo;{query}&rdquo;.</div>
          </div>
        </div>
      ) : (
        <>
          {results.patients.length > 0 && (
            <div className="res-group">
              <div className="section-head">
                <h3>{t?.sidebar?.patients ?? 'Patients'}</h3>
                <span className="count">{results.patients.length}</span>
              </div>
              <div className="card panel" style={{ paddingTop: 8, paddingBottom: 8 }}>
                <div className="row-list">
                  {results.patients.map((p) => (
                    <div className="list-row" key={p.id}>
                      <Avatar name={p.name} size={38} />
                      <div className="lr-id">
                        <div className="lr-name">{p.name}</div>
                        <div className="lr-sub">
                          <span className="lr-mono">{p.mrn}</span> · {p.location}
                        </div>
                      </div>
                      <Icons.chevron size={16} />
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {results.consultations.length > 0 && (
            <div className="res-group">
              <div className="section-head">
                <h3>{t?.sidebar?.consultations ?? 'Consultations'}</h3>
                <span className="count">{results.consultations.length}</span>
              </div>
              <div className="card panel" style={{ paddingTop: 8, paddingBottom: 8 }}>
                <div className="row-list">
                  {results.consultations.map((c) => (
                    <div className="list-row" key={c.id}>
                      <span className="stat-ico info" style={{ width: 38, height: 38 }}>
                        <Icons.stethoscope size={16} />
                      </span>
                      <div className="lr-id">
                        <div className="lr-name">{c.title}</div>
                        <div className="lr-sub">
                          {c.patientName} · {c.date}
                        </div>
                      </div>
                      <Icons.chevron size={16} />
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {results.inventory.length > 0 && (
            <div className="res-group">
              <div className="section-head">
                <h3>{t?.sidebar?.inventory ?? 'Inventory'}</h3>
                <span className="count">{results.inventory.length}</span>
              </div>
              <div className="card panel" style={{ paddingTop: 8, paddingBottom: 8 }}>
                <div className="row-list">
                  {results.inventory.map((i) => (
                    <div className="list-row" key={i.id}>
                      <span className="stat-ico" style={{ width: 38, height: 38 }}>
                        <Icons.pill size={16} />
                      </span>
                      <div className="lr-id">
                        <div className="lr-name">{i.name}</div>
                        <div className="lr-sub">
                          {i.brand} · <span className="cat-tag">{i.category}</span>
                        </div>
                      </div>
                      <span className="lr-mono">{i.quantity} units</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};

export default Search;
