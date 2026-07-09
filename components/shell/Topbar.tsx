import React from 'react';
import { User, UserRole, View, VIEW_LABELS, VideoCallNotification } from '../../types';
import { Icons } from '../ui/Icons';
import { Avatar } from '../ui/primitives';
import { NotificationBell } from '../NotificationBell';

interface TopbarProps {
  user: User;
  activeView: View;
  go: (view: View) => void;
  onAcceptCall: (notification: VideoCallNotification) => void;
  onDeclineCall: (notificationId: string) => void;
}

export const Topbar: React.FC<TopbarProps> = ({ user, activeView, go, onAcceptCall, onDeclineCall }) => {
  return (
    <header className="topbar">
      <div className="crumbs">
        <span className="crumb-ws"><span className="ws-mark">A</span> Arogya Sethu</span>
        <Icons.chevronRight size={14} />
        <span className="crumb-cur">{VIEW_LABELS[activeView] || 'Dashboard'}</span>
      </div>
      <div className="topbar-right">
        <div className="tb-search">
          <Icons.search size={15} />
          <input placeholder="Search…" />
        </div>
        {/* Doctors receive incoming-call notifications here (NotificationContext → VideoCall route). */}
        {user.role === UserRole.Doctor ? (
          <NotificationBell onAcceptCall={onAcceptCall} onDeclineCall={onDeclineCall} />
        ) : (
          <button className="icon-btn" title="Notifications"><Icons.bell size={17} /></button>
        )}
        <button onClick={() => go(View.Profile)} title="Profile"
          style={{ border: 'none', background: 'none', padding: 0, cursor: 'pointer' }}>
          <Avatar name={user.name} size={28} />
        </button>
      </div>
    </header>
  );
};
