// Admin portal bottom tab bar. Thin wrapper over the shared PortalTabBar so the
// four tab-root screens (Dashboard, Users, Log, Models) stay in sync — same
// tabs, same glyphs, identical chrome. Routes carry group-qualified hrefs for
// navigation; PortalTabBar strips the "(admin)" group when matching the active tab.
//
// Glyphs are 20px hairline strokes at 1.9, matching the other portals. The colour
// always comes from the bar (muted on glass, white inside the active ink circle),
// so nothing here hardcodes one.
import React from 'react';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

import { PortalTabBar, type TabItem } from '@/components/PortalTabBar';

const GLYPH = 20;

const stroke = (color: string) => ({
  stroke: color,
  strokeWidth: 1.9,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  fill: 'none' as const,
});

const ADMIN_TABS: TabItem[] = [
  {
    key: 'dashboard',
    label: 'Dashboard',
    route: '/(admin)',
    icon: (c) => (
      <Svg width={GLYPH} height={GLYPH} viewBox="0 0 24 24" {...stroke(c)}>
        <Rect x={3} y={3} width={7.5} height={7.5} rx={1.6} />
        <Rect x={13.5} y={3} width={7.5} height={7.5} rx={1.6} />
        <Rect x={3} y={13.5} width={7.5} height={7.5} rx={1.6} />
        <Rect x={13.5} y={13.5} width={7.5} height={7.5} rx={1.6} />
      </Svg>
    ),
  },
  {
    key: 'users',
    label: 'Users',
    route: '/(admin)/users',
    icon: (c) => (
      <Svg width={GLYPH} height={GLYPH} viewBox="0 0 24 24" {...stroke(c)}>
        <Path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
        <Circle cx={9} cy={7} r={4} />
        <Path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
      </Svg>
    ),
  },
  {
    key: 'log',
    label: 'Log',
    route: '/(admin)/triage-log',
    icon: (c) => (
      <Svg width={GLYPH} height={GLYPH} viewBox="0 0 24 24" {...stroke(c)}>
        <Path d="M13 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V9z" />
        <Path d="M13 3v6h6" />
        <Path d="M9 13h6M9 17h6" />
      </Svg>
    ),
  },
  {
    key: 'models',
    label: 'Models',
    route: '/(admin)/models',
    icon: (c) => (
      <Svg width={GLYPH} height={GLYPH} viewBox="0 0 24 24" {...stroke(c)}>
        <Rect x={6} y={6} width={12} height={12} rx={2.2} />
        <Rect x={9.5} y={9.5} width={5} height={5} rx={1.2} />
        <Path d="M9 3v3M15 3v3M9 18v3M15 18v3M3 9h3M3 15h3M18 9h3M18 15h3" />
      </Svg>
    ),
  },
];

export function AdminTabBar() {
  return <PortalTabBar items={ADMIN_TABS} />;
}
