// Pharmacy Inventory — Frosted Care (design.md).
//
// Live data: `GET /api/inventory/` for the stock list and `GET
// /api/inventory/low-stock/` for the reorder banner — `isLowStock` and the
// per-item `lowStockThreshold` are server-computed, so no threshold is invented
// here. Adding an item POSTs to `/api/inventory/` and persists; a failure is a
// visible <SafetyNote> carrying the server's own `detail`.
//
// KNOWN BACKEND GAP, surfaced rather than hidden: `POST /api/inventory/` does
// not stamp `pharmacy`, and the pharmacy-scoped list filters on it — so a new
// item returns 201 and then does NOT appear in the list and cannot be billed.
// The created row is rendered from the 201 response with that stated plainly;
// it is never faked into the list.
//
// The ONE oversized element is the 64px <MetricBlock> numeral counting the lines
// on screen, with the healthy-stock share on its 3px accent track and the
// below-reorder count in its <Facts> row (§1 rule 2, §6). The table itself is
// bare on the canvas with hairline row separators — no card per row.
//
// LOW STOCK IS NEVER RED. The count summary is a <SafetyNote> (4px #D98C7F bar)
// and each affected row carries <Chip tone="warn">; quantities stay ink (§8).
import React, { useCallback, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from 'expo-router';
import Svg, { Path } from 'react-native-svg';

import { usePharmacyApi } from '@/api/pharmacy';
import { ApiError, type InventoryItemDto } from '@/api/types';
import { DemoBadge } from '@/components/DemoBadge';
import { OfflineBanner } from '@/components/OfflineBanner';
import { PortalTabBar, type TabItem } from '@/components/PortalTabBar';
import {
  ButtonRow,
  CardTitle,
  Chip,
  Field,
  FrostedCanvas,
  GhostButton,
  Glass,
  Hairline,
  InkButton,
  MetricBlock,
  Meta,
  SafetyNote,
  SectionLabel,
  SelectChip,
} from '@/components/frosted';
import { ENV } from '@/config/env';
import { colors, radius, sizes, space, type } from '@/theme/tokens';

// DRF PAGE_SIZE (config/settings.py). The client unwraps `.results`, so a longer
// catalogue than one page is truncated — the counts below describe what loaded,
// and the note says so.
const PAGE_SIZE = 50;

// Money and quantity go to the server as written: `price` is a DECIMAL STRING on
// the wire, so it is validated as text rather than parsed into a float.
const QTY_RE = /^\d+$/;
const PRICE_RE = /^\d+(\.\d{1,2})?$/;

// Shared pharmacy tab set (Queue + Inventory). Line-style SVG glyphs.
const PHARMACY_TABS: TabItem[] = [
  {
    key: 'queue',
    label: 'Queue',
    route: '/(pharmacy)',
    icon: (color) => (
      <Svg width={19} height={19} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round">
        <Path d="M10.5 20.5a5 5 0 0 1-7-7l7-7a5 5 0 0 1 7 7z" />
        <Path d="m8.5 8.5 7 7" />
      </Svg>
    ),
  },
  {
    key: 'inventory',
    label: 'Inventory',
    route: '/(pharmacy)/inventory',
    icon: (color) => (
      <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
        <Path d="M3 9l1-5h16l1 5M4 9h16v11H4zM9 13h6" />
      </Svg>
    ),
  },
];

/** Server `detail` verbatim where there is one — a 403 "no pharmacy linked to
 *  this account" is an actionable setup problem, not a transient blip. */
function describe(err: unknown, fallback: string): string {
  if (err instanceof ApiError) {
    if (err.offline) return `${fallback} You appear to be offline.`;
    return err.detail || fallback;
  }
  return fallback;
}

export default function PharmacyInventoryScreen() {
  const insets = useSafeAreaInsets();
  const { listInventory, listLowStock, addInventoryItem } = usePharmacyApi();

  const [items, setItems] = useState<InventoryItemDto[]>([]);
  const [low, setLow] = useState<InventoryItemDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<'all' | 'low'>('all');
  const inFlight = useRef(false);

  const [addOpen, setAddOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newCat, setNewCat] = useState('');
  const [newQty, setNewQty] = useState('');
  const [newPrice, setNewPrice] = useState('');
  const [newThreshold, setNewThreshold] = useState('');
  const [adding, setAdding] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);
  // The last 201 response. Held separately because the created row does NOT come
  // back in `listInventory()` (see the header comment).
  const [created, setCreated] = useState<InventoryItemDto | null>(null);

  const load = useCallback(
    async (isRefresh = false) => {
      if (inFlight.current) return; // ignore overlapping loads
      inFlight.current = true;
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setError(null);
      try {
        // Both or neither: a half-loaded screen would put a reorder banner next
        // to a stock list that disagrees with it.
        const [all, lowRows] = await Promise.all([listInventory(), listLowStock()]);
        setItems(all);
        setLow(lowRows);
      } catch (e) {
        setItems([]);
        setLow([]);
        setError(describe(e, 'Could not load inventory.'));
      } finally {
        inFlight.current = false;
        setLoading(false);
        setRefreshing(false);
      }
    },
    [listInventory, listLowStock],
  );

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const closeAdd = () => {
    setAddOpen(false);
    setAddError(null);
    setNewName('');
    setNewCat('');
    setNewQty('');
    setNewPrice('');
    setNewThreshold('');
  };

  const submitAdd = async () => {
    const name = newName.trim();
    const qty = newQty.trim();
    const price = newPrice.trim();
    const threshold = newThreshold.trim();
    // Validated before the request so a 400 is not the first feedback the user gets.
    const invalid =
      !name
        ? 'Give the item a name.'
        : !QTY_RE.test(qty)
          ? 'Quantity must be a whole number.'
          : !PRICE_RE.test(price)
            ? 'Price must be a number like 24 or 24.50.'
            : threshold && !QTY_RE.test(threshold)
              ? 'Reorder level must be a whole number.'
              : null;
    if (invalid) {
      setAddError(invalid);
      return;
    }

    setAdding(true);
    setAddError(null);
    try {
      const item = await addInventoryItem({
        name,
        quantity: Number(qty),
        price,
        category: newCat.trim() || undefined,
        lowStockThreshold: threshold ? Number(threshold) : undefined,
      });
      // Rendered from the RESPONSE, never from what was typed: under
      // DEMO_BYPASS the POST echo is a neutral placeholder, so echoing the input
      // would claim a row the server never stored.
      setCreated(item);
      closeAdd();
      await load(true);
    } catch (e) {
      setAddError(describe(e, 'The item was not saved.'));
    } finally {
      setAdding(false);
    }
  };

  const lowCount = low.length;
  const healthyOnScreen = items.filter((i) => !i.isLowStock).length;
  const healthyPct = items.length === 0 ? 0 : (healthyOnScreen / items.length) * 100;
  const visible = filter === 'low' ? low : items;
  // Once the `pharmacy` stamping gap is fixed server-side the new row WILL come
  // back in the list — drop the "just added" block then instead of showing it twice.
  const createdPending = created && !items.some((i) => i.id === created.id) ? created : null;

  const subtitle = (item: InventoryItemDto) =>
    [item.brand, item.category].filter(Boolean).join(' · ') || 'No brand or category recorded';

  return (
    <FrostedCanvas style={{ paddingTop: insets.top }}>
      <OfflineBanner />

      <ScrollView
        style={styles.list}
        contentContainerStyle={[
          styles.listInner,
          { paddingBottom: insets.bottom + sizes.tabBarHeight + 48 },
        ]}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void load(true)} />}>
        {/* Demo fixtures are not real stock — never let them read as real. */}
        {ENV.DEMO_BYPASS ? <View style={styles.demoWrap}><DemoBadge /></View> : null}

        {loading ? (
          <View style={styles.center}>
            <ActivityIndicator size="large" color={colors.ink} />
          </View>
        ) : error ? (
          <View>
            <SafetyNote>{error}</SafetyNote>
            <InkButton label="Try again" onPress={() => void load()} style={styles.retryBtn} />
          </View>
        ) : (
          <>
            {/* ── the ONE oversized element ────────────────────────────── */}
            <MetricBlock
              label="Inventory"
              value={String(items.length)}
              captionTop="Lines"
              captionBottom="in stock"
              captionBottomColor={colors.body}
              trackPct={healthyPct}
              facts={[
                { k: 'Below reorder', v: String(lowCount) },
                { k: 'Healthy', v: String(healthyOnScreen) },
              ]}
              style={styles.metric}
            />

            {items.length >= PAGE_SIZE ? (
              <Meta style={styles.pageNote}>
                Showing the first {PAGE_SIZE} lines — there may be more.
              </Meta>
            ) : null}

            {/* Low stock: the sanctioned 4px alert bar, never an amber panel. */}
            {lowCount > 0 ? (
              <SafetyNote style={styles.lowNote}>
                {lowCount} {lowCount === 1 ? 'line is' : 'lines are'} at or below the reorder level
                set for it. Reorder before the next dispensing round.
              </SafetyNote>
            ) : null}

            {/* A just-created item, straight from the 201 — see header comment. */}
            {createdPending ? (
              <View style={styles.createdWrap}>
                <SectionLabel>Just added</SectionLabel>
                <View style={styles.itemRow}>
                  <View style={styles.itemInfo}>
                    <CardTitle small numberOfLines={1}>
                      {createdPending.name}
                    </CardTitle>
                    <Meta style={styles.itemCat}>
                      {subtitle(createdPending)} · ₹{createdPending.price}
                    </Meta>
                  </View>
                  <Text style={styles.itemQty}>{createdPending.quantity}</Text>
                </View>
                <Hairline soft />
                <SafetyNote style={styles.createdNote}>
                  Saved on the server, but it is not linked to a pharmacy yet — so it does not
                  appear in the stock list below and cannot be billed. A backend fix is needed.
                </SafetyNote>
              </View>
            ) : null}

            <View style={styles.filtersRow}>
              <SelectChip label="All" selected={filter === 'all'} onPress={() => setFilter('all')} />
              <SelectChip
                label={`Low stock · ${lowCount}`}
                selected={filter === 'low'}
                onPress={() => setFilter('low')}
              />
              <View style={styles.filterSpacer} />
              <Pressable
                style={styles.addButton}
                accessibilityRole="button"
                accessibilityLabel="Add inventory item"
                onPress={() => {
                  setAddError(null);
                  setAddOpen(true);
                }}>
                <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth={2.2} strokeLinecap="round">
                  <Path d="M12 5v14M5 12h14" />
                </Svg>
              </Pressable>
            </View>

            {/* ── the table: bare on the canvas, hairline rows ────────── */}
            <SectionLabel>{filter === 'low' ? 'Below reorder level' : 'All stock'}</SectionLabel>
            {visible.length === 0 ? (
              <Meta style={styles.emptyText}>
                {filter === 'low'
                  ? 'Nothing is below its reorder level.'
                  : 'No inventory items yet.'}
              </Meta>
            ) : null}
            {visible.map((item) => (
              <View key={item.id}>
                <View style={styles.itemRow}>
                  <Svg width={19} height={19} viewBox="0 0 24 24" fill="none" stroke={colors.muted} strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round">
                    <Path d="M10.5 20.5a5 5 0 0 1-7-7l7-7a5 5 0 0 1 7 7z" />
                    <Path d="m8.5 8.5 7 7" />
                  </Svg>
                  <View style={styles.itemInfo}>
                    <CardTitle small numberOfLines={1}>
                      {item.name}
                    </CardTitle>
                    <Meta style={styles.itemCat} numberOfLines={1}>
                      {subtitle(item)} · ₹{item.price}
                    </Meta>
                  </View>
                  {item.isLowStock ? <Chip tone="warn">Low</Chip> : null}
                  <Text style={styles.itemQty}>{item.quantity}</Text>
                </View>
                <Hairline soft />
              </View>
            ))}
          </>
        )}
      </ScrollView>

      <Modal visible={addOpen} transparent animationType="fade" onRequestClose={closeAdd}>
        <Pressable
          style={styles.modalBackdrop}
          accessibilityRole="button"
          accessibilityLabel="Close add item"
          onPress={closeAdd}>
          <Pressable style={styles.modalWrap} onPress={() => {}}>
            <Glass level="heavy" padding={space.glass}>
              <SectionLabel>Add item</SectionLabel>
              <Field
                style={styles.modalInput}
                placeholder="Name (e.g. Ibuprofen 400mg)"
                accessibilityLabel="Item name"
                value={newName}
                onChangeText={setNewName}
                autoFocus
              />
              <Field
                style={styles.modalInput}
                placeholder="Category (optional)"
                accessibilityLabel="Category"
                value={newCat}
                onChangeText={setNewCat}
              />
              <Field
                style={styles.modalInput}
                placeholder="Quantity"
                accessibilityLabel="Quantity"
                value={newQty}
                onChangeText={setNewQty}
                keyboardType="number-pad"
              />
              <Field
                style={styles.modalInput}
                placeholder="Unit price (₹)"
                accessibilityLabel="Unit price in rupees"
                value={newPrice}
                onChangeText={setNewPrice}
                keyboardType="decimal-pad"
              />
              <Field
                style={styles.modalInput}
                placeholder="Reorder level (optional)"
                accessibilityLabel="Reorder level"
                value={newThreshold}
                onChangeText={setNewThreshold}
                keyboardType="number-pad"
              />
              {addError ? <SafetyNote style={styles.modalError}>{addError}</SafetyNote> : null}
              <ButtonRow style={styles.modalActions}>
                <GhostButton label="Cancel" onPress={closeAdd} disabled={adding} style={styles.flex1} />
                <InkButton
                  label={adding ? 'Saving…' : 'Add'}
                  onPress={() => void submitAdd()}
                  disabled={adding || !newName.trim()}
                  style={styles.flex1}
                />
              </ButtonRow>
            </Glass>
          </Pressable>
        </Pressable>
      </Modal>

      <PortalTabBar items={PHARMACY_TABS} />
    </FrostedCanvas>
  );
}

