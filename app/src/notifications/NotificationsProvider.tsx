// In-app notification center store. A small typed React context, mounted around
// the (patient) route group in (patient)/_layout.tsx so every patient screen can
// read the list + unread count and push new items. Demo-friendly: it seeds a few
// notifications and holds everything in memory (no backend needed), matching the
// DEMO_BYPASS "works offline" behaviour of the rest of the app.
import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';

export type NotificationKind = 'appointment' | 'prescription' | 'report' | 'system';

export interface AppNotification {
  id: string;
  title: string;
  body: string;
  /** Human-readable relative time, e.g. "2h ago" / "Just now". */
  time: string;
  read: boolean;
  kind: NotificationKind;
}

/** Fields a caller provides when pushing a notification; the store fills in the
 * rest (id, read=false, time defaults to "Just now"). */
export type NewNotification = Omit<AppNotification, 'id' | 'read' | 'time'> & {
  id?: string;
  time?: string;
};

export interface NotificationsContextValue {
  notifications: AppNotification[];
  unreadCount: number;
  add: (n: NewNotification) => void;
  markRead: (id: string) => void;
  markAllRead: () => void;
  clear: () => void;
}

const SEED: AppNotification[] = [
  {
    id: 'seed-appt',
    title: 'Appointment confirmed',
    body: 'Your video consult with Dr. Belinda Lehner is on 12 March at 7:00 PM.',
    time: '2h ago',
    read: false,
    kind: 'appointment',
  },
  {
    id: 'seed-rx',
    title: 'Prescription ready',
    body: 'Amoxicillin 500mg is ready to collect at Vihaa Pharmacy.',
    time: 'Yesterday',
    read: false,
    kind: 'prescription',
  },
  {
    id: 'seed-report',
    title: 'Lab report available',
    body: 'Your blood test results have been uploaded to Reports.',
    time: '3 days ago',
    read: true,
    kind: 'report',
  },
];

const NotificationsContext = createContext<NotificationsContextValue | null>(null);

let idSeq = 0;
const nextId = () => `n-${Date.now()}-${idSeq++}`;

export function NotificationsProvider({ children }: { children: React.ReactNode }) {
  const [notifications, setNotifications] = useState<AppNotification[]>(SEED);

  const add = useCallback((n: NewNotification) => {
    setNotifications((prev) => [
      {
        id: n.id ?? nextId(),
        title: n.title,
        body: n.body,
        kind: n.kind,
        time: n.time ?? 'Just now',
        read: false,
      },
      ...prev,
    ]);
  }, []);

  const markRead = useCallback((id: string) => {
    setNotifications((prev) => prev.map((it) => (it.id === id ? { ...it, read: true } : it)));
  }, []);

  const markAllRead = useCallback(() => {
    setNotifications((prev) => prev.map((it) => (it.read ? it : { ...it, read: true })));
  }, []);

  const clear = useCallback(() => setNotifications([]), []);

  const value = useMemo<NotificationsContextValue>(
    () => ({
      notifications,
      unreadCount: notifications.reduce((acc, it) => acc + (it.read ? 0 : 1), 0),
      add,
      markRead,
      markAllRead,
      clear,
    }),
    [notifications, add, markRead, markAllRead, clear],
  );

  return <NotificationsContext.Provider value={value}>{children}</NotificationsContext.Provider>;
}

/** Read the notification store. Must be used under <NotificationsProvider>
 * (mounted in (patient)/_layout.tsx). */
export function useNotifications(): NotificationsContextValue {
  const ctx = useContext(NotificationsContext);
  if (!ctx) {
    throw new Error('useNotifications must be used within a NotificationsProvider');
  }
  return ctx;
}
