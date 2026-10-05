import React from 'react';

/* ===================== ICONS ===================== */
// Ported verbatim from the "Command Deck" reference prototype.
// Each icon is a component taking { size?: number } (extra SVG props allowed).

export interface IconProps extends React.SVGProps<SVGSVGElement> {
  size?: number;
}

export const Ic: React.FC<IconProps & { children?: React.ReactNode }> = ({ size = 20, children, ...p }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.75"
    strokeLinecap="round"
    strokeLinejoin="round"
    {...p}
  >
    {children}
  </svg>
);

export const Icons = {
  dashboard: (p: IconProps) => <Ic {...p}><rect x="3" y="3" width="7" height="9" rx="1.5" /><rect x="14" y="3" width="7" height="5" rx="1.5" /><rect x="14" y="12" width="7" height="9" rx="1.5" /><rect x="3" y="16" width="7" height="5" rx="1.5" /></Ic>,
  chat: (p: IconProps) => <Ic {...p}><path d="M12 3l1.6 4.4L18 9l-4.4 1.6L12 15l-1.6-4.4L6 9l4.4-1.6z" /><path d="M19 14l.7 2 2 .7-2 .7-.7 2-.7-2-2-.7 2-.7z" /></Ic>,
  stethoscope: (p: IconProps) => <Ic {...p}><path d="M4 3v5a4 4 0 0 0 8 0V3" /><path d="M6 3H4M12 3h-2" /><path d="M8 16a5 5 0 0 0 10 0v-2" /><circle cx="18" cy="11" r="2.5" /></Ic>,
  search: (p: IconProps) => <Ic {...p}><circle cx="11" cy="11" r="7" /><path d="m20 20-3.2-3.2" /></Ic>,
  records: (p: IconProps) => <Ic {...p}><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" /><path d="M14 3v5h5" /><path d="M9 13h6M9 17h4" /></Ic>,
  user: (p: IconProps) => <Ic {...p}><circle cx="12" cy="8" r="4" /><path d="M4 20c0-4 4-6 8-6s8 2 8 6" /></Ic>,
  settings: (p: IconProps) => <Ic {...p}><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.6 1.6 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.6 1.6 0 0 0-2.7 1.1V21a2 2 0 0 1-4 0v-.1A1.6 1.6 0 0 0 6.8 19l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.6 1.6 0 0 0-1.1-2.7H3a2 2 0 0 1 0-4h.1A1.6 1.6 0 0 0 4.6 6.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.6 1.6 0 0 0 1.8.3H9a1.6 1.6 0 0 0 1-1.5V3a2 2 0 0 1 4 0v.1a1.6 1.6 0 0 0 2.7 1.1l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.6 1.6 0 0 0-.3 1.8V9a1.6 1.6 0 0 0 1.5 1H21a2 2 0 0 1 0 4h-.1a1.6 1.6 0 0 0-1.5 1z" /></Ic>,
  logout: (p: IconProps) => <Ic {...p}><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" /><path d="M16 17l5-5-5-5" /><path d="M21 12H9" /></Ic>,
  video: (p: IconProps) => <Ic {...p}><rect x="2" y="6" width="14" height="12" rx="2.5" /><path d="m22 8-6 4 6 4z" /></Ic>,
  calendar: (p: IconProps) => <Ic {...p}><rect x="3" y="4.5" width="18" height="16" rx="2.5" /><path d="M3 9h18M8 2.5v4M16 2.5v4" /></Ic>,
  pin: (p: IconProps) => <Ic {...p}><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0z" /><circle cx="12" cy="10" r="2.8" /></Ic>,
  globe: (p: IconProps) => <Ic {...p}><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c2.5 2.6 2.5 15.4 0 18M12 3c-2.5 2.6-2.5 15.4 0 18" /></Ic>,
  send: (p: IconProps) => <Ic {...p}><path d="M22 2 11 13M22 2l-7 20-4-9-9-4z" /></Ic>,
  trash: (p: IconProps) => <Ic {...p}><path d="M3 6h18M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" /></Ic>,
  arrow: (p: IconProps) => <Ic {...p}><path d="M5 12h14M13 6l6 6-6 6" /></Ic>,
  check: (p: IconProps) => <Ic {...p}><path d="M20 6 9 17l-5-5" /></Ic>,
  pill: (p: IconProps) => <Ic {...p}><path d="M10.5 20.5a4.95 4.95 0 0 1-7-7l6-6a4.95 4.95 0 0 1 7 7z" /><path d="m8.5 8.5 7 7" /></Ic>,
  alert: (p: IconProps) => <Ic {...p}><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" /><path d="M12 9v4M12 17h.01" /></Ic>,
  flask: (p: IconProps) => <Ic {...p}><path d="M9 3h6M10 3v6.3a2 2 0 0 1-.3 1L4.5 19a2 2 0 0 0 1.7 3h11.6a2 2 0 0 0 1.7-3l-5.2-8.7a2 2 0 0 1-.3-1V3" /><path d="M7.5 15h9" /></Ic>,
  heart: (p: IconProps) => <Ic {...p}><path d="M20.8 5.6a5 5 0 0 0-7.1 0L12 7.3l-1.7-1.7a5 5 0 1 0-7.1 7.1l1.7 1.7L12 21.5l7.1-7.1 1.7-1.7a5 5 0 0 0 0-7.1z" /></Ic>,
  shield: (p: IconProps) => <Ic {...p}><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" /><path d="m9 12 2 2 4-4" /></Ic>,
  clock: (p: IconProps) => <Ic {...p}><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></Ic>,
  thermometer: (p: IconProps) => <Ic {...p}><path d="M14 14.8V4a2 2 0 0 0-4 0v10.8a4 4 0 1 0 4 0z" /></Ic>,
  message: (p: IconProps) => <Ic {...p}><path d="M21 11.5a8 8 0 0 1-11.6 7.1L3 21l2.4-6.4A8 8 0 1 1 21 11.5z" /></Ic>,
  doc: (p: IconProps) => <Ic {...p}><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" /><path d="M14 3v5h5" /></Ic>,
  chevron: (p: IconProps) => <Ic {...p}><path d="m6 9 6 6 6-6" /></Ic>,
  activity: (p: IconProps) => <Ic {...p}><path d="M22 12h-4l-3 9L9 3l-3 9H2" /></Ic>,
  chevronRight: (p: IconProps) => <Ic {...p}><path d="m9 6 6 6-6 6" /></Ic>,
  plus: (p: IconProps) => <Ic {...p}><path d="M12 5v14M5 12h14" /></Ic>,
  bell: (p: IconProps) => <Ic {...p}><path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" /><path d="M13.7 21a2 2 0 0 1-3.4 0" /></Ic>,
  star: (p: IconProps) => <Ic {...p}><path d="M12 3l2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8L3.5 9.2l5.9-.9z" /></Ic>,
  phone: (p: IconProps) => <Ic {...p}><path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3 19.5 19.5 0 0 1-6-6 19.8 19.8 0 0 1-3-8.6A2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8.1 9.9a16 16 0 0 0 6 6l1.3-1.2a2 2 0 0 1 2.1-.5c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z" /></Ic>,
  drop: (p: IconProps) => <Ic {...p}><path d="M12 2.7s6 6.6 6 10.3a6 6 0 0 1-12 0c0-3.7 6-10.3 6-10.3z" /></Ic>,
  lungs: (p: IconProps) => <Ic {...p}><path d="M12 4v8" /><path d="M8 9c0-1.5-1-2.5-2.2-2.5C4 6.5 3 8.5 3 11.5c0 4 1.5 6.5 3.5 6.5S9 16.5 9 13" /><path d="M16 9c0-1.5 1-2.5 2.2-2.5C20 6.5 21 8.5 21 11.5c0 4-1.5 6.5-3.5 6.5S15 16.5 15 13" /></Ic>,
  grid: (p: IconProps) => <Ic {...p}><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /></Ic>,
  list: (p: IconProps) => <Ic {...p}><path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01" /></Ic>,
  clip: (p: IconProps) => <Ic {...p}><path d="m21.4 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l8.57-8.57A4 4 0 1 1 18 8.84l-8.59 8.57a2 2 0 0 1-2.83-2.83l8.49-8.48" /></Ic>,
};

export const BrandMark: React.FC = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
    <path d="M9 3.5h6a1 1 0 0 1 1 1V8h3.5a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1H16v3.5a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1V16H4.5a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1H8V4.5a1 1 0 0 1 1-1z" fill="currentColor" />
  </svg>
);
