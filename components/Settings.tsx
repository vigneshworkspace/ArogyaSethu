import React, { useState } from 'react';
import { Icons, IconProps } from './ui/Icons';
import { useToast } from './ui/primitives';

interface SettingsProps {
  t?: any;
}

type ToggleKey = 'appt' | 'meds' | 'news' | 'twofa' | 'share';

interface SettingGroup {
  title: string;
  icon: keyof typeof Icons;
  rows: [ToggleKey, string, string][];
}

export const Settings: React.FC<SettingsProps> = () => {
  const toast = useToast();
  const [toggles, setToggles] = useState<Record<ToggleKey, boolean>>({
    appt: true,
    meds: true,
    news: false,
    twofa: true,
    share: false,
  });

  const flip = (k: ToggleKey) => setToggles(prev => ({ ...prev, [k]: !prev[k] }));

  const groups: SettingGroup[] = [
    {
      title: 'Notifications',
      icon: 'message',
      rows: [
        ['appt', 'Appointment reminders', 'Get notified 24 hours before a visit'],
        ['meds', 'Medication reminders', 'Daily reminders for your prescriptions'],
        ['news', 'Health tips & newsletter', 'Occasional wellness content'],
      ],
    },
    {
      title: 'Privacy & Security',
      icon: 'shield',
      rows: [
        ['twofa', 'Two-factor authentication', 'Extra security on every login'],
        ['share', 'Share records with care team', 'Let your doctors view your records'],
      ],
    },
  ];

  return (
    <div className="content-inner fade-up">
      <div className="page-head">
        <div className="eyebrow">Preferences</div>
        <h1 className="page-title">Settings</h1>
        <p className="page-sub">Manage notifications, privacy, and your account.</p>
      </div>
      <div className="rec-stack">
        {groups.map(g => {
          const I = Icons[g.icon] as React.FC<IconProps>;
          return (
            <div className="card rec-card" key={g.title}>
              <div className="rec-head">
                <div className="rh-icon" style={{ background: 'var(--primary-soft)', color: 'var(--primary)' }}>
                  <I size={20} />
                </div>
                <h3>{g.title}</h3>
              </div>
              {g.rows.map(([key, title, sub]) => (
                <div className="set-row" key={key}>
                  <div className="sinfo">
                    <div className="st">{title}</div>
                    <div className="ss">{sub}</div>
                  </div>
                  <button className={`toggle ${toggles[key] ? 'on' : ''}`} onClick={() => flip(key)}><i /></button>
                </div>
              ))}
            </div>
          );
        })}
        <div className="card rec-card">
          <div className="rec-head">
            <div className="rh-icon" style={{ background: 'var(--panel-3)', color: 'var(--ink-2)' }}>
              <Icons.globe size={20} />
            </div>
            <h3>Preferences</h3>
          </div>
          <div className="set-row">
            <div className="sinfo">
              <div className="st">Language</div>
              <div className="ss">Interface and content language</div>
            </div>
            <button className="btn btn-ghost btn-sm" onClick={() => toast('Language options')}>English (US)</button>
          </div>
          <div className="set-row">
            <div className="sinfo">
              <div className="st">Delete account</div>
              <div className="ss">Permanently remove your data</div>
            </div>
            <button
              className="btn btn-sm"
              style={{ background: 'var(--bad-soft)', color: '#aab3c0' }}
              onClick={() => toast('This action requires confirmation')}
            >
              Delete
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
