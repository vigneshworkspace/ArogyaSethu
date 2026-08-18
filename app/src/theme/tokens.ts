// Shared design tokens — FROSTED CARE (see design.md at the repo root).
//
// Import these instead of hardcoding hex/sizes so every screen stays visually
// consistent. The export shape is deliberately unchanged from the old Royal
// Blue system, so re-toning happens here rather than in 45 route files.
//
// Three rules govern every screen (design.md §1):
//   1. Glass is earned — 2–4 glass elements per screen, max.
//   2. One big thing — one 40px greeting OR one 64px numeral, never both.
//   3. Ink, not colour, for actions — primary buttons are near-black.
//
// `colors.primary` is INK on purpose: it is what the old screens paint their
// primary buttons and icon strokes with, so rule 3 applies app-wide for free.
// Reach for `accent`/`accentSoft` when you genuinely need the violet.
export const colors = {
  primary: '#1D1A28', // ink — primary actions, icon strokes, headings
  primaryMid: '#2A2638', // ink, pressed
  ink: '#1D1A28',
  body: '#7C7890', // secondary body copy
  muted: '#8E8AA0', // labels, placeholders
  faint: '#B4B0C4',
  bg: '#F2F2F5', // flat fallback; <FrostedCanvas> paints the real gradient
  bgTop: '#F7F7F9',
  bgDeep: '#EDEDF1',
  surface: 'rgba(255,255,255,0.55)', // un-migrated cards read as glass, not white
  line: 'rgba(29,26,40,0.09)', // hairline
  lineSoft: 'rgba(29,26,40,0.07)', // hairline, list rows
  rim: 'rgba(255,255,255,0.8)', // glass edge
  rimBright: 'rgba(255,255,255,0.9)',

  accent: '#8F7BD8', // progress rings, bar fills
  accentInk: '#7B69B8', // small accent text / links
  accentDeep: '#463A76',

  ok: '#4E9C7F',
  okFill: 'rgba(227,243,236,0.85)',
  okInk: '#2C7C60',
  warn: '#C08541',
  warnFill: 'rgba(251,241,227,0.85)',
  warnInk: '#8A5D1B',
  // The alert accent is a 4px BAR only — never a red panel (design.md §8).
  alert: '#D98C7F',
  danger: '#D98C7F',
} as const;

export const gradients = {
  // The design has exactly ONE avatar/mark treatment (§6). Both badge keys map
  // to it so old screens converge; initials on it are always WHITE.
  doctorBadge: ['#C9B8F5', '#8F7BD8'] as const,
  patientBadge: ['#C9B8F5', '#8F7BD8'] as const,
  /** Pearl canvas, top → bottom (§2). */
  canvas: ['#F7F7F9', '#F2F2F5', '#EDEDF1'] as const,
  canvasLocations: [0, 0.52, 1] as const,
} as const;

// Service tints — always this set, always this pairing of tile, icon stroke and
// label (§3). Extend only if a new service is genuinely needed, and never put
// more than four on one screen.
export const serviceTints = {
  doctors: { tile: ['rgba(243,238,251,0.8)', 'rgba(232,226,247,0.62)'] as const, icon: '#7B69B8', label: '#463A76' },
  meds: { tile: ['rgba(251,241,227,0.8)', 'rgba(247,231,210,0.62)'] as const, icon: '#C08541', label: '#8A5D1B' },
  records: { tile: ['rgba(233,240,250,0.8)', 'rgba(219,230,246,0.62)'] as const, icon: '#4E7BB8', label: '#33578A' },
  labs: { tile: ['rgba(232,243,238,0.8)', 'rgba(216,236,227,0.62)'] as const, icon: '#3C8F76', label: '#2A6B57' },
  /** Untinted, for the fifth item once the four tints are spent. */
  plain: { tile: ['rgba(255,255,255,0.5)', 'rgba(255,255,255,0.42)'] as const, icon: '#8E8AA0', label: '#1D1A28' },
} as const;

export type ServiceTint = keyof typeof serviceTints;

// Display / names / numerals are League Spartan 600. Everything else is
// Poppins 400–600 (§4). The old `heading`/`body` keys keep their names so
// existing screens pick the new faces up without edits.
export const font = {
  heading: 'LeagueSpartan_600SemiBold',
  headingXl: 'LeagueSpartan_600SemiBold',
  body: 'Poppins_400Regular',
  bodyMed: 'Poppins_500Medium',
  bodySemi: 'Poppins_600SemiBold',
} as const;

// The type scale from §4. Use these rather than ad-hoc sizes.
export const type = {
  greeting: { fontFamily: font.heading, fontSize: 40, lineHeight: 38, letterSpacing: -1.2 },
  metric: { fontFamily: font.heading, fontSize: 64, lineHeight: 52, letterSpacing: -2.6 },
  cardTitle: { fontFamily: font.heading, fontSize: 21, letterSpacing: -0.42 },
  cardTitleSm: { fontFamily: font.heading, fontSize: 19, letterSpacing: -0.38 },
  label: { fontFamily: font.body, fontSize: 11.5, letterSpacing: 1.27, textTransform: 'uppercase' as const, color: colors.muted },
  // Small non-uppercase label — tab bars and other dense chrome, where the
  // uppercase tracking of `label` would blow out a word like "Appointments".
  tabLabel: { fontFamily: font.bodyMed, fontSize: 11.5, lineHeight: 14 },
  bodyText: { fontFamily: font.body, fontSize: 15, color: colors.ink },
  bodyMedText: { fontFamily: font.bodyMed, fontSize: 15, color: colors.ink },
  meta: { fontFamily: font.body, fontSize: 13, color: colors.body },
  caption: { fontFamily: font.body, fontSize: 12, color: colors.body },
  button: { fontFamily: font.bodyMed, fontSize: 14 },
} as const;

// Consistent chrome sizing.
export const sizes = {
  headerHeight: 56,
  headerHPad: 16,
  backButton: 44, // hit targets never below 44 (§8)
  tabBarHeight: 62,
  tabBarRadius: 24,
  tabIcon: 46,
  screenHPad: 26, // §7 scroll padding
  hit: 44,
  buttonHeight: 44,
  buttonRadius: 14,
  pillHeight: 58,
  composerHeight: 60,
} as const;

// Vertical rhythm (§7): 34 between sections, 46 before a new major idea,
// 16–18 between a section label and its content, 20 inside glass panels.
export const space = {
  section: 34,
  major: 46,
  label: 16,
  labelWide: 18,
  glass: 20,
  row: 16,
} as const;

// Radii (§5).
export const radius = {
  glass: 28,
  glassSoft: 26,
  tile: 20,
  button: 14,
  bubble: 22,
  pill: 999,
} as const;
