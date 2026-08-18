import React, { useEffect, useState } from 'react';
import { Icons } from './ui/Icons';
import { Avatar } from './ui/primitives';
import { listPatients, listConsultations, PatientDto, ConsultationDto } from '../services/api';
import './styles/roles.css';

type Scope = 'all' | 'patients' | 'consultations';

export const Search: React.FC<{ t?: any }> = ({ t }) => {
    const tt = t?.searchPage ?? {};
    const [query, setQuery] = useState('');
    const [debounced, setDebounced] = useState('');
    const [scope, setScope] = useState<Scope>('all');
    const [patients, setPatients] = useState<PatientDto[]>([]);
    const [consultations, setConsultations] = useState<ConsultationDto[]>([]);
    const [loading, setLoading] = useState(false);

    useEffect(() => {
        const id = setTimeout(() => setDebounced(query.trim()), 300);
        return () => clearTimeout(id);
    }, [query]);

    useEffect(() => {
        if (!debounced) {
            setPatients([]);
            setConsultations([]);
            return;
        }
        const ctrl = new AbortController();
        setLoading(true);
        const wantP = scope === 'all' || scope === 'patients';
        const wantC = scope === 'all' || scope === 'consultations';
        Promise.allSettled([
            wantP ? listPatients(debounced) : Promise.resolve({ results: [] as PatientDto[] } as any),
            wantC ? listConsultations(debounced) : Promise.resolve({ results: [] as ConsultationDto[] } as any),
        ]).then(([p, c]) => {
            if (ctrl.signal.aborted) return;
            setPatients(p.status === 'fulfilled' ? (p.value.results ?? []) : []);
            setConsultations(c.status === 'fulfilled' ? (c.value.results ?? []) : []);
            setLoading(false);
        });
        return () => ctrl.abort();
    }, [debounced, scope]);

    const total = patients.length + consultations.length;

    const chips: { label: string; value: Scope }[] = [
        { label: 'All', value: 'all' },
        { label: t?.sidebar?.patients ?? 'Patients', value: 'patients' },
        { label: t?.sidebar?.consultations ?? 'Consultations', value: 'consultations' },
    ];

    return (
        <div className="content-inner fade-up">
            <div className="page-head">
                <div className="eyebrow">Command</div>
                <h1 className="page-title">{tt.title ?? 'Global Search'}</h1>
                <p className="page-sub">{tt.subtitle ?? 'Search patients and consultations.'}</p>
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
            </form>

            <div className="filters">
                {chips.map((c) => (
                    <button key={c.value} className={`chip ${scope === c.value ? 'active' : ''}`} onClick={() => setScope(c.value)}>{c.label}</button>
                ))}
            </div>

            {!debounced ? (
                <div className="card panel">
                    <div className="search-empty">
                        <span className="se-badge"><Icons.search size={26} /></span>
                        <h3>{tt.emptyTitle ?? 'Search the system'}</h3>
                        <p>{tt.emptySubtitle ?? 'Find patients and consultations by keyword.'}</p>
                    </div>
                </div>
            ) : loading && total === 0 ? (
                <div className="card panel"><div className="empty-block"><div>Searching…</div></div></div>
            ) : total === 0 ? (
                <div className="card panel"><div className="empty-block">
                    <span className="eb-ico"><Icons.search size={28} /></span>
                    <div>No results for &ldquo;{query}&rdquo;.</div>
                </div></div>
            ) : (
                <>
                    {patients.length > 0 && (
                        <div className="res-group">
                            <div className="section-head"><h3>{t?.sidebar?.patients ?? 'Patients'}</h3><span className="count">{patients.length}</span></div>
                            <div className="card panel" style={{ paddingTop: 8, paddingBottom: 8 }}>
                                <div className="row-list">
                                    {patients.map((p) => (
                                        <div className="list-row" key={p.id}>
                                            <Avatar name={p.name} size={38} />
                                            <div className="lr-id">
                                                <div className="lr-name">{p.name}</div>
                                                <div className="lr-sub"><span className="lr-mono">{p.mrn}</span> · {p.location}</div>
                                            </div>
                                            <Icons.chevron size={16} />
                                        </div>
                                    ))}
                                </div>
                            </div>
                        </div>
                    )}

                    {consultations.length > 0 && (
                        <div className="res-group">
                            <div className="section-head"><h3>{t?.sidebar?.consultations ?? 'Consultations'}</h3><span className="count">{consultations.length}</span></div>
                            <div className="card panel" style={{ paddingTop: 8, paddingBottom: 8 }}>
                                <div className="row-list">
                                    {consultations.map((c) => (
                                        <div className="list-row" key={c.id}>
                                            <span className="stat-ico info" style={{ width: 38, height: 38 }}><Icons.stethoscope size={16} /></span>
                                            <div className="lr-id">
                                                <div className="lr-name">{c.title}</div>
                                                <div className="lr-sub">{c.patientName} · {c.date}</div>
                                            </div>
                                            <Icons.chevron size={16} />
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
