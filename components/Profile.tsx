import React from 'react';
import { User } from '../types';
import { Icons } from './ui/Icons';
import { Avatar, useToast } from './ui/primitives';

interface ProfileProps {
  user: User;
  t?: any;
  onUpdateUser?: (user: User) => void;
}

export const Profile: React.FC<ProfileProps> = ({ user }) => {
  const toast = useToast();

  // Derive display fields from the live user, padding the rest with sensible demo defaults.
  const fields: [string, string][] = [
    ['Full name', user.name],
    ['User ID', user.id],
    ['Role', user.role.charAt(0).toUpperCase() + user.role.slice(1)],
    ['Date of birth', 'March 12, 1989'],
    ['Blood group', 'O+'],
    ['Phone', '+1 (555) 014-2289'],
    ['Email', 'john.doe@email.com'],
    ['Primary physician', 'Dr. Emily Carter'],
    ['Emergency contact', 'Jane Doe · +1 (555) 770-1183'],
    ['Insurance', 'BlueShield · #BX-99213'],
  ];

  return (
    <div className="content-inner fade-up">
      <div className="page-head">
        <div className="eyebrow">Account</div>
        <h1 className="page-title">Profile</h1>
        <p className="page-sub">Your personal and medical information.</p>
      </div>
      <div className="card profile-head">
        <Avatar name={user.name} size={78} />
        <div className="pmeta">
          <h2>{user.name}</h2>
          <p>ID · {user.id} · Member since 2021</p>
        </div>
        <button className="btn btn-ghost" style={{ marginLeft: 'auto' }} onClick={() => toast('Edit profile')}>
          <Icons.user size={17} /> Edit profile
        </button>
      </div>
      <div className="kv-grid">
        {fields.map(([k, v]) => (
          <div className="kv" key={k}>
            <div className="k">{k}</div>
            <div className="v">{v}</div>
          </div>
        ))}
      </div>
    </div>
  );
};
