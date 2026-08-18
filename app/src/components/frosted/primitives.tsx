// Frosted Care component vocabulary (design.md §4, §6).
//
// Compose screens out of these rather than hand-rolling styles — it is what
// keeps the type scale, the hairlines and the spacing rhythm honest. Never
// introduce a colour, font, radius or effect that is not in design.md.
import React from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type TextProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Circle, Path } from 'react-native-svg';

import { colors, font, radius, serviceTints, sizes, space, type, type ServiceTint } from '@/theme/tokens';
import { Glass } from './Glass';
import { Orb } from './Orb';

/* ─── type ──────────────────────────────────────────────────────────── */

/**
 * The 11.5px uppercase label that replaces headings almost everywhere — an
 * uppercase `Next` / `Body` / `Go to` above the content, with no rule beneath.
 */
export function SectionLabel({ children, style, ...rest }: TextProps) {
  return (
    <Text style={[type.label, styles.label, style]} {...rest}>
      {children}
    </Text>
  );
}

/** The 40px greeting. ONE oversized element per screen — this or a Metric. */
export function Greeting({ children, style, ...rest }: TextProps) {
  return (
    <Text style={[type.greeting, { color: colors.ink }, style]} {...rest}>
      {children}
    </Text>
  );
}

/** A card title or a person's name. */
export function CardTitle({ small, children, style, ...rest }: TextProps & { small?: boolean }) {
  return (
    <Text style={[small ? type.cardTitleSm : type.cardTitle, { color: colors.ink }, style]} {...rest}>
      {children}
    </Text>
  );
}

export function BodyText({ medium, children, style, ...rest }: TextProps & { medium?: boolean }) {
  return (
    <Text style={[medium ? type.bodyMedText : type.bodyText, style]} {...rest}>
      {children}
    </Text>
  );
}

export function Meta({ children, style, ...rest }: TextProps) {
  return (
    <Text style={[type.meta, style]} {...rest}>
      {children}
    </Text>
  );
}

/** A hairline rule. Separation comes from these and space, never from boxes. */
export function Hairline({ soft, style }: { soft?: boolean; style?: StyleProp<ViewStyle> }) {
  return <View style={[{ height: 1, backgroundColor: soft ? colors.lineSoft : colors.line }, style]} />;
}

/* ─── the one big numeral ───────────────────────────────────────────── */

export interface Fact {
  k: string;
  v: string;
}

/** A `display:flex; gap:28` row of label/value pairs. */
export function Facts({ items, style }: { items: Fact[]; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[styles.facts, style]}>
      {items.map((f) => (
        <View key={f.k}>
          <Text style={styles.factK}>{f.k}</Text>
          <Text style={styles.factV}>{f.v}</Text>
        </View>
      ))}
    </View>
  );
}

export interface MetricBlockProps {
  label: string;
  value: string;
  /** The small two-line caption beside the numeral. */
  captionTop?: string;
  captionBottom?: string;
  captionBottomColor?: string;
  /** 0–100. Renders the 3px track with an 11px ink dot marker. */
  trackPct?: number;
  facts?: Fact[];
  style?: StyleProp<ViewStyle>;
}

/**
 * The metric block (§6) — hairlines, NOT a card: section label → 64px numeral
 * with a caption beside it → 3px track with an ink dot → facts row → closing
 * hairline. This is the screen's one oversized element; nothing else competes.
 */
export function MetricBlock({
  label,
  value,
  captionTop,
  captionBottom,
  captionBottomColor = colors.ok,
  trackPct,
  facts,
  style,
}: MetricBlockProps) {
  const pct = trackPct == null ? null : Math.max(2, Math.min(98, trackPct));
  return (
    <View style={style}>
      <SectionLabel>{label}</SectionLabel>
      <View style={styles.metricRow}>
        <Text style={[type.metric, { color: colors.ink }]}>{value}</Text>
        {captionTop || captionBottom ? (
          <View style={styles.metricCaption}>
            {captionTop ? <Text style={styles.metricCaptionTop}>{captionTop}</Text> : null}
            {captionBottom ? (
              <Text style={[styles.metricCaptionBottom, { color: captionBottomColor }]}>{captionBottom}</Text>
            ) : null}
          </View>
        ) : null}
      </View>
      {pct != null ? (
        <View style={styles.track}>
          <View style={[styles.trackDot, { left: `${pct}%` }]} />
        </View>
      ) : null}
      {facts?.length ? <Facts items={facts} style={styles.metricFacts} /> : null}
      <Hairline />
    </View>
  );
}

