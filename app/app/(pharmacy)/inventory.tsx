// Pharmacy Inventory — Frosted Care (design.md).
//
// The ONE oversized element is the 64px <MetricBlock> numeral counting tracked
// lines, with the healthy-stock share on its 3px accent track and the low count
// demoted into the <Facts> row (§1 rule 2, §6). The table itself is bare on the
// canvas with hairline row separators — no card per row, no white-card shadows.
//
// LOW STOCK IS NEVER RED. The count summary is a <SafetyNote> (4px #D98C7F bar)
// and each affected row carries <Chip tone="warn">; quantities stay ink (§8).
import React, { useMemo, useState } from 'react';
import { View, Text, Pressable, ScrollView, StyleSheet, Modal } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { inventory as seedInventory, type InventoryItem } from '../../src/data/provider-mock-screens';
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
} from '@/components/frosted';
import { colors, font, radius, sizes, space, type } from '@/theme/tokens';

const LOW_STOCK_THRESHOLD = 10;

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

export default function PharmacyInventoryScreen() {
  const insets = useSafeAreaInsets();
  const [items, setItems] = useState<InventoryItem[]>(seedInventory);
  const [filter, setFilter] = useState<'all' | 'low'>('all');
  const [addOpen, setAddOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newCat, setNewCat] = useState('');
  const [newQty, setNewQty] = useState('');

  const lowCount = useMemo(() => items.filter((i) => i.low).length, [items]);
  // Real filter: "All" shows everything, "Low stock" shows only low === true.
  const visible = filter === 'low' ? items.filter((i) => i.low) : items;
  const healthyPct = items.length === 0 ? 0 : ((items.length - lowCount) / items.length) * 100;

  const closeAdd = () => {
    setAddOpen(false);
    setNewName('');
    setNewCat('');
    setNewQty('');
  };

  const submitAdd = () => {
    const name = newName.trim();
    if (!name) return;
    const qty = Math.max(0, parseInt(newQty, 10) || 0);
    const low = qty < LOW_STOCK_THRESHOLD;
    // `qtyfg` is retained for the data shape only — quantities render in ink now,
    // never in a red, so no alert colour is stored here.
    setItems((prev) => [
      { name, cat: newCat.trim() || 'Uncategorized', qty, low, qtyfg: colors.ink },
      ...prev,
    ]);
    closeAdd();
  };

  const renderFilter = (key: 'all' | 'low', label: string, count?: number) => {
    const active = filter === key;
    const body = (
      <View style={styles.filterInner}>
        <Text style={[styles.filterText, active && styles.filterTextActive]}>{label}</Text>
        {count != null ? (
          <Text style={[styles.filterCount, active && styles.filterTextActive]}>{count}</Text>
        ) : null}
      </View>
    );
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={count != null ? `${label}, ${count}` : label}
        accessibilityState={{ selected: active }}
        onPress={() => setFilter(key)}>
        {active ? (
          <View style={styles.filterActive}>{body}</View>
        ) : (
          <Glass level="light" radius={radius.pill}>
            {body}
          </Glass>
        )}
      </Pressable>
    );
  };

  return (
    <FrostedCanvas style={{ paddingTop: insets.top }}>
      <ScrollView
        style={styles.list}
        contentContainerStyle={[
          styles.listInner,
          { paddingBottom: insets.bottom + sizes.tabBarHeight + 48 },
        ]}
        showsVerticalScrollIndicator={false}>
        {/* ── the ONE oversized element ────────────────────────────── */}
        <MetricBlock
          label="Inventory"
          value={String(items.length)}
          captionTop="Lines"
          captionBottom="tracked"
          captionBottomColor={colors.body}
          trackPct={healthyPct}
          facts={[
            { k: 'Low stock', v: String(lowCount) },
            { k: 'Healthy', v: String(items.length - lowCount) },
          ]}
          style={styles.metric}
        />

        {/* Low stock: the sanctioned 4px alert bar, never an amber panel. */}
        {lowCount > 0 ? (
          <SafetyNote style={styles.lowNote}>
            {lowCount} {lowCount === 1 ? 'line is' : 'lines are'} below the {LOW_STOCK_THRESHOLD}-unit
            reorder threshold. Reorder before the next dispensing round.
          </SafetyNote>
        ) : null}

        <View style={styles.filtersRow}>
          {renderFilter('all', 'All')}
          {renderFilter('low', 'Low stock', lowCount)}
          <View style={styles.filterSpacer} />
          <Pressable
            style={styles.addButton}
            accessibilityRole="button"
            accessibilityLabel="Add inventory item"
            onPress={() => setAddOpen(true)}>
            <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth={2.2} strokeLinecap="round">
              <Path d="M12 5v14M5 12h14" />
            </Svg>
          </Pressable>
        </View>

        {/* ── the table: bare on the canvas, hairline rows ────────── */}
        <SectionLabel>{filter === 'low' ? 'Below threshold' : 'All stock'}</SectionLabel>
        {visible.length === 0 ? (
          <Meta style={styles.emptyText}>No items match this filter.</Meta>
        ) : null}
        {visible.map((item, i) => (
          <View key={i}>
            <View style={styles.itemRow}>
              <Svg width={19} height={19} viewBox="0 0 24 24" fill="none" stroke={colors.muted} strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round">
                <Path d="M10.5 20.5a5 5 0 0 1-7-7l7-7a5 5 0 0 1 7 7z" />
                <Path d="m8.5 8.5 7 7" />
              </Svg>
              <View style={styles.itemInfo}>
                <CardTitle small numberOfLines={1}>
                  {item.name}
                </CardTitle>
                <Meta style={styles.itemCat}>{item.cat}</Meta>
              </View>
              {item.low ? <Chip tone="warn">Low</Chip> : null}
              <Text style={styles.itemQty}>{item.qty}</Text>
            </View>
            <Hairline soft />
          </View>
        ))}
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
                placeholder="Category"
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
              <ButtonRow style={styles.modalActions}>
                <GhostButton label="Cancel" onPress={closeAdd} style={styles.flex1} />
                <InkButton
                  label="Add"
                  onPress={submitAdd}
                  disabled={!newName.trim()}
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

  metric: { marginBottom: space.section },
  lowNote: { marginBottom: space.section },

  filtersRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: space.section },
  filterSpacer: { flex: 1 },
  filterInner: {
    height: sizes.hit,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 18,
  },
  filterActive: { borderRadius: radius.pill, backgroundColor: colors.ink },
  filterText: { fontFamily: font.bodyMed, fontSize: 13, color: colors.body },
  filterTextActive: { color: '#FFFFFF' },
  filterCount: { fontFamily: font.bodySemi, fontSize: 12, color: colors.muted },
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
  modalActions: { marginTop: 8 },
});
