import React, { useState } from 'react';
import { View, Text, Pressable, ScrollView, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import Svg, { Path, Circle } from 'react-native-svg';
import { LinearGradient } from 'expo-linear-gradient';
import { recentSearch, specialists, hospitals } from '../../src/data/patient-mock-screens';
import { ScreenHeader } from '@/components/ScreenHeader';
import {
  Avatar,
  BodyText,
  Field,
  FrostedCanvas,
  Glass,
  Greeting,
  Meta,
  SectionLabel,
} from '@/components/frosted';
import { colors, font, radius, serviceTints, sizes, space } from '@/theme/tokens';

export default function SearchScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [recents, setRecents] = useState<string[]>(recentSearch);

  const q = query.trim().toLowerCase();
  const matches = (s: string) => s.toLowerCase().includes(q);
  const filteredRecents = q ? recents.filter(matches) : recents;
  const filteredSpecialists = q
    ? specialists.filter((s) => matches(s.name) || matches(s.spec))
    : specialists;
  const filteredHospitals = q ? hospitals.filter((h) => matches(h.name) || matches(h.addr)) : hospitals;

  const openDoctors = (specialtyHint?: string) =>
    router.push({ pathname: '/(patient)/doctors', params: { specialtyHint: specialtyHint ?? '' } });

  return (
    <FrostedCanvas style={{ paddingTop: insets.top, paddingBottom: insets.bottom }}>

      <ScreenHeader title="" />

      <ScrollView style={styles.content} contentContainerStyle={styles.scrollInner}>

        {/* The screen's one oversized element (§1 rule 2). */}
        <Greeting style={styles.hero}>Search</Greeting>

        {/* Search field — one of this screen's two glass elements. */}
        <Glass level="light" radius={radius.button} style={styles.searchGlass}>
          <View style={styles.searchRow}>
            <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={colors.muted} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
              <Circle cx={11} cy={11} r={8}/>
              <Path d="m21 21-4.35-4.35"/>
            </Svg>
            <Field
              style={styles.searchInput}
              placeholder="Search Doctor or Hospital"
              accessibilityLabel="Search Doctor or Hospital"
              value={query}
              onChangeText={setQuery}
              autoFocus
            />
            {query.length > 0 && (
              <Pressable
                onPress={() => setQuery('')}
                accessibilityRole="button"
                accessibilityLabel="Clear search"
                style={styles.iconButton}>
                <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke={colors.muted} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                  <Path d="M18 6L6 18M6 6l12 12"/>
                </Svg>
              </Pressable>
            )}
          </View>
        </Glass>

        {/* Recent Search */}
        {filteredRecents.length > 0 && (
          <>
            <View style={styles.sectionHeader}>
              <SectionLabel style={styles.sectionTitle}>Recent Search</SectionLabel>
              <Pressable
                onPress={() => setRecents([])}
                accessibilityRole="button"
                accessibilityLabel="Clear all recent searches"
                style={styles.linkButton}>
                <Text style={styles.sectionLink}>Clear All</Text>
              </Pressable>
            </View>
            <View style={styles.recentChips}>
              {filteredRecents.map((s, i) => (
                <View key={i} style={styles.chip}>
                  <Pressable
                    onPress={() => setQuery(s)}
                    accessibilityRole="button"
                    accessibilityLabel={`Search ${s}`}
                    style={styles.chipMain}>
                    <Meta style={styles.chipText}>{s}</Meta>
                  </Pressable>
                  <Pressable
                    onPress={() => setRecents((r) => r.filter((x) => x !== s))}
                    accessibilityRole="button"
                    accessibilityLabel={`Remove ${s} from recent searches`}
                    style={styles.chipClose}>
                    <Svg width={12} height={12} viewBox="0 0 24 24" fill="none" stroke={colors.muted} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                      <Path d="M18 6L6 18M6 6l12 12"/>
                    </Svg>
                  </Pressable>
                </View>
              ))}
            </View>
          </>
        )}

        {/* Recently Searched Specialist */}
        <View style={[styles.sectionHeader, styles.sectionHeaderTop]}>
          <SectionLabel style={styles.sectionTitle}>Recently Searched Specialist</SectionLabel>
          <Pressable
            onPress={() => openDoctors()}
            accessibilityRole="button"
            accessibilityLabel="View all specialists"
            style={styles.linkButton}>
            <Text style={styles.sectionLink}>View All</Text>
          </Pressable>
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.specialistsScroll}>
          {filteredSpecialists.map((s, i) => (
            <Pressable
              key={i}
              style={styles.specialistCard}
              onPress={() => openDoctors(s.spec)}
              accessibilityRole="button"
              accessibilityLabel={`${s.name}, ${s.spec}`}>
              <Avatar initials={s.initials} size={52} style={styles.specialistAvatar} />
              <BodyText medium numberOfLines={1}>{s.name}</BodyText>
              <Meta numberOfLines={1} style={styles.specialistSpec}>{s.spec}</Meta>
              <View style={styles.specialistRating}>
                <Svg width={12} height={12} viewBox="0 0 24 24" fill={colors.warn} stroke={colors.warn} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                  <Path d="m12 2 3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/>
                </Svg>
                <Text style={styles.specialistRatingText}>{s.rating}</Text>
              </View>
            </Pressable>
          ))}
        </ScrollView>

        {/* Recently Searched Hospital */}
        <View style={[styles.sectionHeader, styles.sectionHeaderTop]}>
          <SectionLabel style={styles.sectionTitle}>Recently Searched Hospital</SectionLabel>
          <Pressable
            onPress={() => openDoctors()}
            accessibilityRole="button"
            accessibilityLabel="View all hospitals"
            style={styles.linkButton}>
            <Text style={styles.sectionLink}>View All</Text>
          </Pressable>
        </View>
        <View style={styles.hospitalList}>
          {filteredHospitals.map((h, i) => (
            <Pressable
              key={i}
              style={styles.hospitalRow}
              onPress={() => openDoctors()}
              accessibilityRole="button"
              accessibilityLabel={h.name}>
              <LinearGradient colors={serviceTints.records.tile} start={{x:0, y:0}} end={{x:0.6, y:1}} style={styles.hospitalIconBadge}>
                 <Svg width={22} height={22} viewBox="0 0 24 24" fill="none" stroke={serviceTints.records.icon} strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round">
                    <Path d="M3 21h18M5 21V7l7-4 7 4v14M9 21v-5h6v5M9 10h.01M15 10h.01M12 10h.01"/>
                 </Svg>
              </LinearGradient>
              <View style={styles.hospitalInfo}>
                <BodyText medium numberOfLines={1}>{h.name}</BodyText>
                <View style={styles.hospitalMetaRow}>
                   <Svg width={12} height={12} viewBox="0 0 24 24" fill="none" stroke={colors.muted} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                      <Path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/>
                      <Circle cx={12} cy={10} r={3}/>
                   </Svg>
                   <Meta style={styles.hospitalMetaText} numberOfLines={1}>{h.addr}</Meta>
                </View>
                <View style={styles.hospitalMetaRow}>
                   <Svg width={12} height={12} viewBox="0 0 24 24" fill="none" stroke={colors.muted} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                      <Circle cx={12} cy={12} r={10}/>
                      <Path d="M12 6v6l4 2"/>
                   </Svg>
                   <Meta style={styles.hospitalMetaText}>{h.meta}</Meta>
                </View>
              </View>
            </Pressable>
          ))}
        </View>

      </ScrollView>
    </FrostedCanvas>
  );
}

