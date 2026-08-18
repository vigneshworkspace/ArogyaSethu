// Doctor Prescribe — Frosted Care (design.md).
//
// The ONE oversized element is the 64px <MetricBlock> numeral counting the
// medicines on this prescription; the old "For Ravi Menon · Cardiac follow-up"
// caption is demoted into its <Facts> row (§1 rule 2, §6).
//
// Glass is earned by exactly one block on the canvas: the prescription builder
// itself — one soft panel holding every medicine line, hairline-separated, never
// a card per line (§8). Nearby pharmacy stock is bare on the canvas; low and
// out-of-stock read as <Chip tone="warn">, never an amber or red panel.
import React, { useMemo, useState } from 'react';
import {
  View,
  Text,
  Pressable,
  ScrollView,
  StyleSheet,
  Modal,
  Alert,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import Svg, { Path, Circle } from 'react-native-svg';

import { pharmacyOptions } from '../../src/data/provider-mock-screens';
import {
  medicineCatalog,
  defaultMedicine,
  type CatalogMedicine,
  type MedicineForm,
} from '../../src/data/medicine-catalog';
import { ScreenHeader } from '@/components/ScreenHeader';
import {
  CardTitle,
  Chip,
  Field,
  FrostedCanvas,
  FrostedScrim,
  GhostButton,
  Glass,
  Hairline,
  InkButton,
  MetricBlock,
  Meta,
  SectionLabel,
  type ChipTone,
} from '@/components/frosted';
import { colors, font, radius, sizes, space, type } from '@/theme/tokens';

// Nearby-stock status in the Frosted vocabulary: available reads `ok`, and both
// low and out read `warn` — the label text keeps the distinction, so neither
// becomes a red or amber panel (§8).
const STOCK_TONE: Record<string, ChipTone> = { ok: 'ok', low: 'warn', out: 'warn' };

// Frequency picker options. `perDay` drives the auto quantity estimate; `short`
// is the compact label shown in the segmented control.
const FREQUENCIES = [
  { key: 'Once', perDay: 1, short: '1×' },
  { key: 'Twice', perDay: 2, short: '2×' },
  { key: 'Thrice', perDay: 3, short: '3×' },
  { key: '4x daily', perDay: 4, short: '4×' },
] as const;
type Frequency = (typeof FREQUENCIES)[number]['key'];

// One prescribed medicine, fully editable inline.
type LineItem = {
  id: string;
  name: string;
  form: MedicineForm;
  category: string;
  dosageAmount: string; // units per dose, e.g. "1"
  frequency: Frequency;
  durationDays: number;
  quantity: number; // auto-derived unless the doctor overrides it
  quantityManual: boolean;
  notes: string;
};

const toInt = (s: string) => {
  const n = parseInt(s, 10);
  return Number.isFinite(n) ? n : 0;
};
const perDayOf = (f: Frequency) => FREQUENCIES.find((x) => x.key === f)?.perDay ?? 1;
// Rough dispense estimate: units/dose × doses/day × days (min 1).
const autoQty = (it: Pick<LineItem, 'dosageAmount' | 'frequency' | 'durationDays'>) =>
  Math.max(1, toInt(it.dosageAmount) * perDayOf(it.frequency) * it.durationDays);

let idSeq = 0;
const makeLine = (med: CatalogMedicine): LineItem => {
  idSeq += 1;
  const base = {
    id: `rx-${Date.now()}-${idSeq}`,
    name: med.name,
    form: med.form,
    category: med.category,
    dosageAmount: '1',
    frequency: 'Thrice' as Frequency,
    durationDays: 7,
    quantity: 0,
    quantityManual: false,
    notes: '',
  };
  return { ...base, quantity: autoQty(base) };
};

const PillGlyph = ({ color, size = 19 }: { color: string; size?: number }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round">
    <Path d="M10.5 20.5a5 5 0 0 1-7-7l7-7a5 5 0 0 1 7 7z" />
    <Path d="m8.5 8.5 7 7" />
  </Svg>
);

// Small +/− stepper used for dosage and duration. Both taps carry ≥44px of hit
// area via hitSlop even though the glyph box is smaller (§8).
function Stepper({
  value,
  onChange,
  min = 1,
  max = 99,
  suffix,
}: {
  value: number;
  onChange: (next: number) => void;
  min?: number;
  max?: number;
  suffix?: string;
}) {
  return (
    <View style={styles.stepper}>
      <Pressable
        style={styles.stepBtn}
        hitSlop={10}
        onPress={() => onChange(Math.max(min, value - 1))}
        accessibilityRole="button"
        accessibilityLabel="Decrease">
        <Text style={styles.stepBtnText}>−</Text>
      </Pressable>
      <Text style={styles.stepValue}>
        {value}
        {suffix ?? ''}
      </Text>
      <Pressable
        style={styles.stepBtn}
        hitSlop={10}
        onPress={() => onChange(Math.min(max, value + 1))}
        accessibilityRole="button"
        accessibilityLabel="Increase">
        <Text style={styles.stepBtnText}>+</Text>
      </Pressable>
    </View>
  );
}

export default function DoctorPrescribeScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();

  // Start with one sensible default so the screen is never empty, but the
  // doctor can change or remove everything.
  const [items, setItems] = useState<LineItem[]>(() => [makeLine(defaultMedicine)]);
  const [focusedId, setFocusedId] = useState<string | null>(null);
  const [pickerFor, setPickerFor] = useState<string | null>(null);
  const [search, setSearch] = useState('');

  const focused = items.find((i) => i.id === focusedId) ?? items[0];

  // Patch a line; re-derive quantity from dosage/frequency/duration unless the
  // patch is itself a manual quantity edit or the quantity was already pinned.
  const updateItem = (id: string, patch: Partial<LineItem>) =>
    setItems((prev) =>
      prev.map((it) => {
        if (it.id !== id) return it;
        const next = { ...it, ...patch };
        if (!('quantity' in patch) && !next.quantityManual) {
          next.quantity = autoQty(next);
        }
        return next;
      }),
    );

  const addItem = () => {
    const line = makeLine(defaultMedicine);
    setItems((prev) => [...prev, line]);
    setFocusedId(line.id);
  };

  const removeItem = (id: string) =>
    setItems((prev) => {
      const next = prev.filter((it) => it.id !== id);
      if (focusedId === id) setFocusedId(next[0]?.id ?? null);
      return next;
    });

  const openPicker = (id: string) => {
    setFocusedId(id);
    setPickerFor(id);
    setSearch('');
  };

  const pickMedicine = (med: CatalogMedicine) => {
    if (pickerFor) {
      updateItem(pickerFor, { name: med.name, form: med.form, category: med.category });
    }
    setPickerFor(null);
  };

  const results = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return medicineCatalog;
    return medicineCatalog.filter(
      (m) => m.name.toLowerCase().includes(q) || m.category.toLowerCase().includes(q),
    );
  }, [search]);

  const sendPrescription = () => {
    if (items.length === 0) return;
    const payload = {
      patient: 'Ravi Menon',
      context: 'Cardiac follow-up',
      createdAt: new Date().toISOString(),
      items: items.map((it) => ({
        name: it.name,
        form: it.form,
        category: it.category,
        dosageAmount: it.dosageAmount,
        frequency: it.frequency,
        durationDays: it.durationDays,
        quantity: it.quantity,
        notes: it.notes.trim() || undefined,
      })),
    };
    // DEMO_BYPASS: no backend is wired to this screen — build the payload and
    // confirm locally instead of POSTing anywhere.
    console.log('Prescription payload', JSON.stringify(payload, null, 2));
    const n = payload.items.length;
    Alert.alert(
      'Prescription sent',
      `${n} item${n === 1 ? '' : 's'} sent for Ravi Menon.`,
      [{ text: 'OK', onPress: () => (router.canGoBack() ? router.back() : router.replace('/(doctor)')) }],
    );
  };

  return (
    <FrostedCanvas style={{ paddingTop: insets.top }}>
      <ScreenHeader title="Prescribe" />

      <ScrollView
        style={styles.content}
        contentContainerStyle={styles.scrollInner}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}>
        {/* ── the ONE oversized element ────────────────────────────── */}
        <MetricBlock
          label="Prescription"
          value={String(items.length)}
          captionTop="Medicines"
          captionBottom="on this script"
          captionBottomColor={colors.body}
          facts={[
            { k: 'Patient', v: 'Ravi Menon' },
            { k: 'Context', v: 'Cardiac follow-up' },
          ]}
          style={styles.metric}
        />

        {/* ── the one primary object, on glass: the builder ───────── */}
        <SectionLabel>Medicines</SectionLabel>
        <Glass level="soft" padding={space.glass}>
          {items.length === 0 ? (
            <View style={styles.emptyState}>
              <PillGlyph color={colors.muted} size={26} />
              <Text style={styles.emptyTitle}>No medicines yet</Text>
              <Meta style={styles.emptyHint}>Add at least one medicine to build this prescription.</Meta>
            </View>
          ) : (
            items.map((item, idx) => (
              <View key={item.id}>
                {idx > 0 ? <Hairline soft style={styles.lineRule} /> : null}

                {/* Line header: index + remove */}
                <View style={styles.lineHead}>
                  <SectionLabel style={styles.tightLabel}>Medicine {idx + 1}</SectionLabel>
                  <Pressable
                    style={styles.removeBtn}
                    hitSlop={8}
                    onPress={() => removeItem(item.id)}
                    accessibilityRole="button"
                    accessibilityLabel={`Remove medicine ${idx + 1}`}>
                    <Svg width={17} height={17} viewBox="0 0 24 24" fill="none" stroke={colors.muted} strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round">
                      <Path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                      <Path d="M10 11v6M14 11v6" />
                    </Svg>
                  </Pressable>
                </View>

                {/* Medicine selector — a hairline picker row, not an ink slab */}
                <Pressable
                  style={styles.medicineSelector}
                  onPress={() => openPicker(item.id)}
                  accessibilityRole="button"
                  accessibilityLabel={`Change medicine ${idx + 1}, currently ${item.name}`}>
                  <PillGlyph color={colors.accentInk} />
                  <View style={styles.medInfo}>
                    <CardTitle small numberOfLines={1}>
                      {item.name}
                    </CardTitle>
                    <Meta numberOfLines={1} style={styles.medSubtitle}>
                      {item.form} · {item.category}
                    </Meta>
                  </View>
                  <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke={colors.faint} strokeWidth={2} strokeLinecap="round">
                    <Path d="M6 9l6 6 6-6" />
                  </Svg>
                </Pressable>

                {/* Dosage + duration steppers */}
                <View style={styles.fieldRow}>
                  <View style={styles.fieldBlock}>
                    <Text style={styles.fieldLabel}>Dosage (units)</Text>
                    <Stepper
                      value={toInt(item.dosageAmount)}
                      min={1}
                      max={20}
                      onChange={(v) => updateItem(item.id, { dosageAmount: String(v) })}
                    />
                  </View>
                  <View style={styles.fieldBlock}>
                    <Text style={styles.fieldLabel}>Duration</Text>
                    <Stepper
                      value={item.durationDays}
                      min={1}
                      max={90}
                      suffix="d"
                      onChange={(v) => updateItem(item.id, { durationDays: v })}
                    />
                  </View>
                </View>

                {/* Frequency segmented control — active is ink, never colour */}
                <Text style={styles.fieldLabel}>Frequency</Text>
                <View style={styles.segment}>
                  {FREQUENCIES.map((f) => {
                    const active = item.frequency === f.key;
                    return (
                      <Pressable
                        key={f.key}
                        style={[styles.segmentItem, active && styles.segmentItemActive]}
                        accessibilityRole="button"
                        accessibilityState={{ selected: active }}
                        accessibilityLabel={`${f.key} daily`}
                        onPress={() => updateItem(item.id, { frequency: f.key })}>
                        <Text style={[styles.segmentText, active && styles.segmentTextActive]}>{f.short}</Text>
                      </Pressable>
                    );
                  })}
                </View>
                <Meta style={styles.segmentCaption}>doses per day</Meta>

                {/* Quantity (auto, editable) */}
                <View style={styles.qtyRow}>
                  <View style={styles.qtyLabelWrap}>
                    <Text style={styles.fieldLabel}>Quantity</Text>
                    {item.quantityManual ? (
                      <Pressable
                        hitSlop={14}
                        accessibilityRole="button"
                        accessibilityLabel="Reset quantity to the automatic estimate"
                        onPress={() =>
                          updateItem(item.id, { quantity: autoQty(item), quantityManual: false })
                        }>
                        <Text style={styles.autoReset}>Reset to auto</Text>
                      </Pressable>
                    ) : (
                      <Chip tone="mute" style={styles.autoChip}>
                        Auto
                      </Chip>
                    )}
                  </View>
                  <Field
                    style={styles.qtyInput}
                    value={String(item.quantity)}
                    keyboardType="number-pad"
                    accessibilityLabel={`Quantity for ${item.name}`}
                    onChangeText={(t) => {
                      const digits = t.replace(/[^0-9]/g, '');
                      updateItem(item.id, { quantity: toInt(digits), quantityManual: true });
                    }}
                  />
                </View>

                {/* Optional notes */}
                <Text style={styles.fieldLabel}>Notes (optional)</Text>
                <Field
                  style={styles.notesInput}
                  value={item.notes}
                  placeholder="e.g. after food"
                  accessibilityLabel={`Notes for ${item.name}`}
                  onChangeText={(t) => updateItem(item.id, { notes: t })}
                  multiline
                />
              </View>
            ))
          )}

          {/* Add medicine */}
          <GhostButton
            label="Add medicine"
            onPress={addItem}
            style={styles.addBtn}
            icon={
              <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke={colors.ink} strokeWidth={2.2} strokeLinecap="round">
                <Path d="M12 5v14M5 12h14" />
              </Svg>
            }
          />
        </Glass>

        {/* ── nearby stock: bare on the canvas, hairline rows ─────── */}
        {focused && (
          <>
            <View style={styles.pharmacyHead}>
              <SectionLabel style={styles.tightLabel}>Pharmacy stock nearby</SectionLabel>
            </View>
            <Meta style={styles.pharmacySub}>Availability for {focused.name}</Meta>
            {pharmacyOptions.map((p, i) => (
              <View key={i}>
                <View style={styles.pharmacyRow}>
                  <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke={colors.muted} strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round">
                    <Path d="M3 9l1-5h16l1 5M4 9h16v11H4zM9 13h6" />
                  </Svg>
                  <View style={styles.pharmacyInfo}>
                    <CardTitle small numberOfLines={1}>
                      {p.name}
                    </CardTitle>
                    <Meta style={styles.pharmacyDist}>{p.dist} away</Meta>
                  </View>
                  <Chip tone={STOCK_TONE[p.status] ?? 'mute'}>{p.stock}</Chip>
                </View>
                <Hairline soft />
              </View>
            ))}
          </>
        )}
      </ScrollView>

      {/* Bottom send action */}
      <FrostedScrim height={150} />
      <View style={[styles.bottomSection, { paddingBottom: Math.max(26, insets.bottom) }]}>
        <InkButton
          label="Send Prescription"
          onPress={sendPrescription}
          disabled={items.length === 0}
          accessibilityLabel={`Send prescription with ${items.length} medicine${items.length === 1 ? '' : 's'}`}
          icon={
            items.length > 0 ? (
              <View style={styles.sendCount}>
                <Text style={styles.sendCountText}>{items.length}</Text>
              </View>
            ) : undefined
          }
        />
      </View>

      {/* Medicine picker */}
      <Modal visible={pickerFor !== null} transparent animationType="slide" onRequestClose={() => setPickerFor(null)}>
        <Pressable
          style={styles.modalBackdrop}
          accessibilityRole="button"
          accessibilityLabel="Close medicine picker"
          onPress={() => setPickerFor(null)}>
          <Pressable style={styles.modalSheetWrap} onPress={() => {}}>
            <Glass
              level="heavy"
              radii={{ topLeft: radius.glass, topRight: radius.glass, bottomLeft: 0, bottomRight: 0 }}>
              <View style={styles.modalSheet}>
                <View style={styles.sheetHandle} />
                <SectionLabel>Select medicine</SectionLabel>
                <Glass level="light" radius={radius.pill} style={styles.searchBox}>
                  <View style={styles.searchInner}>
                    <Svg width={17} height={17} viewBox="0 0 24 24" fill="none" stroke={colors.muted} strokeWidth={1.9} strokeLinecap="round">
                      <Circle cx={11} cy={11} r={7} />
                      <Path d="m20 20-3-3" />
                    </Svg>
                    <Field
                      style={styles.searchInput}
                      placeholder="Search medicines"
                      value={search}
                      onChangeText={setSearch}
                      autoCorrect={false}
                      autoFocus
                    />
                  </View>
                </Glass>
                <ScrollView style={styles.resultList} keyboardShouldPersistTaps="handled">
                  {results.length === 0 ? (
                    <Meta style={styles.noResults}>No medicines match “{search}”.</Meta>
                  ) : (
                    results.map((m) => (
                      <View key={m.id}>
                        <Pressable
                          style={styles.resultRow}
                          accessibilityRole="button"
                          accessibilityLabel={`${m.name}, ${m.form}, ${m.category}`}
                          onPress={() => pickMedicine(m)}>
                          <PillGlyph color={colors.accentInk} size={17} />
                          <View style={styles.resultInfo}>
                            <CardTitle small numberOfLines={1}>
                              {m.name}
                            </CardTitle>
                            <Meta style={styles.resultMeta}>
                              {m.form} · {m.category}
                            </Meta>
                          </View>
                        </Pressable>
                        <Hairline soft />
                      </View>
                    ))
                  )}
                </ScrollView>
              </View>
            </Glass>
          </Pressable>
        </Pressable>
      </Modal>
    </FrostedCanvas>
  );
}

