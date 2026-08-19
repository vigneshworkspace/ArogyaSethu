// Doctor Prescribe — Frosted Care (design.md).
//
// The patient comes from the route: `patientId` (supplied by
// app/(doctor)/patients.tsx) is resolved against `GET /api/patients/{id}/`, so
// the script is always filed against a real record. Without that param no
// patient is assumed and Send stays disabled — a prescription for a guessed
// patient is worse than none. No consultation/appointment param is accepted
// because `pharmacy.Prescription` has no FK to either; there is nothing to link.
//
// Send POSTs to `/api/prescriptions/` — one row PER MEDICINE, because that model
// holds a single medication/dosage/quantity. Success is claimed only for rows the
// server confirmed: a partial failure keeps the unsent lines in the builder and
// reports exactly which ones did not land, so a retry can never double-file.
//
// "Pharmacy stock" is the live `GET /api/inventory/` read (a doctor's read is
// cross-pharmacy on purpose — no pharmacy name or distance is exposed, so none is
// shown). The medicine catalog stays a LOCAL picker source: it is a name list,
// not clinical data.
//
// The ONE oversized element is the 64px <MetricBlock> numeral counting the
// medicines on this prescription; the patient is demoted into its <Facts> row
// (§1 rule 2, §6). Glass is earned by exactly one block on the canvas: the
// builder itself — one soft panel holding every medicine line,
// hairline-separated, never a card per line (§8). Stock is bare on the canvas;
// low and out-of-stock read as <Chip tone="warn">, never an amber or red panel.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import Svg, { Path, Circle } from 'react-native-svg';

import { usePatientsApi } from '@/api/patients';
import { usePharmacyApi } from '@/api/pharmacy';
import { usePrescriptionsApi } from '@/api/prescriptions';
import { ApiError, type InventoryItemDto, type PatientDto } from '@/api/types';
import { useMe } from '@/api/useMe';
import { DemoBadge } from '@/components/DemoBadge';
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
  SafetyNote,
  SectionLabel,
} from '@/components/frosted';
import { ENV } from '@/config/env';
import { colors, font, radius, sizes, space, type } from '@/theme/tokens';

// Frequency picker options. `perDay` drives the auto quantity estimate; `short`
// is the compact label shown in the segmented control.
const FREQUENCIES = [
  { key: 'Once', perDay: 1, short: '1×' },
  { key: 'Twice', perDay: 2, short: '2×' },
  { key: 'Thrice', perDay: 3, short: '3×' },
  { key: '4x daily', perDay: 4, short: '4×' },
] as const;
type Frequency = (typeof FREQUENCIES)[number]['key'];

// One prescribed medicine, fully editable inline. Each of these becomes ONE
// Prescription row server-side.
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

/** The builder's three controls flattened into the single `dosage` string column. */
const dosageLabel = (it: LineItem) =>
  `${toInt(it.dosageAmount)} × ${it.form.toLowerCase()} · ${it.frequency} daily · ${it.durationDays} day${
    it.durationDays === 1 ? '' : 's'
  }`;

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

/**
 * Server-supplied `detail` verbatim where there is one; an offline transport
 * error says so explicitly instead of reading as a server refusal.
 */
