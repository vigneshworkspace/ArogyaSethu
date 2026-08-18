// Shared patient bottom-nav config. The same four tab roots appear on every
// patient tab-root screen (Home / Doctors / Appointments / Reports), so the
// items + line-style icons live here once and feed the shared <PortalTabBar>.
//
// Glyphs are 20px hairline strokes at 1.9 so they read the same whether they sit
// muted on glass or white inside the active ink circle. The colour always comes
// from the bar — never hardcode one here.
import React from 'react';
import Svg, { Path, Circle, Rect } from 'react-native-svg';

import type { TabItem } from '@/components/PortalTabBar';

const GLYPH = 20;

const stroke = (color: string) => ({
  stroke: color,
  strokeWidth: 1.9,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  fill: 'none' as const,
});

export const patientTabs: TabItem[] = [
  {
    key: 'home',
    label: 'Home',
    route: '/(patient)',
    icon: (c) => (
      <Svg width={GLYPH} height={GLYPH} viewBox="0 0 24 24" {...stroke(c)}>
        <Path d="M3 9.5 12 3l9 6.5V20a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z" />
        <Path d="M9 21v-6h6v6" />
      </Svg>
    ),
  },
  {
    key: 'doctors',
    label: 'Doctors',
    route: '/(patient)/doctors',
    icon: (c) => (
      <Svg width={GLYPH} height={GLYPH} viewBox="0 0 24 24" {...stroke(c)}>
        <Circle cx={12} cy={8} r={4} />
        <Path d="M5 21c0-4 3.5-6 7-6s7 2 7 6" />
      </Svg>
    ),
  },
  {
    key: 'appointments',
    label: 'Appointments',
    route: '/(patient)/appointments',
    icon: (c) => (
      <Svg width={GLYPH} height={GLYPH} viewBox="0 0 24 24" {...stroke(c)}>
        <Rect x={3} y={5} width={18} height={16} rx={2} />
        <Path d="M3 10h18M8 3v4M16 3v4" />
      </Svg>
    ),
  },
  {
    key: 'reports',
    label: 'Reports',
    route: '/(patient)/reports',
    icon: (c) => (
      <Svg width={GLYPH} height={GLYPH} viewBox="0 0 24 24" {...stroke(c)}>
        <Path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z" />
        <Path d="M14 3v6h6M8 13h8M8 17h5" />
      </Svg>
    ),
  },
];
