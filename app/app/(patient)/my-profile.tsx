// Patient Profile — Frosted Care. Editable screen reached from the Home
// quick-access grid (→ has a back button). Seeds name/email from useMe on first
// run, edits with useState, persists via src/data/patient-profile.ts.
//
// One big thing (§1 rule 2): the 40px name. Glass is earned (§1 rule 1): the
// PERSONAL group is the one primary object; the other two groups are bare on
// the canvas with hairline row separators.
import React, { useEffect, useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  type TextInputProps,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useMe } from '@/api/useMe';
import { ScreenHeader } from '@/components/ScreenHeader';
import {
  Avatar,
  ButtonRow,
  Chip,
  FrostedCanvas,
  GhostButton,
  Glass,
  Greeting,
  Hairline,
  InkButton,
  Meta,
  SectionLabel,
} from '@/components/frosted';
import { colors, font, sizes, space } from '@/theme/tokens';
import {
  hasSavedPatientProfile,
  loadPatientProfile,
  savePatientProfile,
  type PatientProfile,
} from '@/data/patient-profile';

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const first = parts[0]?.[0] ?? '';
  const last = parts.length > 1 ? parts[parts.length - 1][0] : '';
  return (first + last).toUpperCase() || 'ME';
}

function Field({
  label,
  value,
  onChangeText,
  placeholder,
  keyboardType,
  autoCapitalize = 'sentences',
  showBorder = true,
}: {
  label: string;
  value: string;
  onChangeText: (t: string) => void;
  placeholder?: string;
  keyboardType?: TextInputProps['keyboardType'];
  autoCapitalize?: TextInputProps['autoCapitalize'];
  showBorder?: boolean;
}) {
  return (
    <View>
      <View style={styles.field}>
        <Text style={styles.fieldLabel}>{label}</Text>
        <TextInput
          style={styles.fieldInput}
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={colors.muted}
          keyboardType={keyboardType}
          autoCapitalize={autoCapitalize}
          autoCorrect={false}
          accessibilityLabel={label}
        />
      </View>
      {showBorder ? <Hairline soft /> : null}
    </View>
  );
}

export default function PatientProfileScreen() {
  const insets = useSafeAreaInsets();
  const { me } = useMe();

  const [form, setForm] = useState<PatientProfile>(() => loadPatientProfile());
  const [saved, setSaved] = useState<PatientProfile>(() => loadPatientProfile());
  const [flash, setFlash] = useState(false);
  const mergedMe = useRef(false);
  const flashTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!me || mergedMe.current) return;
    mergedMe.current = true;
    if (!hasSavedPatientProfile()) {
      const seed = (p: PatientProfile): PatientProfile => ({ ...p, fullName: me.name, contactEmail: me.email });
      setForm(seed);
      setSaved(seed);
    }
  }, [me]);

  useEffect(() => () => { if (flashTimer.current) clearTimeout(flashTimer.current); }, []);

  const set = <K extends keyof PatientProfile>(key: K, val: PatientProfile[K]) =>
    setForm((f) => ({ ...f, [key]: val }));

  const dirty = JSON.stringify(form) !== JSON.stringify(saved);

  const onSave = () => {
    savePatientProfile(form);
    setSaved(form);
    setFlash(true);
    if (flashTimer.current) clearTimeout(flashTimer.current);
    flashTimer.current = setTimeout(() => setFlash(false), 2600);
  };

  const avatarInitials = me?.initials ?? initialsOf(form.fullName);

  return (
    <FrostedCanvas>
      <ScreenHeader title="My Profile" />
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[styles.scrollInner, { paddingBottom: insets.bottom + space.major }]}>
          {/* Identity — the single avatar treatment, initials in white (§6). */}
          <Avatar initials={avatarInitials} size={46} style={styles.avatar} />
          <Greeting numberOfLines={2}>{form.fullName || me?.name || 'Patient'}</Greeting>
          <Meta style={styles.lede} numberOfLines={1}>{form.city || 'Edit your profile'}</Meta>

          {/* Primary object on glass. */}
          <SectionLabel style={styles.sectionLabel}>Personal</SectionLabel>
          <Glass level="heavy" padding={space.glass}>
            <Field label="Full name" value={form.fullName} onChangeText={(v) => set('fullName', v)} placeholder="Your name" autoCapitalize="words" />
            <Field label="Age" value={form.age} onChangeText={(v) => set('age', v)} placeholder="0" keyboardType="number-pad" />
            <Field label="Sex" value={form.sex} onChangeText={(v) => set('sex', v)} placeholder="Female / Male / Other" autoCapitalize="words" />
            <Field label="Blood group" value={form.bloodGroup} onChangeText={(v) => set('bloodGroup', v)} placeholder="e.g. O+" showBorder={false} />
          </Glass>

          {/* The rest are lists of rows — bare on the canvas, hairlines only. */}
          <SectionLabel style={styles.sectionLabel}>Contact</SectionLabel>
          <View>
            <Field label="Phone" value={form.contactPhone} onChangeText={(v) => set('contactPhone', v)} placeholder="+91 00000 00000" keyboardType="phone-pad" />
            <Field label="Email" value={form.contactEmail} onChangeText={(v) => set('contactEmail', v)} placeholder="you@example.com" keyboardType="email-address" autoCapitalize="none" />
            <Field label="Emergency contact" value={form.emergencyContact} onChangeText={(v) => set('emergencyContact', v)} placeholder="+91 00000 00000" keyboardType="phone-pad" showBorder={false} />
            <Hairline />
          </View>

          <SectionLabel style={styles.sectionLabel}>Location &amp; language</SectionLabel>
          <View>
            <Field label="City" value={form.city} onChangeText={(v) => set('city', v)} placeholder="City" autoCapitalize="words" />
            <Field label="Pincode" value={form.pincode} onChangeText={(v) => set('pincode', v)} placeholder="000000" keyboardType="number-pad" />
            <Field label="Preferred language" value={form.language} onChangeText={(v) => set('language', v)} placeholder="e.g. English" autoCapitalize="words" showBorder={false} />
            <Hairline />
          </View>

          {flash ? (
            <View style={styles.savedBanner} accessibilityLiveRegion="polite">
              <Chip tone="ok">Profile saved</Chip>
            </View>
          ) : null}

          <ButtonRow style={styles.actions}>
            <GhostButton
              label="Cancel"
              style={styles.action}
              disabled={!dirty}
              onPress={() => setForm(saved)}
              accessibilityLabel="Discard changes"
            />
            <InkButton
              label="Save changes"
              style={styles.action}
              disabled={!dirty}
              onPress={onSave}
              accessibilityLabel="Save changes"
            />
          </ButtonRow>

          <Glass level="soft" padding={space.glass} style={styles.closing}>
            <Meta>Your profile is saved on this device.</Meta>
          </Glass>
        </ScrollView>
      </KeyboardAvoidingView>
    </FrostedCanvas>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  scrollInner: { paddingHorizontal: sizes.screenHPad, paddingTop: 10 },

  avatar: { marginBottom: space.label },
  lede: { marginTop: 10 },

  sectionLabel: { marginTop: space.section },

  field: { paddingVertical: 12 },
  fieldLabel: { fontFamily: font.body, fontSize: 12, color: colors.muted, marginBottom: 5 },
  fieldInput: { fontFamily: font.body, fontSize: 15, color: colors.ink, padding: 0, minHeight: 22 },

  savedBanner: { marginTop: space.section },

  actions: { marginTop: space.section },
  action: { flex: 1 },

  closing: { marginTop: space.section },
});
