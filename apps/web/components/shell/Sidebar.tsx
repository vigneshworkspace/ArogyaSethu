import React from 'react';
import { User, UserRole, View, VIEW_LABELS } from '../../types';
import { Icons, IconProps } from '../ui/Icons';
import { Avatar } from '../ui/primitives';

// Nav labels come from VIEW_LABELS (types.ts) — same source the Topbar
// breadcrumb reads, so the two can never drift.
interface TreeItem {
  view: View;
  icon: keyof typeof Icons;
}
interface TreeGroup {
  group: string;
  items: TreeItem[];
}

// Role-aware navigation trees, mapped to the existing View enum.
const ACCOUNT: TreeGroup = {
  group: 'Account',
  items: [
    { view: View.Profile, icon: 'user' },
    { view: View.Settings, icon: 'settings' },
  ],
};

const PATIENT_TREE: TreeGroup[] = [
  { group: 'Overview', items: [{ view: View.PatientDashboard, icon: 'dashboard' }] },
  {
    group: 'Care',
    items: [
      { view: View.MedChat, icon: 'chat' },
      { view: View.SymptomChecker, icon: 'stethoscope' },
      { view: View.RiskScreener, icon: 'activity' },
      { view: View.PainLocator, icon: 'pin' },
      { view: View.FindDoctor, icon: 'search' },
    ],
  },
  { group: 'My health', items: [{ view: View.HealthRecords, icon: 'records' }] },
  ACCOUNT,
];

const DOCTOR_TREE: TreeGroup[] = [
  { group: 'Overview', items: [{ view: View.Dashboard, icon: 'dashboard' }] },
  {
    group: 'Clinic',
    items: [
      { view: View.Patients, icon: 'user' },
      { view: View.Consultations, icon: 'calendar' },
      { view: View.Prescribe, icon: 'pill' },
      { view: View.PainReports, icon: 'pin' },
      { view: View.Search, icon: 'search' },
    ],
  },
  ACCOUNT,
];

const PHARMACY_TREE: TreeGroup[] = [
  { group: 'Overview', items: [{ view: View.PharmacyDashboard, icon: 'dashboard' }] },
  {
    group: 'Pharmacy',
    items: [
      { view: View.Inventory, icon: 'pill' },
      { view: View.PrescriptionQueue, icon: 'records' },
      { view: View.Billing, icon: 'doc' },
    ],
  },
  ACCOUNT,
];

const ADMIN_TREE: TreeGroup[] = [
  {
    group: 'Administration',
    items: [{ view: View.AdminVerifications, icon: 'shield' }],
  },
  ACCOUNT,
];

const treeForRole = (role: UserRole): TreeGroup[] => {
  switch (role) {
    case UserRole.Doctor: return DOCTOR_TREE;
    case UserRole.Pharmacy: return PHARMACY_TREE;
    case UserRole.Admin: return ADMIN_TREE;
    case UserRole.Patient:
    default: return PATIENT_TREE;
  }
};

const roleLabel = (role: UserRole): string => {
  switch (role) {
    case UserRole.Doctor: return 'Clinician';
    case UserRole.Pharmacy: return 'Pharmacy';
    case UserRole.Admin: return 'Administrator';
    case UserRole.Patient:
    default: return 'Patient';
  }
};

interface SidebarProps {
  user: User;
  activeView: View;
  go: (view: View) => void;
  onLogout: () => void;
}

// Web-dashboard sidebar: brand at the top, flat uppercase group labels (no
// collapse chrome), and the signed-in user as a glass card pinned to the
// bottom. The card body opens Profile; the trailing icon signs out.
export const Sidebar: React.FC<SidebarProps> = ({ user, activeView, go, onLogout }) => {
  const tree = treeForRole(user.role);

  return (
    <aside className="side">
      <div className="side-logo">
        <span className="mark">M</span>
        <span className="word">Medic AI</span>
      </div>

      <div className="side-tree">
        {tree.map(grp => (
          <div className="tree-group" key={grp.group}>
            <p className="fr-label" style={{ margin: '0 0 8px 12px' }}>{grp.group}</p>
            {grp.items.map(it => {
              const I = Icons[it.icon] as React.FC<IconProps>;
              return (
                <button
                  key={it.view}
                  className={`tree-item ${activeView === it.view ? 'active' : ''}`}
                  onClick={() => go(it.view)}
                >
                  <I size={16} /> <span>{VIEW_LABELS[it.view]}</span>
                </button>
              );
            })}
            <div style={{ height: 18 }} />
          </div>
        ))}
      </div>

      <div className="side-foot">
        <div className="side-user" role="button" tabIndex={0} title="Profile"
          onClick={() => go(View.Profile)}
          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') go(View.Profile); }}
        >
          <Avatar name={user.name} size={38} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <p className="su-name">{user.name}</p>
            <p className="su-role">{roleLabel(user.role)}</p>
          </div>
          <button
            className="su-out"
            title="Log out"
            onClick={(e) => { e.stopPropagation(); onLogout(); }}
          >
            <Icons.logout size={16} />
          </button>
        </div>
      </div>
    </aside>
  );
};
