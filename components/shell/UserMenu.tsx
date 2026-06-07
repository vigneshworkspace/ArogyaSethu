import React, { useEffect, useRef, useState } from 'react';
import { User, View } from '../../types';
import { Icons } from '../ui/Icons';
import { Avatar } from '../ui/primitives';

interface UserMenuProps {
  user: User;
  go: (view: View) => void;
  onLogout: () => void;
}

export const UserMenu: React.FC<UserMenuProps> = ({ user, go, onLogout }) => {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const h = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, []);

  const nav = (view: View) => {
    setOpen(false);
    go(view);
  };

  const handleLogout = () => {
    setOpen(false);
    onLogout();
  };

  return (
    <div className="user-menu" ref={ref}>
      <button className={`user-trigger ${open ? 'open' : ''}`} onClick={() => setOpen(o => !o)}>
        <span className="name">{user.name}</span>
        <Avatar name={user.name} size={36} />
        <span className="caret"><Icons.chevron size={15} /></span>
      </button>
      {open && (
        <div className="menu-pop fade-up">
          <div className="menu-head">
            <Avatar name={user.name} size={40} />
            <div>
              <div className="mh-name">{user.name}</div>
              <div className="mh-sub">ID · {user.id}</div>
            </div>
          </div>
          <button className="menu-item" onClick={() => nav(View.Profile)}><Icons.user size={18} /> Profile</button>
          <button className="menu-item" onClick={() => nav(View.Settings)}><Icons.settings size={18} /> Settings</button>
          <div className="menu-sep" />
          <button className="menu-item danger" onClick={handleLogout}><Icons.logout size={18} /> Logout</button>
        </div>
      )}
    </div>
  );
};
