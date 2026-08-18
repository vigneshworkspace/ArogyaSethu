// "Pain Area" — mark where it hurts on an interactive 3D body, then carry the
// compact pain payload into triage.
//
// Frosted Care: the old full-bleed blue background and its blue fade are gone.
// <BodyModel3D> clears its GL buffer to fully transparent black
// (setClearColor(0x000000, 0) with gl.alpha) on both the native and web
// variants, so the pearl canvas is a safe backdrop — the lit mesh reads against
// it without any opaque panel behind the canvas. The bottom sheet is the screen's
// single glass element; severity colours survive only as ≤10px legend dots that
// match the on-body markers.
import React, { useCallback, useState } from 'react';
import { View, StyleSheet, Pressable, Text } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import Svg, { Path } from 'react-native-svg';
import { painLevels } from '../../src/data/patient-mock-screens';
import { ScreenHeader } from '@/components/ScreenHeader';
import BodyModel3D from '@/components/BodyModel3D';
import {
  BodyText,
  Chip,
  FrostedCanvas,
  FrostedScrim,
  GhostButton,
  Glass,
  Greeting,
  InkButton,
  Meta,
} from '@/components/frosted';
import {
  levelLabelFor,
  markerColorForLevel,
  type PainPoint,
} from '@/components/BodyModel3D.shared';
import { colors, font, radius, sizes, space } from '@/theme/tokens';
import { loadPainPoints, savePainPoints } from '@/triage/painAttachment';

export default function TriagePainScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  // Selected pain level (1..5), applied to the next tap. Defaults to 03.
  const [level, setLevel] = useState(3);
  // All pain points placed on the 3D body (source of the doctor payload).
  // Seeded from — and written straight back to — the persisted store, so
  // marks survive leaving the screen, backgrounding, and a reload.
  const [points, setPoints] = useState<PainPoint[]>(loadPainPoints);

  // One writer for every mutation, so no path can update the markers on screen
  // without also persisting them.
  const commit = useCallback((next: (prev: PainPoint[]) => PainPoint[]) => {
    setPoints((prev) => {
      const updated = next(prev);
      savePainPoints(updated);
      return updated;
    });
  }, []);

  const addPoint = useCallback((p: PainPoint) => commit((prev) => [...prev, p]), [commit]);
  const removePoint = useCallback(
    (id: string) => commit((prev) => prev.filter((x) => x.id !== id)),
    [commit],
  );
  const clearAll = useCallback(() => commit(() => []), [commit]);

  // The points are already stored, so triage picks them up on its own (as an
  // attached chip that rides along with the concluded session).
  const onNext = useCallback(() => {
    router.push('/(patient)/triage');
  }, [router]);

  const count = points.length;

  return (
    <FrostedCanvas>

      {/* Background: interactive 3D human body (drag to rotate, tap to pinpoint,
          slow auto-rotate). The GL clear colour is transparent, so the pearl
          canvas and its ambient orbs show through — no panel needed. */}
      <View style={styles.bodyBackground}>
        <BodyModel3D level={level} points={points} onAddPoint={addPoint} onRemovePoint={removePoint} />
      </View>

      {/* Fades the canvas out behind the sheet instead of colliding with it (§2). */}
      <FrostedScrim height={260} />

      {/* box-none: empty middle passes touches through to the 3D canvas behind,
          while the header + sheet keep their own hit targets. */}
      <View style={[styles.content, { paddingTop: insets.top }]} pointerEvents="box-none">

        {/* Top Area */}
        <ScreenHeader title="Pain Area" />

        {/* Empty-state hint — tapping the body places a colour-coded marker. */}
        {count === 0 && (
          <View style={styles.hint} pointerEvents="none">
            <Chip tone="mute">Tap the body to mark where it hurts</Chip>
          </View>
        )}

        {/* Bottom Sheet — the screen's one glass element. */}
        <Glass level="heavy" style={[styles.sheet, { marginBottom: Math.max(16, insets.bottom) }]}>
          <View style={styles.sheetPad}>
            {/* The one oversized element (§1 rule 2). */}
            <Greeting>Pain Amount</Greeting>

            <View style={styles.countRow}>
              <Meta style={styles.countText}>
                {count} point{count === 1 ? '' : 's'} marked
              </Meta>
              {count > 0 && (
                <GhostButton
                  label="Clear all"
                  onPress={clearAll}
                  accessibilityLabel="Clear all pain points"
                  style={styles.clearBtn}
                />
              )}
            </View>

            {/* Level picker. Selected is an ink fill with white text; the small
                dot is the legend for the on-body marker colour. */}
            <View style={styles.painLevelsRow}>
              {painLevels.map((p, i) => {
                const value = i + 1;
                const active = value === level;
                return (
                  <Pressable
                    key={i}
                    onPress={() => setLevel(value)}
                    accessibilityRole="button"
                    accessibilityLabel={`Pain level ${p.n}, ${levelLabelFor(value)}`}
                    accessibilityState={{ selected: active }}
                    style={[styles.painTile, active && styles.painTileActive]}
                  >
                    <View style={[styles.painDot, { backgroundColor: markerColorForLevel(value) }]} />
                    <Text style={[styles.painTileText, active && styles.painTileTextActive]}>
                      {p.n}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <View style={styles.sheetBottomRow}>
              <View style={styles.levelCaption}>
                <BodyText medium>{levelLabelFor(level)}</BodyText>
                <Meta>pain amount</Meta>
              </View>
              <InkButton
                label="Next"
                onPress={onNext}
                accessibilityLabel="Next"
                icon={
                  <Svg width={17} height={17} viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
                    <Path d="M5 12h13M12 5l7 7-7 7" />
                  </Svg>
                }
                style={styles.nextButton}
              />
            </View>

          </View>
        </Glass>

      </View>
    </FrostedCanvas>
  );
}

const styles = StyleSheet.create({
  bodyBackground: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, overflow: 'hidden' },
  content: { flex: 1 },
  hint: { position: 'absolute', top: 96, left: 0, right: 0, alignItems: 'center' },

  sheet: { marginTop: 'auto', marginHorizontal: 16 },
  sheetPad: { padding: space.glass, paddingTop: 22 },

  countRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    minHeight: sizes.hit,
    marginTop: space.label,
  },
  countText: { flex: 1 },
  clearBtn: { paddingHorizontal: 14 },

  painLevelsRow: { flexDirection: 'row', gap: 8, marginTop: space.section },
  painTile: {
    flex: 1,
    minHeight: 58,
    borderRadius: radius.button,
    borderWidth: 1,
    borderColor: colors.rim,
    backgroundColor: 'rgba(255,255,255,0.5)',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  painTileActive: { backgroundColor: colors.ink, borderColor: colors.ink },
  painDot: { width: 8, height: 8, borderRadius: 4 },
  painTileText: { fontFamily: font.bodySemi, fontSize: 14, color: colors.ink },
  painTileTextActive: { color: '#fff' },

  sheetBottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    marginTop: space.section,
  },
  levelCaption: { flex: 1, minWidth: 0 },
  nextButton: { paddingHorizontal: 22 },
});
