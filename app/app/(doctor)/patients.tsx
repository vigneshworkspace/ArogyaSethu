// Doctor Patients — Frosted Care (design.md).
//
// The ONE oversized element is the 40px <Greeting>. The roster is a patient
// list, so per §1/§8 it sits BARE on the canvas with `colors.lineSoft` row
// separators — no card per row, no drop-shadowed white tiles. Glass is earned
// only by the search field, which §1 explicitly allows.
import React, { useMemo, useState } from 'react';
import { View, Text, TextInput, ScrollView, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path, Circle } from 'react-native-svg';

import { myPatients } from '../../src/data/provider-mock-screens';
import { DoctorTabBar } from '@/components/DoctorTabBar';
import {
  Avatar,
  CardTitle,
  FrostedCanvas,
  Glass,
  Greeting,
  Hairline,
  Meta,
  SectionLabel,
} from '@/components/frosted';
import { colors, font, radius, sizes, space, type } from '@/theme/tokens';

export default function DoctorPatientsScreen() {
  const insets = useSafeAreaInsets();
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return myPatients;
    return myPatients.filter(
      (p) => p.name.toLowerCase().includes(q) || p.note.toLowerCase().includes(q),
    );
  }, [query]);

  return (
    <FrostedCanvas style={{ paddingTop: insets.top }}>
      <View style={styles.header}>
        <SectionLabel>Caseload</SectionLabel>
        <Greeting>My patients</Greeting>
      </View>

      {/* The one glass element on this screen (§1). */}
      <View style={styles.searchRow}>
        <Glass level="light" radius={radius.pill}>
          <View style={styles.searchInner}>
            <Svg width={17} height={17} viewBox="0 0 24 24" fill="none" stroke={colors.muted} strokeWidth={1.9} strokeLinecap="round">
              <Circle cx={11} cy={11} r={7} />
              <Path d="m20 20-3-3" />
            </Svg>
            <TextInput
              style={styles.searchInput}
              placeholder="Search patients"
              placeholderTextColor={colors.muted}
              value={query}
              onChangeText={setQuery}
              autoCorrect={false}
              returnKeyType="search"
            />
          </View>
        </Glass>
      </View>

      <ScrollView
        style={styles.list}
        contentContainerStyle={[styles.listInner, { paddingBottom: insets.bottom + sizes.tabBarHeight + 48 }]}
        showsVerticalScrollIndicator={false}>
        <SectionLabel>{filtered.length} in your care</SectionLabel>
        {filtered.length === 0 ? (
          <Meta style={styles.emptyText}>No patients match “{query}”.</Meta>
        ) : null}
        {filtered.map((p, i) => (
          <View key={i}>
            <View style={styles.patientRow}>
              <Avatar initials={p.initials} size={46} />
              <View style={styles.patientInfo}>
                <CardTitle small numberOfLines={1}>
                  {p.name}
                </CardTitle>
                <Meta numberOfLines={1} style={styles.patientNote}>
                  {p.note}
                </Meta>
              </View>
              <View style={styles.lastVisitInfo}>
                <Text style={styles.lastVisitLabel}>Last visit</Text>
                <Text style={styles.lastVisitDate}>{p.last}</Text>
              </View>
            </View>
            <Hairline soft />
          </View>
        ))}
      </ScrollView>

      <DoctorTabBar />
    </FrostedCanvas>
  );
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: sizes.screenHPad, paddingTop: 20, paddingBottom: 22 },

  searchRow: { paddingHorizontal: sizes.screenHPad, paddingBottom: space.section },
  searchInner: { height: 50, flexDirection: 'row', alignItems: 'center', gap: 11, paddingHorizontal: 20 },
  searchInput: { flex: 1, fontFamily: font.body, fontSize: 15, color: colors.ink, padding: 0 },

  list: { flex: 1 },
  listInner: { paddingHorizontal: sizes.screenHPad },
  emptyText: { textAlign: 'center', paddingVertical: 24 },

  patientRow: { flexDirection: 'row', alignItems: 'center', gap: 13, paddingVertical: 16, minHeight: sizes.hit },
  patientInfo: { flex: 1, minWidth: 0 },
  patientNote: { marginTop: 4 },
  lastVisitInfo: { alignItems: 'flex-end' },
  lastVisitLabel: { ...type.caption, fontSize: 12, color: colors.muted },
  lastVisitDate: { ...type.bodyMedText, fontSize: 16, marginTop: 6 },
});
