// Doctor portal bottom tab bar. Thin wrapper over the shared PortalTabBar so the
// three tab-root screens (Today, Patients, Profile) stay in sync — same tabs,
// same glyphs, identical chrome.
//
// Glyphs are 20px hairline strokes at 1.9, matching the other portals. The colour
// always comes from the bar (muted on glass, white inside the active ink circle),
// so nothing here hardcodes one.
import React from 'react';
import Svg, { Circle, Path } from 'react-native-svg';

import { PortalTabBar, type TabItem } from '@/components/PortalTabBar';

const GLYPH = 20;

const stroke = (color: string) => ({
  stroke: color,
  strokeWidth: 1.9,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  fill: 'none' as const,
});

const DOCTOR_TABS: TabItem[] = [
  {
    key: 'today',
    label: 'Today',
    route: '/(doctor)',
    icon: (c) => (
      <Svg width={GLYPH} height={GLYPH} viewBox="0 0 24 24" {...stroke(c)}>
        <Path d="M8 2v4M16 2v4M3 10h18" />
        <Path d="M19 4H5a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2z" />
      </Svg>
    ),
  },
  {
    key: 'patients',
    label: 'Patients',
    route: '/(doctor)/patients',
    icon: (c) => (
      <Svg width={GLYPH} height={GLYPH} viewBox="0 0 24 24" {...stroke(c)}>
        <Path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
        <Circle cx={9} cy={7} r={4} />
        <Path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
      </Svg>
    ),
  },
  {
    key: 'profile',
    label: 'Profile',
    route: '/(doctor)/profile',
    icon: (c) => (
      <Svg width={GLYPH} height={GLYPH} viewBox="0 0 24 24" {...stroke(c)}>
        <Path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
        <Circle cx={12} cy={7} r={4} />
      </Svg>
    ),
  },
];

export function DoctorTabBar() {
  return <PortalTabBar items={DOCTOR_TABS} />;
}