/* ─── chips, avatars ────────────────────────────────────────────────── */

export type ChipTone = 'ok' | 'warn' | 'mute';

const CHIP_TONES: Record<ChipTone, { bg: string; fg: string; border?: string }> = {
  ok: { bg: colors.okFill, fg: colors.okInk },
  warn: { bg: colors.warnFill, fg: colors.warnInk },
  mute: { bg: 'rgba(255,255,255,0.55)', fg: colors.body, border: colors.rim },
};

/** Status chip: tinted fill + darker text. Never a red panel. */
export function Chip({
  tone = 'mute',
  children,
  style,
  textStyle,
  testID,
}: {
  tone?: ChipTone;
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  /** For casing/tracking tweaks — the tone still owns the colours. */
  textStyle?: StyleProp<TextStyle>;
  testID?: string;
}) {
  const t = CHIP_TONES[tone];
  return (
    <View
      testID={testID}
      style={[
        styles.chip,
        { backgroundColor: t.bg },
        t.border ? { borderWidth: 1, borderColor: t.border } : null,
        style,
      ]}>
      <Text style={[styles.chipText, { color: t.fg }, textStyle]}>{children}</Text>
    </View>
  );
}

/**
 * A selectable chip — filter pills, day/time cells, wizard options.
 *
 * Unlike `Chip` (a display-only status badge) this is a 44px touch target, and
 * its selected state is INK, never a coloured tint (§1 rule 3). Three screens
 * hand-rolled this before it existed; reach for it instead.
 */
export function SelectChip({
  label,
  selected,
  onPress,
  disabled,
  style,
  testID,
  accessibilityLabel,
}: {
  label: string;
  selected?: boolean;
  onPress?: () => void;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
  accessibilityLabel?: string;
}) {
  return (
    <Pressable
      testID={testID}
      onPress={disabled ? undefined : onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ selected: !!selected, disabled: !!disabled }}
      style={({ pressed }) => [
        styles.selectChip,
        selected
          ? { backgroundColor: colors.ink, borderColor: colors.ink }
          : { backgroundColor: pressed ? 'rgba(255,255,255,0.72)' : 'rgba(255,255,255,0.55)', borderColor: colors.rim },
        disabled ? { opacity: 0.45 } : null,
        style,
      ]}>
      <Text style={[styles.selectChipText, { color: selected ? '#fff' : colors.ink }]}>{label}</Text>
    </Pressable>
  );
}

/** The single avatar treatment: accent gradient, initials in display type. */
export function Avatar({ initials, size = 46, style }: { initials: string; size?: number; style?: StyleProp<ViewStyle> }) {
  return (
    <LinearGradient
      colors={['#C9B8F5', '#8F7BD8']}
      start={{ x: 0, y: 0 }}
      end={{ x: 0.7, y: 1 }}
      style={[
        { width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center' },
        style,
      ]}>
      <Text style={{ fontFamily: font.heading, fontSize: size * 0.33, color: '#fff' }}>{initials}</Text>
    </LinearGradient>
  );
}

/* ─── buttons ───────────────────────────────────────────────────────── */

export interface ButtonProps {
  label: string;
  onPress?: () => void;
  disabled?: boolean;
  icon?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
  /** Kept so existing test selectors survive a restyle. */
  testID?: string;
}

/** Primary action. Ink, not colour (§1 rule 3). */
export function InkButton({ label, onPress, disabled, icon, style, accessibilityLabel, testID }: ButtonProps) {
  return (
    <Pressable
      testID={testID}
      onPress={disabled ? undefined : onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: !!disabled }}
      style={({ pressed }) => [
        styles.btn,
        { backgroundColor: disabled ? 'rgba(255,255,255,0.45)' : pressed ? colors.primaryMid : colors.ink },
        style,
      ]}>
      {icon}
      <Text style={[styles.btnText, { color: disabled ? colors.faint : '#fff' }]}>{label}</Text>
    </Pressable>
  );
}

