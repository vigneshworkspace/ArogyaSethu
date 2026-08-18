import React, { useEffect, useRef, useState } from 'react';
import { User, UserRole, View } from '../../types';
import { languages } from '../../data/translations';
import { BrandMark, Icons, IconProps } from '../ui/Icons';
import { UserMenu } from './UserMenu';

interface NavItem {
  view: View;
  label: string;
  short: string;
  icon: keyof typeof Icons;
}

// Role-aware navigation rails, mapped to the existing View enum.
const PATIENT_NAV: NavItem[] = [
  { view: View.PatientDashboard, label: 'Dashboard', short: 'Dashboard', icon: 'dashboard' },
  { view: View.MedChat, label: 'MedChat AI', short: 'MedChat', icon: 'chat' },
  { view: View.VoiceTriage, label: 'Voice Check', short: 'Voice', icon: 'activity' },
  { view: View.SymptomChecker, label: 'Symptom Checker', short: 'Symptoms', icon: 'stethoscope' },
  { view: View.FindDoctor, label: 'Find a Doctor', short: 'Doctors', icon: 'search' },
  { view: View.HealthRecords, label: 'Health Records', short: 'Records', icon: 'records' },
];

const DOCTOR_NAV: NavItem[] = [
  { view: View.Dashboard, label: 'Dashboard', short: 'Dashboard', icon: 'dashboard' },
  { view: View.Patients, label: 'Patients', short: 'Patients', icon: 'user' },
  { view: View.Consultations, label: 'Consultations', short: 'Consults', icon: 'calendar' },
  { view: View.Search, label: 'Search', short: 'Search', icon: 'search' },
];

const PHARMACY_NAV: NavItem[] = [
  { view: View.PharmacyDashboard, label: 'Dashboard', short: 'Dashboard', icon: 'dashboard' },
  { view: View.Billing, label: 'Billing (POS)', short: 'Billing', icon: 'doc' },
  { view: View.Inventory, label: 'Inventory', short: 'Inventory', icon: 'pill' },
  { view: View.PrescriptionQueue, label: 'Prescription Queue', short: 'Queue', icon: 'records' },
  { view: View.SalesHistory, label: 'Sales History', short: 'Sales', icon: 'activity' },
];

const navForRole = (role: UserRole): NavItem[] => {
  switch (role) {
    case UserRole.Doctor: return DOCTOR_NAV;
    case UserRole.Patient: return PATIENT_NAV;
    case UserRole.Pharmacy: return PHARMACY_NAV;
    default: return PATIENT_NAV;
  }
};

// The header search is a global entry point — send the user to the search-
// capable surface for their role, where they can refine the query.
const searchViewForRole = (role: UserRole): View => {
  switch (role) {
    case UserRole.Doctor: return View.Search;
    case UserRole.Patient: return View.FindDoctor;
    case UserRole.Pharmacy: return View.Inventory;
    default: return View.Search;
  }
};

const NavTab: React.FC<{ item: NavItem; active: boolean; go: (view: View) => void }> = ({ item, active, go }) => {
  const I = Icons[item.icon] as React.FC<IconProps>;
  return (
    <button className={`nav-tab ${active ? 'active' : ''}`} onClick={() => go(item.view)}>
      <I size={18} /> <span>{item.short}</span>
    </button>
  );
};

interface TopNavProps {
  user: User;
  activeView: View;
  go: (view: View) => void;
  onLogout: () => void;
  language: string;
  setLanguage: (lang: string) => void;
}

export const TopNav: React.FC<TopNavProps> = ({ user, activeView, go, onLogout, language, setLanguage }) => {
  const items = navForRole(user.role);
  const [searchTerm, setSearchTerm] = useState('');
  const [langOpen, setLangOpen] = useState(false);
  const langRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const h = (e: MouseEvent) => {
      if (langRef.current && !langRef.current.contains(e.target as Node)) setLangOpen(false);
    };
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, []);

  const submitSearch = (e: React.FormEvent) => {
    e.preventDefault();
    go(searchViewForRole(user.role));
    setSearchTerm('');
  };

  const currentLangName = languages.find(l => l.code === language)?.nativeName ?? 'English';

  return (
    <header className="topnav">
      <div className="brand">
        <div className="brand-mark"><BrandMark /></div>
        <span className="logo">Arogya<span className="script"> Sethu</span></span>
      </div>
      <nav className="nav-tabs">
        {items.map(item => (
          <NavTab key={item.view} item={item} active={activeView === item.view} go={go} />
        ))}
      </nav>
      <div className="nav-right">
        <form className="nav-search" onSubmit={submitSearch}>
          <Icons.search size={17} />
          <input
            placeholder="Search…"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            aria-label="Search"
          />
        </form>
        <div className="user-menu" ref={langRef}>
          <button
            className="icon-btn"
            title={`Language · ${currentLangName}`}
            aria-label="Select language"
            onClick={() => setLangOpen(o => !o)}
          >
            <Icons.globe size={19} />
          </button>
          {langOpen && (
            <div className="menu-pop fade-up" style={{ maxHeight: 340, overflowY: 'auto' }}>
              {languages.map((lang) => (
                <button
                  key={lang.code}
                  className={`menu-item ${language === lang.code ? 'active' : ''}`}
                  onClick={() => { setLanguage(lang.code); setLangOpen(false); }}
                >
                  <span style={{ flex: 1, textAlign: 'left' }}>{lang.nativeName}</span>
                  {language === lang.code && <Icons.check size={16} />}
                </button>
              ))}
            </div>
          )}
        </div>
        <UserMenu user={user} go={go} onLogout={onLogout} />
      </div>
    </header>
  );
};