const styles = StyleSheet.create({
  content: { flex: 1 },
  scrollInner: { paddingHorizontal: sizes.screenHPad, paddingTop: 4, paddingBottom: 48 },

  hero: { marginBottom: space.section },

  searchGlass: { marginBottom: space.major },
  searchRow: { flexDirection: 'row', alignItems: 'center', minHeight: 54, paddingHorizontal: 15 },
  searchInput: { flex: 1, marginLeft: 10, borderWidth: 0, backgroundColor: 'transparent', fontSize: 15 },
  iconButton: {
    width: sizes.hit,
    height: sizes.hit,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: -10,
  },

  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  sectionHeaderTop: { marginTop: space.major },
  sectionTitle: { flex: 1, marginBottom: 0 },
  linkButton: { minHeight: sizes.hit, justifyContent: 'center', paddingLeft: 12 },
  sectionLink: { fontFamily: font.bodyMed, fontSize: 13, color: colors.accentInk },

  recentChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 9, marginTop: space.label },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: sizes.hit,
    borderWidth: 1,
    borderColor: colors.rim,
    backgroundColor: 'rgba(255,255,255,0.5)',
    borderRadius: radius.pill,
    paddingLeft: 15,
  },
  chipMain: { minHeight: sizes.hit, justifyContent: 'center' },
  chipText: { color: colors.ink },
  chipClose: { width: sizes.hit, height: sizes.hit, alignItems: 'center', justifyContent: 'center' },

  specialistsScroll: { gap: 11, paddingTop: space.label, paddingRight: sizes.screenHPad },
  specialistCard: {
    width: 118,
    borderRadius: radius.tile,
    borderWidth: 1,
    borderColor: colors.rim,
    backgroundColor: 'rgba(255,255,255,0.5)',
    padding: 13,
  },
  specialistAvatar: { alignSelf: 'center', marginBottom: 12 },
  specialistSpec: { marginTop: 1 },
  specialistRating: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 9 },
  specialistRatingText: { fontFamily: font.bodySemi, fontSize: 11.5, color: colors.warnInk },

  hospitalList: { marginTop: space.label },
  hospitalRow: { flexDirection: 'row', gap: 14, alignItems: 'center', paddingVertical: 12, minHeight: sizes.hit },
  hospitalIconBadge: {
    width: 54,
    height: 54,
    borderRadius: radius.tile,
    borderWidth: 1,
    borderColor: colors.rim,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hospitalInfo: { flex: 1, minWidth: 0, gap: 4 },
  hospitalMetaRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  hospitalMetaText: { flex: 1 },
});