const styles = StyleSheet.create({
  list: { flex: 1 },
  listInner: { paddingHorizontal: sizes.screenHPad, paddingTop: 20 },
  flex1: { flex: 1 },

  demoWrap: { marginBottom: space.label },
  center: { paddingVertical: 60, alignItems: 'center' },
  retryBtn: { alignSelf: 'flex-start', marginTop: space.label },

  metric: { marginBottom: space.section },
  pageNote: { marginBottom: space.section },
  lowNote: { marginBottom: space.section },

  createdWrap: { marginBottom: space.section },
  createdNote: { marginTop: space.label },

  filtersRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: space.section },
  filterSpacer: { flex: 1 },
  addButton: {
    width: sizes.hit,
    height: sizes.hit,
    borderRadius: radius.button,
    backgroundColor: colors.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },

  emptyText: { textAlign: 'center', paddingVertical: 24 },
  itemRow: { flexDirection: 'row', alignItems: 'center', gap: 13, paddingVertical: 16, minHeight: sizes.hit },
  itemInfo: { flex: 1, minWidth: 0 },
  itemCat: { marginTop: 3 },
  itemQty: { ...type.bodyMedText, fontSize: 16, minWidth: 40, textAlign: 'right' },

  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(29,26,40,0.35)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: sizes.screenHPad,
  },
  modalWrap: { width: '100%' },
  modalInput: { marginBottom: 10 },
  modalError: { marginTop: 4 },
  modalActions: { marginTop: 8 },
});