const styles = StyleSheet.create({
  content: { flex: 1 },
  scrollInner: { paddingHorizontal: sizes.screenHPad, paddingTop: 20, paddingBottom: 160 },

  metric: { marginBottom: space.section },

  // Medicine lines inside the single builder panel.
  lineRule: { marginVertical: 22 },
  lineHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 },
  tightLabel: { marginBottom: 0 },
  removeBtn: { width: sizes.hit, height: sizes.hit, alignItems: 'center', justifyContent: 'flex-end' },

  medicineSelector: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 13,
    minHeight: sizes.hit,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: colors.lineSoft,
  },
  medInfo: { flex: 1, minWidth: 0 },
  medSubtitle: { marginTop: 3 },

  fieldRow: { flexDirection: 'row', gap: 12 },
  fieldBlock: { flex: 1 },
  fieldLabel: { ...type.label, marginTop: 16, marginBottom: 8 },

  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: 'rgba(255,255,255,0.5)',
    borderRadius: radius.button,
    borderWidth: 1,
    borderColor: colors.rim,
    paddingHorizontal: 6,
    height: sizes.buttonHeight,
  },
  stepBtn: { width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  stepBtnText: { fontFamily: font.bodyMed, fontSize: 19, color: colors.ink, lineHeight: 22 },
  stepValue: { fontFamily: font.heading, fontSize: 16, color: colors.ink, minWidth: 34, textAlign: 'center' },

  segment: {
    flexDirection: 'row',
    borderRadius: radius.button,
    borderWidth: 1,
    borderColor: colors.rim,
    backgroundColor: 'rgba(255,255,255,0.5)',
    padding: 4,
    gap: 4,
  },
  segmentItem: { flex: 1, height: sizes.hit, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  segmentItemActive: { backgroundColor: colors.ink },
  segmentText: { fontFamily: font.bodyMed, fontSize: 14, color: colors.body },
  segmentTextActive: { color: '#FFFFFF' },
  segmentCaption: { fontSize: 12, marginTop: 7 },

  qtyRow: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12 },
  qtyLabelWrap: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1, flexWrap: 'wrap' },
  autoChip: { marginTop: 14 },
  autoReset: { fontFamily: font.bodyMed, fontSize: 13, color: colors.accentInk, marginTop: 16 },
  qtyInput: { width: 88, textAlign: 'center', fontFamily: font.heading, fontSize: 16 },

  notesInput: { minHeight: 58, textAlignVertical: 'top' },

  addBtn: { marginTop: 22 },

  // Empty state — hairline calm, no white card.
  emptyState: { alignItems: 'center', paddingVertical: 18, gap: 10 },
  emptyTitle: { ...type.bodyMedText },
  emptyHint: { textAlign: 'center' },

  // Nearby pharmacies.
  pharmacyHead: { marginTop: space.major },
  pharmacySub: { marginTop: -4, marginBottom: space.label },
  pharmacyRow: { flexDirection: 'row', alignItems: 'center', gap: 13, paddingVertical: 15, minHeight: sizes.hit },
  pharmacyInfo: { flex: 1, minWidth: 0 },
  pharmacyDist: { marginTop: 3 },

  // Bottom bar.
  bottomSection: { position: 'absolute', bottom: 0, left: 0, right: 0, paddingHorizontal: sizes.screenHPad, paddingTop: 16 },
  sendCount: {
    minWidth: 22,
    height: 22,
    borderRadius: 11,
    paddingHorizontal: 6,
    backgroundColor: 'rgba(255,255,255,0.22)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendCountText: { fontFamily: font.bodySemi, fontSize: 12, color: '#FFFFFF' },

  // Picker modal.
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(29,26,40,0.35)', justifyContent: 'flex-end' },
  modalSheetWrap: { maxHeight: '82%' },
  modalSheet: { paddingHorizontal: space.glass, paddingTop: 12, paddingBottom: 28 },
  sheetHandle: {
    alignSelf: 'center',
    width: 44,
    height: 5,
    borderRadius: 3,
    backgroundColor: 'rgba(29,26,40,0.14)',
    marginBottom: 16,
  },
  searchBox: { marginBottom: space.label },
  searchInner: { flexDirection: 'row', alignItems: 'center', gap: 11, paddingHorizontal: 18 },
  searchInput: {
    flex: 1,
    borderWidth: 0,
    backgroundColor: 'transparent',
    paddingHorizontal: 0,
    fontSize: 15,
  },
  resultList: { flexGrow: 0 },
  resultRow: { flexDirection: 'row', alignItems: 'center', gap: 13, paddingVertical: 13, minHeight: sizes.hit },
  resultInfo: { flex: 1, minWidth: 0 },
  resultMeta: { marginTop: 3 },
  noResults: { textAlign: 'center', paddingVertical: 24 },
});
