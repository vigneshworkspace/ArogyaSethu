import React, { createContext, useCallback, useContext, useRef, useState, ReactNode } from 'react';
import { Icons } from './Icons';

/* ===================== HELPERS ===================== */
// Ported verbatim from the "Command Deck" reference prototype.

const palette = ['#7C2239', '#9A4A2B', '#5A6E3A', '#8C5A2B', '#6E2E54', '#3E6E5A', '#7A3A55', '#5C4A8A'];

export const hashColor = (name: string): string => {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = name.charCodeAt(i) + ((h << 5) - h);
  return palette[Math.abs(h) % palette.length];
};

export const initials = (name: string): string =>
  name.replace(/^Dr\.?\s*/, '').split(' ').filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase();

export const now = (): string =>
  new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

/* ===================== AVATAR ===================== */
interface AvatarProps {
  name: string;
  size?: number;
  bg?: string;
}

export const Avatar: React.FC<AvatarProps> = ({ name, size = 40, bg }) => (
  <div
    className="avatar"
    style={{ width: size, height: size, background: bg || hashColor(name), fontSize: size * 0.36 }}
  >
    {initials(name)}
  </div>
);

/* ===================== STATUS PILL ===================== */
const STATUS: Record<string, { cls: string; label: string }> = {
  Available: { cls: 'ok', label: 'Available' },
  Busy: { cls: 'warn', label: 'In session' },
  Unavailable: { cls: 'bad', label: 'Unavailable' },
};

interface StatusPillProps {
  status: string;
}

export const StatusPill: React.FC<StatusPillProps> = ({ status }) => {
  const s = STATUS[status] || STATUS.Unavailable;
  return (
    <span className={`status ${s.cls}`}>
      <span className="dot" />
      {s.label}
    </span>
  );
};

/* ===================== SPARKLINE ===================== */
interface SparklineProps {
  data: number[];
  w?: number;
  h?: number;
  color?: string;
}

export const Sparkline: React.FC<SparklineProps> = ({ data, w = 150, h = 34, color = 'var(--primary)' }) => {
  const min = Math.min(...data);
  const max = Math.max(...data);
  const rng = (max - min) || 1;
  const px = (i: number) => (i / (data.length - 1)) * (w - 6) + 3;
  const py = (d: number) => h - 4 - ((d - min) / rng) * (h - 8);
  const pts = data.map((d, i) => `${px(i).toFixed(1)},${py(d).toFixed(1)}`).join(' ');
  return (
    <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" style={{ display: 'block', height: h }}>
      <polyline
        points={pts}
        fill="none"
        stroke={color}
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
      <circle cx={px(data.length - 1)} cy={py(data[data.length - 1])} r="2.6" fill={color} />
    </svg>
  );
};

/* ===================== TOAST SYSTEM ===================== */
type ToastFn = (msg: string) => void;

const ToastContext = createContext<ToastFn | undefined>(undefined);

export const useToast = (): ToastFn => {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    // No-op fallback so callers outside the provider don't crash.
    return () => {};
  }
  return ctx;
};

interface ToastProviderProps {
  children: ReactNode;
}

export const ToastProvider: React.FC<ToastProviderProps> = ({ children }) => {
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const toast = useCallback<ToastFn>((msg) => {
    setToastMsg(msg);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setToastMsg(null), 2400);
  }, []);

  return (
    <ToastContext.Provider value={toast}>
      {children}
      <div className={`toast ${toastMsg ? 'show' : ''}`}>
        <Icons.check size={17} /> {toastMsg}
      </div>
    </ToastContext.Provider>
  );
};
