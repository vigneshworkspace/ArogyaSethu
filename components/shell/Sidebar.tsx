import React, { useState } from 'react';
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
      { view: View.FindDoctor, icon: 'search' },
    ],
  },
  { group: 'My Health', items: [{ view: View.HealthRecords, icon: 'records' }] },
  ACCOUNT,
];

const DOCTOR_TREE: TreeGroup[] = [
  { group: 'Overview', items: [{ view: View.Dashboard, icon: 'dashboard' }] },
  {
    group: 'Clinic',
    items: [
      { view: View.Patients, icon: 'user' },
      { view: View.Consultations, icon: 'calendar' },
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
    ],
  },
  ACCOUNT,
];

const treeForRole = (role: UserRole): TreeGroup[] => {
  switch (role) {
    case UserRole.Doctor: return DOCTOR_TREE;
    case UserRole.Pharmacy: return PHARMACY_TREE;
    case UserRole.Patient:
    default: return PATIENT_TREE;
  }
};

const roleMeta = (role: UserRole): { label: string; sub: string } => {
  switch (role) {
    case UserRole.Doctor: return { label: 'Clinician', sub: 'Doctor Account' };
    case UserRole.Pharmacy: return { label: 'Pharmacy', sub: 'Pharmacy Account' };
    case UserRole.Patient:
    default: return { label: 'Patient', sub: 'Patient Account' };
  }
};

interface SidebarProps {
  user: User;
  activeView: View;
  go: (view: View) => void;
  onLogout: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({ user, activeView, go, onLogout }) => {
  const tree = treeForRole(user.role);
  const meta = roleMeta(user.role);
  const [open, setOpen] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(tree.map(g => [g.group, true]))
  );
  const toggle = (g: string) => setOpen(o => ({ ...o, [g]: !o[g] }));

  return (
    <aside className="side">
      <div className="side-profile">
        <div className="sp-cover" />
        <Avatar name={user.name} size={66} />
        <div className="sp-name">{user.name}</div>
        <div className="sp-id">{meta.sub}</div>
        <div className="sp-meta"><Icons.user size={12} /> {meta.label}</div>
      </div>

      <div className="side-search">
        <Icons.search size={15} />
        <input placeholder="Search…" />
      </div>

      <div className="side-tree">
        {tree.map(grp => (
          <div className="tree-group" key={grp.group}>
            <button className="tree-grp-head" onClick={() => toggle(grp.group)}>
              <span style={{ display: 'inline-flex', transition: 'transform .15s', transform: open[grp.group] ? 'none' : 'rotate(-90deg)' }}>
                <Icons.chevron size={13} />
              </span>
              {grp.group}
            </button>
            {open[grp.group] && grp.items.map(it => {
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
          </div>
        ))}
      </div>

      <div className="side-foot">
        <button className="tree-item" onClick={onLogout}>
          <Icons.logout size={16} /> <span>Logout</span>
        </button>
      </div>
    </aside>
  );
};
