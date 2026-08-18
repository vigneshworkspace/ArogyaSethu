// Frosted Care — the design system's component vocabulary (spec: design.md).
//
// Build every screen out of these. Tokens live in `@/theme/tokens`.
//
//   1. Glass is earned — 2–4 glass elements per screen, max.
//   2. One big thing — one <Greeting> OR one <MetricBlock>, never both.
//   3. Ink, not colour, for actions — <InkButton>, never a coloured fill.
export { FrostedCanvas, FrostedScrim } from './FrostedCanvas';
export { Glass, type GlassLevel, type GlassProps } from './Glass';
export { Orb, AssistantPill, type AssistantPillProps } from './Orb';
export {
  SectionLabel,
  Greeting,
  CardTitle,
  BodyText,
  Meta,
  Hairline,
  Facts,
  MetricBlock,
  Chip,
  SelectChip,
  Avatar,
  InkButton,
  GhostButton,
  ButtonRow,
  Field,
  SafetyNote,
  ProgressRing,
  TodoRow,
  ServiceTile,
  ServiceGrid,
  AssistantBubble,
  AiBubble,
  UserBubble,
  Stamp,
  Suggest,
  type ButtonProps,
  type ChipTone,
  type Fact,
  type MetricBlockProps,
  type ServiceTileProps,
} from './primitives';
