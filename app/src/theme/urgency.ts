// Single source of truth for urgency-level color. Before this, two palettes
// disagreed (bold solid in levelTheme.ts vs soft pastel in provider-mock), so
// RED/YELLOW read differently across screens. Every screen now imports from
// here: `chip` for inline pills (soft), `solid` for alerts/emergency (bold).
export type UrgencyLevel = 'RED' | 'YELLOW' | 'GREEN' | 'BLUE';
export type UrgencyKey = UrgencyLevel | 'No triage';

export interface ChipColor { bg: string; fg: string }

/** Soft pastel chips — the default look for urgency badges on lists/cards. */
export const urgencyChip: Record<UrgencyKey, ChipColor> = {
  RED: { bg: '#FCE8E8', fg: '#D23B3B' },
  YELLOW: { bg: '#FFF3E0', fg: '#C77700' },
  GREEN: { bg: '#E6F4EA', fg: '#1E7B3C' },
  BLUE: { bg: '#E7F0FF', fg: '#093095' },
  'No triage': { bg: '#EEF1FB', fg: '#8A8FA3' },
};

/** Bold solid fills — for full-width alert banners / emergency states only. */
export const urgencySolid: Record<UrgencyLevel, ChipColor> = {
  RED: { bg: '#D23B3B', fg: '#FFFFFF' },
  YELLOW: { bg: '#C77700', fg: '#FFFFFF' },
  GREEN: { bg: '#1E7B3C', fg: '#FFFFFF' },
  BLUE: { bg: '#093095', fg: '#FFFFFF' },
};

export const chipFor = (level: UrgencyKey): ChipColor =>
  urgencyChip[level] ?? urgencyChip['No triage'];
export const solidFor = (level: UrgencyLevel): ChipColor =>
  urgencySolid[level] ?? urgencySolid.BLUE;

/** Back-compat: existing triage code imports LEVEL_THEME (bold). */
export const LEVEL_THEME = urgencySolid;