function describe(err: unknown, fallback: string): string {
  if (err instanceof ApiError) {
    if (err.offline) return `${fallback} You appear to be offline.`;
    return err.detail || fallback;
  }
  return fallback;
}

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
  const params = useLocalSearchParams<{ patientId?: string }>();
  const patientId = params.patientId ? String(params.patientId) : '';

  const { getPatient } = usePatientsApi();
  const { createPrescription } = usePrescriptionsApi();
  const { listInventory } = usePharmacyApi();
  const { me } = useMe();

  // Start with one sensible default so the builder is never empty, but the
  // doctor can change or remove everything.
  const [items, setItems] = useState<LineItem[]>(() => [makeLine(defaultMedicine)]);
  const [focusedId, setFocusedId] = useState<string | null>(null);
  const [pickerFor, setPickerFor] = useState<string | null>(null);
  const [search, setSearch] = useState('');

  // The patient this script is for. Never inferred — only ever the resolved record.
  const [patient, setPatient] = useState<PatientDto | null>(null);
  const [patientLoading, setPatientLoading] = useState(Boolean(patientId));
  const [patientError, setPatientError] = useState<string | null>(null);

  // Live stock for the focused medicine. Its failure must not block sending.
  const [stock, setStock] = useState<InventoryItemDto[] | null>(null);
  const [stockLoading, setStockLoading] = useState(false);
  const [stockError, setStockError] = useState<string | null>(null);
  const stockSeq = useRef(0);

  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [sentCount, setSentCount] = useState<number | null>(null);

  const focused = items.find((i) => i.id === focusedId) ?? items[0];

  const loadPatient = useCallback(async () => {
    if (!patientId) {
      setPatient(null);
      setPatientLoading(false);
      setPatientError(null);
      return;
    }
    setPatientLoading(true);
    setPatientError(null);
    try {
      // DEMO_BYPASS answers every patient id with the same fixture, which is why
      // this screen carries a <DemoBadge/> in demo mode.
      setPatient(await getPatient(patientId));
    } catch (e) {
      setPatient(null);
      setPatientError(describe(e, 'Could not load this patient.'));
    } finally {
      setPatientLoading(false);
    }
  }, [patientId, getPatient]);

  useEffect(() => {
    void loadPatient();
  }, [loadPatient]);

  // Inventory `search` matches whole words poorly against "Amoxicillin 500mg",
  // so query on the leading token and keep the same match client-side (DEMO_BYPASS
  // strips query params, and an unfiltered list would misreport availability).
  const stockTerm = useMemo(() => (focused ? focused.name.split(/[\s(]/)[0] : ''), [focused]);

  useEffect(() => {
    if (!stockTerm) {
      setStock(null);
      setStockError(null);
      return;
    }
    const mine = ++stockSeq.current;
    setStockLoading(true);
    setStockError(null);
    const timer = setTimeout(() => {
      void listInventory({ search: stockTerm })
        .then((data) => {
          if (mine !== stockSeq.current) return;
          const term = stockTerm.toLowerCase();
          setStock(data.filter((i) => `${i.name} ${i.brand} ${i.category}`.toLowerCase().includes(term)));
        })
        .catch((e: unknown) => {
          if (mine !== stockSeq.current) return;
          setStock(null);
          setStockError(describe(e, 'Could not check pharmacy stock.'));
        })
        .finally(() => {
          if (mine === stockSeq.current) setStockLoading(false);
        });
    }, 300);
    return () => clearTimeout(timer);
  }, [stockTerm, listInventory]);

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
    setSentCount(null);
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

  /**
   * One POST per medicine (the model holds a single medication). Rows are filed
   * sequentially and only the CONFIRMED ones are reported; anything the server
   * refused stays in the builder, so pressing Send again re-sends exactly the
   * lines that never landed.
   */
  const sendPrescription = async () => {
    if (!patient || items.length === 0 || sending) return;
    setSending(true);
    setSendError(null);
    setSentCount(null);

    const failed: { id: string; name: string; reason: string }[] = [];
    let confirmed = 0;
    for (const it of items) {
      try {
        await createPrescription({
          patientName: patient.name,
          // `patientId` is a loose STRING column server-side, not an FK.
          patientId: String(patient.id),
          // Not stamped from the authed user server-side — pass it or the row
          // is filed with a blank prescriber.
          doctorName: me?.name || undefined,
          medication: it.name,
          dosage: dosageLabel(it),
          quantity: it.quantity,
          instructions: it.notes.trim() || undefined,
        });
        confirmed += 1;
      } catch (e) {
        failed.push({ id: it.id, name: it.name, reason: describe(e, 'the server refused it') });
      }
    }

    setSending(false);
    if (failed.length === 0) {
      setSentCount(confirmed);
      setItems([]);
      return;
    }
    setItems((prev) => prev.filter((it) => failed.some((f) => f.id === it.id)));
    setSendError(
      `${confirmed} of ${confirmed + failed.length} reached the pharmacy queue. Still unsent: ` +
        failed.map((f) => `${f.name} — ${f.reason}`).join('; '),
    );
  };

  const canSend = Boolean(patient) && items.length > 0 && !sending;

  return (
    <FrostedCanvas style={{ paddingTop: insets.top }}>
      <ScreenHeader title="Prescribe" />

      <ScrollView
        style={styles.content}
        contentContainerStyle={styles.scrollInner}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}>
        {/* Demo fixtures are not a real patient or a real queue. */}
        {ENV.DEMO_BYPASS ? <View style={styles.demoWrap}><DemoBadge /></View> : null}

        {/* ── the ONE oversized element ────────────────────────────── */}
        <MetricBlock
          label="Prescription"
          value={String(items.length)}
          captionTop="Medicines"
          captionBottom="on this script"
          captionBottomColor={colors.body}
          facts={
            patient
              ? [
                  { k: 'Patient', v: patient.name },
                  { k: 'MRN', v: patient.mrn || 'Not recorded' },
                ]
              : [{ k: 'Patient', v: patientLoading ? 'Loading…' : 'Not selected' }]
          }
          style={styles.metric}
        />

        {/* No patient = nothing can be filed. Say so and offer the way there. */}
        {!patientId ? (
          <View style={styles.gate}>
            <SafetyNote>
              No patient selected. Open a patient from the Patients tab to prescribe — a script
              cannot be filed without a record to file it against.
            </SafetyNote>
            <GhostButton
              label="Choose a patient"
              onPress={() => router.push('/(doctor)/patients')}
              style={styles.gateBtn}
            />
          </View>
        ) : null}

        {patientError ? (
          <View style={styles.gate}>
            <SafetyNote>{patientError}</SafetyNote>
            <GhostButton label="Try again" onPress={() => void loadPatient()} style={styles.gateBtn} />
          </View>
        ) : null}

        {patientLoading ? (
          <ActivityIndicator style={styles.patientSpinner} color={colors.ink} />
        ) : null}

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

                {/* Optional notes — filed as the row's `instructions`. */}
                <Text style={styles.fieldLabel}>Instructions (optional)</Text>
                <Field
                  style={styles.notesInput}
                  value={item.notes}
                  placeholder="e.g. after food"
                  accessibilityLabel={`Instructions for ${item.name}`}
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

        {/* Outcome of the last Send — only ever what the server confirmed. */}
        {sentCount != null ? (
          <View style={styles.sentBlock} accessibilityLiveRegion="polite">
            <Chip tone="ok">
              {sentCount === 1 ? '1 prescription filed' : `${sentCount} prescriptions filed`}
            </Chip>
            <Meta style={styles.sentNote}>
              Each medicine is filed as its own row in the pharmacy queue — that is how the backend
              stores a prescription. Nobody is notified automatically.
            </Meta>
            <GhostButton
              label="Back to Today"
              onPress={() => (router.canGoBack() ? router.back() : router.replace('/(doctor)'))}
              style={styles.sentBtn}
            />
          </View>
        ) : null}

        {sendError ? <SafetyNote style={styles.sendError}>{sendError}</SafetyNote> : null}

        {/* ── live stock: bare on the canvas, hairline rows ────────── */}
        {focused ? (
          <>
            <View style={styles.pharmacyHead}>
              <SectionLabel style={styles.tightLabel}>Pharmacy stock</SectionLabel>
            </View>
            <Meta style={styles.pharmacySub}>
              Matching “{stockTerm}” across pharmacies on the network. Stock is not reserved by
              prescribing.
            </Meta>

            {stockLoading ? (
              <ActivityIndicator style={styles.stockSpinner} color={colors.ink} />
            ) : stockError ? (
              <SafetyNote>{stockError}</SafetyNote>
            ) : (stock ?? []).length === 0 ? (
              <Meta style={styles.stockEmpty}>No stock recorded for “{stockTerm}”.</Meta>
            ) : (
              (stock ?? []).map((i) => (
                <View key={i.id}>
                  <View style={styles.pharmacyRow}>
                    <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke={colors.muted} strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round">
                      <Path d="M3 9l1-5h16l1 5M4 9h16v11H4zM9 13h6" />
                    </Svg>
                    <View style={styles.pharmacyInfo}>
                      <CardTitle small numberOfLines={1}>
                        {i.name}
                      </CardTitle>
                      <Meta style={styles.pharmacyDist} numberOfLines={1}>
                        {[i.brand, i.category].filter(Boolean).join(' · ') || 'No brand recorded'}
                      </Meta>
                    </View>
                    {/* `isLowStock` is server-computed — never recomputed here. */}
                    <Chip tone={i.quantity === 0 || i.isLowStock ? 'warn' : 'ok'}>
                      {i.quantity === 0 ? 'Out of stock' : `${i.quantity} in stock`}
                    </Chip>
                  </View>
                  <Hairline soft />
                </View>
              ))
            )}
          </>
        ) : null}
      </ScrollView>

      {/* Bottom send action */}
      <FrostedScrim height={150} />
      <View style={[styles.bottomSection, { paddingBottom: Math.max(26, insets.bottom) }]}>
        <InkButton
          label={sending ? 'Sending…' : 'Send Prescription'}
          onPress={() => void sendPrescription()}
          disabled={!canSend}
          accessibilityLabel={
            patient
              ? `Send prescription with ${items.length} medicine${items.length === 1 ? '' : 's'} for ${patient.name}`
              : 'Select a patient before sending a prescription'
          }
          icon={
            items.length > 0 && !sending ? (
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
  demoWrap: { marginBottom: space.label },

  metric: { marginBottom: space.section },

  gate: { marginBottom: space.section },
  gateBtn: { marginTop: space.label, alignSelf: 'flex-start' },
  patientSpinner: { marginBottom: space.section },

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

  // Send outcome.
  sentBlock: { marginTop: space.section },
  sentNote: { marginTop: space.label },
  sentBtn: { marginTop: space.label, alignSelf: 'flex-start' },
  sendError: { marginTop: space.section },

  // Live pharmacy stock.
  pharmacyHead: { marginTop: space.major },
  pharmacySub: { marginTop: -4, marginBottom: space.label },
  pharmacyRow: { flexDirection: 'row', alignItems: 'center', gap: 13, paddingVertical: 15, minHeight: sizes.hit },
  pharmacyInfo: { flex: 1, minWidth: 0 },
  pharmacyDist: { marginTop: 3 },
  stockSpinner: { alignSelf: 'flex-start', marginVertical: 10 },
  stockEmpty: { paddingVertical: 10 },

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
