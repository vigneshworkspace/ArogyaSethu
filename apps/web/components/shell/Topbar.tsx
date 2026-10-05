import React from 'react';
import { UserButton } from '@clerk/react';
import { User, UserRole, View, VideoCallNotification } from '../../types';
import { languages } from '../../data/translations';
import { Icons } from '../ui/Icons';
import { NotificationBell } from '../NotificationBell';

interface TopbarProps {
  user: User;
  activeView: View;
  go: (view: View) => void;
  language: string;
  setLanguage: (code: string) => void;
  onAcceptCall: (notification: VideoCallNotification) => void;
  onDeclineCall: (notificationId: string) => void;
}

// Web-dashboard topbar: a glass search pill on the left (the brand moved to
// the sidebar), language + notifications + account on the right.
export const Topbar: React.FC<TopbarProps> = ({ user, go, language, setLanguage, onAcceptCall, onDeclineCall }) => {
  return (
    <header className="topbar">
      <div className="tb-pill">
        <Icons.search size={16} />
        <input placeholder="Doctors, meds, results…" />
        <span className="tb-kbd">⌘K</span>
      </div>
      <div className="topbar-right" style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 14 }}>
        {/* Language: persists (localStorage) and is sent to the AI so replies
            come back in the same language. */}
        <div className="tb-lang" title="Language">
          <Icons.globe size={15} />
          <select
            className="fr-select"
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
          >
            {languages.map((l) => (
              <option key={l.code} value={l.code}>{l.nativeName}</option>
            ))}
          </select>
        </div>
        {/* Doctors receive incoming-call notifications here (NotificationContext → VideoCall route). */}
        {user.role === UserRole.Doctor ? (
          <NotificationBell onAcceptCall={onAcceptCall} onDeclineCall={onDeclineCall} />
        ) : (
          <button className="fr-icon-btn" title="Notifications" onClick={() => go(View.Settings)}>
            <Icons.bell size={17} />
            <span className="dot" />
          </button>
        )}
        {/* Clerk account menu / sign-out (identity provider). afterSignOutUrl
            is configured on <ClerkProvider>. */}
        <UserButton />
      </div>
    </header>
  );
};
