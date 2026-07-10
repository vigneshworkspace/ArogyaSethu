import React from 'react';
import { View, Text, Pressable, ScrollView, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { inventory } from '../../src/data/provider-mock-screens';

export default function PharmacyInventoryScreen() {
  const insets = useSafeAreaInsets();

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>

      <View style={styles.header}>
        <Text style={styles.headerTitle}>Inventory</Text>
        <Pressable style={styles.addButton} onPress={() => {}}>
           <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth={2.2} strokeLinecap="round">
             <Path d="M12 5v14M5 12h14"/>
           </Svg>
        </Pressable>
      </View>

      <View style={styles.filtersRow}>
        <View style={styles.filterActive}>
          <Text style={styles.filterActiveText}>All</Text>
        </View>
        <View style={styles.filterInactive}>
          <Text style={styles.filterInactiveText}>Low stock</Text>
          <View style={styles.lowStockBadge}>
             <Text style={styles.lowStockBadgeText}>2</Text>
          </View>
        </View>
      </View>

      <ScrollView style={styles.list} contentContainerStyle={styles.listInner}>
        {inventory.map((item, i) => (
          <View key={i} style={styles.itemCard}>
            <View style={styles.itemIconBadge}>
               <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="#093095" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round">
                 <Path d="M10.5 20.5a5 5 0 0 1-7-7l7-7a5 5 0 0 1 7 7z"/>
                 <Path d="m8.5 8.5 7 7"/>
               </Svg>
            </View>
            <View style={styles.itemInfo}>
              <Text style={styles.itemName}>{item.name}</Text>
              <Text style={styles.itemCat}>{item.cat}</Text>
            </View>
            <View style={styles.itemRight}>
              <Text style={[styles.itemQty, { color: item.qtyfg }]}>{item.qty}</Text>
              {item.low && <Text style={styles.itemLowAlert}>Low stock</Text>}
            </View>
          </View>
        ))}
      </ScrollView>

    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F1F3FC' },
  header: { paddingHorizontal: 24, paddingTop: 18, paddingBottom: 12, flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' },
  headerTitle: { fontFamily: 'LeagueSpartan_800ExtraBold', fontSize: 24, color: '#051B54' },
  addButton: { width: 42, height: 42, borderRadius: 13, backgroundColor: '#093095', alignItems: 'center', justifyContent: 'center', shadowColor: '#093095', shadowOpacity: 0.7, shadowOffset: { width: 0, height: 10 }, shadowRadius: 22, elevation: 5 },
  filtersRow: { flexDirection: 'row', gap: 10, paddingHorizontal: 24, paddingBottom: 12 },
  filterActive: { paddingVertical: 8, paddingHorizontal: 16, borderRadius: 12, backgroundColor: '#093095' },
  filterActiveText: { color: '#fff', fontSize: 13, fontWeight: '600' },
  filterInactive: { paddingVertical: 8, paddingHorizontal: 16, borderRadius: 12, backgroundColor: '#fff', borderWidth: 1.5, borderColor: '#E1E6F2', flexDirection: 'row', alignItems: 'center', gap: 6 },
  filterInactiveText: { color: '#5B6070', fontSize: 13, fontWeight: '500' },
  lowStockBadge: { backgroundColor: '#FCE8E8', paddingHorizontal: 7, borderRadius: 6 },
  lowStockBadgeText: { color: '#D23B3B', fontSize: 11, fontWeight: '700' },
  list: { flex: 1 },
  listInner: { paddingHorizontal: 24, paddingBottom: 30, gap: 11 },
  itemCard: { backgroundColor: '#fff', borderRadius: 16, padding: 15, flexDirection: 'row', alignItems: 'center', gap: 13, shadowColor: '#051B54', shadowOpacity: 0.08, shadowOffset: { width: 0, height: 12 }, shadowRadius: 26, elevation: 3 },
  itemIconBadge: { width: 42, height: 42, borderRadius: 12, backgroundColor: '#EEF1FB', alignItems: 'center', justifyContent: 'center' },
  itemInfo: { flex: 1 },
  itemName: { fontFamily: 'LeagueSpartan_700Bold', fontSize: 14.5, color: '#051B54', marginBottom: 3 },
  itemCat: { fontSize: 11.5, color: '#8A8FA3' },
  itemRight: { alignItems: 'flex-end' },
  itemQty: { fontFamily: 'LeagueSpartan_700Bold', fontSize: 18 },
  itemLowAlert: { fontSize: 10, fontWeight: '700', color: '#D23B3B' },
});