/** Secondary action — glass, never a coloured or destructive fill. */
export function GhostButton({ label, onPress, disabled, icon, style, accessibilityLabel, testID }: ButtonProps) {
  return (
    <Pressable
      testID={testID}
      onPress={disabled ? undefined : onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: !!disabled }}
      style={({ pressed }) => [
        styles.btn,
        styles.btnGhost,
        { backgroundColor: pressed ? 'rgba(255,255,255,0.78)' : 'rgba(255,255,255,0.6)' },
        disabled ? { backgroundColor: 'rgba(255,255,255,0.4)', borderColor: 'rgba(255,255,255,0.6)' } : null,
        style,
      ]}>
      {icon}
      <Text style={[styles.btnText, { color: disabled ? colors.faint : colors.ink }]}>{label}</Text>
    </Pressable>
  );
}

/** Button pairs sit in a `gap: 9` row, both `flex: 1`. */
export function ButtonRow({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.btnRow, style]}>{children}</View>;
}

/* ─── inputs ────────────────────────────────────────────────────────── */

export function Field({ style, ...rest }: TextInputProps) {
  return (
    <TextInput
      placeholderTextColor={colors.muted}
      style={[styles.field, style]}
      {...rest}
    />
  );
}

/* ─── safety note ───────────────────────────────────────────────────── */

/**
 * Never a red panel (§6, §8) — a glass block with a 4px alert bar. Use this for
 * every warning, disclaimer, urgent result and rejection reason in the app.
 */
export function SafetyNote({
  children,
  style,
  testID,
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  /** Kept so existing test selectors survive a restyle. */
  testID?: string;
}) {
  return (
    <View style={[styles.safety, style]}>
      <View style={styles.safetyBar} />
      <Text testID={testID} style={styles.safetyText}>
        {children}
      </Text>
    </View>
  );
}

/* ─── progress ring ─────────────────────────────────────────────────── */

/** 48px ring, r=20.5, stroke 4, accent on a 10%-ink track, rotated -90°. */
export function ProgressRing({
  done,
  total,
  size = 48,
  style,
}: {
  done: number;
  total: number;
  size?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const r = 20.5;
  const len = 2 * Math.PI * r;
  const offset = len * (1 - (total > 0 ? done / total : 0));
  return (
    <View style={[{ width: size, height: size }, style]}>
      <Svg width={size} height={size} viewBox="0 0 48 48">
        <Circle cx={24} cy={24} r={r} fill="none" stroke="rgba(29,26,40,0.1)" strokeWidth={4} />
        <Circle
          cx={24}
          cy={24}
          r={r}
          fill="none"
          stroke={colors.accent}
          strokeWidth={4}
          strokeLinecap="round"
          strokeDasharray={len}
          strokeDashoffset={offset}
          transform="rotate(-90 24 24)"
        />
      </Svg>
      <View style={styles.ringLabel}>
        <Text style={styles.ringText}>
          {done}/{total}
        </Text>
      </View>
    </View>
  );
}

/** An open checklist item: a 20px dashed circle + a right-aligned 12px marker. */
export function TodoRow({
  text,
  mark,
  markTone,
  done,
  style,
}: {
  text: string;
  mark?: string;
  markTone?: 'warn' | 'mute';
  done?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={[styles.todoRow, style]}>
      <View style={[styles.todoCk, done ? styles.todoCkDone : null]}>
        {done ? (
          <Svg width={11} height={11} viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round">
            <Path d="M20 6 9 17l-5-5" />
          </Svg>
        ) : null}
      </View>
      <Text style={styles.todoText}>{text}</Text>
      {mark ? (
        <Text style={[styles.todoMark, { color: markTone === 'warn' ? colors.warn : colors.muted }]}>{mark}</Text>
      ) : null}
    </View>
  );
}

/* ─── service tiles ─────────────────────────────────────────────────── */

export interface ServiceTileProps {
  tint: ServiceTint;
  label: string;
  /** Receives the tint's icon stroke colour. */
  icon: (color: string) => React.ReactNode;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
}

/** A light-glass service tile. Never more than four tints on one screen (§8). */
export function ServiceTile({ tint, label, icon, onPress, style }: ServiceTileProps) {
  const t = serviceTints[tint];
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [styles.tile, { opacity: pressed ? 0.75 : 1 }, style]}>
      <LinearGradient colors={t.tile} start={{ x: 0, y: 0 }} end={{ x: 0.6, y: 1 }} style={styles.tileFill}>
        {icon(t.icon)}
        <Text style={[styles.tileLabel, { color: t.label }]}>{label}</Text>
      </LinearGradient>
    </Pressable>
  );
}

/** The 2 × 2 grid, gap 11. */
export function ServiceGrid({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.tileGrid, style]}>{children}</View>;
}

/* ─── chat ──────────────────────────────────────────────────────────── */

/** Assistant bubble: heavy glass, preceded by a 26px orb. */
export function AssistantBubble({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[styles.aiRow, style]}>
      <Orb size={26} style={styles.aiOrb} />
      <View style={styles.aiStack}>{children}</View>
    </View>
  );
}

export function AiBubble({ children }: { children: React.ReactNode }) {
  // Text children get the bubble's type; anything else (a typing spinner, a
  // nested block) is rendered as-is — a <Text> wrapper would swallow it.
  const isText = typeof children === 'string' || typeof children === 'number';
  return (
    <Glass
      level="heavy"
      radii={{ topLeft: radius.bubble, topRight: radius.bubble, bottomLeft: 8, bottomRight: radius.bubble }}
      style={styles.bubbleShadowless}>
      <View style={styles.bubblePad}>
        {isText ? <Text style={styles.bubbleText}>{children}</Text> : children}
      </View>
    </Glass>
  );
}

/** User bubble: ink, white text, tail on the right. */
export function UserBubble({ children }: { children: React.ReactNode }) {
  return (
    <View style={styles.userBubble}>
      <Text style={[styles.bubbleText, { color: '#fff' }]}>{children}</Text>
    </View>
  );
}

export function Stamp({ children }: { children: React.ReactNode }) {
  return (
    <Glass level="light" radius={radius.pill} style={styles.stamp}>
      <Text style={styles.stampText}>{children}</Text>
    </Glass>
  );
}

/** A tappable suggested prompt. */
export function Suggest({ label, onPress }: { label: string; onPress?: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label}>
      <Glass level="light" radius={radius.pill}>
        <Text style={styles.suggestText}>{label}</Text>
      </Glass>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  label: { marginBottom: space.label },

  metricRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 14, marginBottom: 18 },
  metricCaption: { paddingBottom: 5 },
  metricCaptionTop: { fontFamily: font.bodyMed, fontSize: 13, color: colors.ink },
  metricCaptionBottom: { fontFamily: font.body, fontSize: 13, marginTop: 4 },
  metricFacts: { paddingBottom: 26 },

  track: { height: 3, borderRadius: 999, backgroundColor: 'rgba(29,26,40,0.1)', marginBottom: 22 },
  trackDot: {
    position: 'absolute',
    top: -4,
    width: 11,
    height: 11,
    borderRadius: 6,
    marginLeft: -5.5,
    backgroundColor: colors.ink,
    borderWidth: 4,
    borderColor: 'rgba(255,255,255,0.6)',
  },

  facts: { flexDirection: 'row', gap: 28, flexWrap: 'wrap' },
  factK: { fontFamily: font.body, fontSize: 12, color: colors.muted },
  factV: { fontFamily: font.bodyMed, fontSize: 16, color: colors.ink, marginTop: 6 },

  chip: { paddingVertical: 5, paddingHorizontal: 11, borderRadius: 999, alignSelf: 'flex-start' },
  chipText: { fontFamily: font.bodySemi, fontSize: 12 },

  selectChip: {
    minHeight: sizes.hit,
    justifyContent: 'center',
    paddingHorizontal: 16,
    borderRadius: 999,
    borderWidth: 1,
  },
  selectChipText: { fontFamily: font.bodyMed, fontSize: 13.5, textAlign: 'center' },

  btn: {
    height: sizes.buttonHeight,
    borderRadius: sizes.buttonRadius,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 18,
  },
  btnGhost: { borderWidth: 1, borderColor: colors.rimBright },
  btnText: { ...type.button },
  btnRow: { flexDirection: 'row', gap: 9 },

  field: {
    minHeight: sizes.hit,
    borderRadius: sizes.buttonRadius,
    borderWidth: 1,
    borderColor: colors.rim,
    backgroundColor: 'rgba(255,255,255,0.5)',
    paddingHorizontal: 15,
    paddingVertical: 11,
    fontFamily: font.body,
    fontSize: 14.5,
    color: colors.ink,
  },

  safety: {
    flexDirection: 'row',
    gap: 11,
    padding: 13,
    paddingHorizontal: 15,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.4)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.7)',
  },
  safetyBar: { width: 4, borderRadius: 999, backgroundColor: colors.alert, alignSelf: 'stretch' },
  safetyText: { flex: 1, fontFamily: font.body, fontSize: 12.5, lineHeight: 19, color: '#6F6B80' },

  ringLabel: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
  ringText: { fontFamily: font.heading, fontSize: 13, color: colors.ink },

  todoRow: { flexDirection: 'row', alignItems: 'center', gap: 13, minHeight: 24 },
  todoCk: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: '#BFB9D0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  todoCkDone: { borderWidth: 0, borderStyle: 'solid', backgroundColor: colors.ink },
  todoText: { flex: 1, fontFamily: font.body, fontSize: 15, color: colors.ink },
  todoMark: { fontFamily: font.bodyMed, fontSize: 12 },

  tileGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 11 },
  tile: { flexGrow: 1, flexBasis: '46%', borderRadius: radius.tile, overflow: 'hidden', borderWidth: 1, borderColor: 'rgba(255,255,255,0.7)' },
  tileFill: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 17, paddingHorizontal: 16 },
  tileLabel: { fontFamily: font.bodySemi, fontSize: 14, flexShrink: 1 },

  aiRow: { flexDirection: 'row', gap: 10, maxWidth: '92%' },
  aiOrb: { marginTop: 3 },
  aiStack: { flex: 1, gap: 11, alignItems: 'flex-start' },
  bubbleShadowless: { shadowOpacity: 0.12 },
  bubblePad: { paddingVertical: 15, paddingHorizontal: 17 },
  bubbleText: { fontFamily: font.body, fontSize: 14.5, lineHeight: 22, color: colors.ink },
  userBubble: {
    alignSelf: 'flex-end',
    maxWidth: '82%',
    borderTopLeftRadius: radius.bubble,
    borderTopRightRadius: radius.bubble,
    borderBottomRightRadius: 8,
    borderBottomLeftRadius: radius.bubble,
    backgroundColor: colors.ink,
    paddingVertical: 14,
    paddingHorizontal: 17,
  },
  stamp: { alignSelf: 'center' },
  stampText: { fontFamily: font.body, fontSize: 11.5, color: colors.muted, paddingVertical: 5, paddingHorizontal: 12 },
  suggestText: {
    fontFamily: font.bodyMed,
    fontSize: 13,
    color: colors.accentDeep,
    paddingVertical: 12,
    paddingHorizontal: 16,
  },
});
