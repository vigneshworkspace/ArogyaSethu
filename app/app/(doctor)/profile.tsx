// Doctor Profile — editable, tab-root screen (no back button; uses DoctorTabBar).
// Prefills from a demo profile (src/data/doctor-profile.ts) merged with the live
// useMe name/email on first run, edits with real useState, and persists via a
// localStorage-style util so changes survive a reload.
//
// DEVICE-LOCAL ON PURPOSE — do not "fix" by inventing an endpoint. Django has no
// profile write path this app can reach: `/api/auth/me/` is GET-only
// (accounts.MeView), and `clinical.Doctor` — which a doctor MAY PATCH — carries
// only name/speciality/hospitalName/city/pincode/status, has no column for the
// fee, bio, experience or contact fields below, and no endpoint reveals which
// Doctor row belongs to the caller. Availability is the same story twice over:
// `Doctor.status` exists but booking (clinical.AppointmentViewSet.create) never
// consults it, so persisting it would change a directory chip while still
// leaving an "off duty" doctor bookable. Every label here therefore says
// "on this device" and claims nothing about the server.
//
// Frosted Care (design.md): the ONE oversized element is the 40px <Greeting>
// carrying the doctor's name. Two blocks earn glass — the availability picker
// and the form itself, which is a single soft panel rather than a panel per
// section (§1, §8). Fields are hairline rows; Save/Cancel is one <ButtonRow>
// of <InkButton> + <GhostButton>, never a coloured destructive pair. The
// Settings entry is a bare hairline row — it is the doctor portal's only route
// to sign-out.
import React, { useEffect, useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  type TextInputProps,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import Svg, { Path } from 'react-native-svg';

import { useMe } from '@/api/useMe';
import { DoctorTabBar } from '@/components/DoctorTabBar';
import {
  Avatar,
  ButtonRow,
  CardTitle,
  Chip,
  FrostedCanvas,
  GhostButton,
  Glass,
  Greeting,
  Hairline,
  InkButton,
  Meta,
  SafetyNote,
  SectionLabel,
} from '@/components/frosted';
import { colors, font, radius, sizes, space, type } from '@/theme/tokens';
import {
  type Availability,
  type DoctorProfile,
  hasSavedDoctorProfile,
  loadDoctorProfile,
  saveDoctorProfile,
} from '@/data/doctor-profile';

const AVAILABILITY: { key: Availability; label: string }[] = [
  { key: 'available', label: 'Available' },
  { key: 'busy', label: 'Busy' },
  { key: 'off', label: 'Off duty' },
];

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const first = parts[0]?.[0] ?? '';
  const last = parts.length > 1 ? parts[parts.length - 1][0] : '';
  return (first + last).toUpperCase() || 'DR';
}

// One hairline field row: an 11.5px uppercase label over a 15px ink input. The
// last field in a group omits its rule.
function Field({
  label,
  value,
  onChangeText,
  placeholder,
  keyboardType,
  autoCapitalize = 'sentences',
  multiline = false,
  showBorder = true,
}: {
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
  keyboardType?: TextInputProps['keyboardType'];
  autoCapitalize?: TextInputProps['autoCapitalize'];
  multiline?: boolean;
  showBorder?: boolean;
}) {
  return (
    <View>
      <View style={styles.field}>
        <Text style={styles.fieldLabel}>{label}</Text>
        <TextInput
          style={[styles.fieldInput, multiline && styles.fieldInputMultiline]}
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={colors.muted}
          keyboardType={keyboardType}
          autoCapitalize={autoCapitalize}
          autoCorrect={false}
          multiline={multiline}
          accessibilityLabel={label}
        />
      </View>
      {showBorder ? <Hairline soft /> : null}
    </View>
  );
}

export default function DoctorProfileScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { me } = useMe();

  const [form, setForm] = useState<DoctorProfile>(() => loadDoctorProfile());
  const [saved, setSaved] = useState<DoctorProfile>(() => loadDoctorProfile());
  const [flash, setFlash] = useState(false);
  const mergedMe = useRef(false);
  const flashTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // On first run (nothing persisted yet) seed name/email from the live user, so
  // the profile reflects useMe. After the first save, stored values win.
  useEffect(() => {
    if (!me || mergedMe.current) return;
    mergedMe.current = true;
    if (!hasSavedDoctorProfile()) {
      const seed = (p: DoctorProfile): DoctorProfile => ({
        ...p,
        fullName: me.name,
        contactEmail: me.email,
      });
      setForm(seed);
      setSaved(seed);
    }
  }, [me]);

  useEffect(
    () => () => {
      if (flashTimer.current) clearTimeout(flashTimer.current);
    },
    [],
  );

  const set = <K extends keyof DoctorProfile>(key: K, val: DoctorProfile[K]) =>
    setForm((f) => ({ ...f, [key]: val }));

  const dirty = JSON.stringify(form) !== JSON.stringify(saved);

  const onSave = () => {
    saveDoctorProfile(form);
    setSaved(form);
    setFlash(true);
    if (flashTimer.current) clearTimeout(flashTimer.current);
    flashTimer.current = setTimeout(() => setFlash(false), 2600);
  };

  const onCancel = () => setForm(saved);

  const avatarInitials = me?.initials ?? initialsOf(form.fullName);

  return (
    <FrostedCanvas>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[
            styles.scrollInner,
            {
              paddingTop: insets.top + 20,
              paddingBottom: insets.bottom + sizes.tabBarHeight + 56,
            },
          ]}>
          {/* ── the ONE oversized element ──────────────────────────── */}
          <View style={styles.header}>
            <View style={styles.headerText}>
              <SectionLabel>Your profile</SectionLabel>
              <Greeting>{form.fullName || me?.name || 'Doctor'}</Greeting>
              <Meta style={styles.headerSub} numberOfLines={1}>
                {form.speciality || 'Edit your profile'}
              </Meta>
            </View>
            <Avatar initials={avatarInitials} size={46} />
          </View>

          {/* ── availability, on light glass ───────────────────────── */}
          <SectionLabel>Availability</SectionLabel>
          <Glass level="light" radius={radius.button} style={styles.segmentBelow}>
            <View style={styles.segment}>
              {AVAILABILITY.map((opt) => {
                const active = form.availability === opt.key;
                return (
                  <Pressable
                    key={opt.key}
                    accessibilityRole="button"
                    accessibilityLabel={opt.label}
                    accessibilityState={{ selected: active }}
                    onPress={() => set('availability', opt.key)}
                    style={[styles.segmentBtn, active && styles.segmentBtnActive]}>
                    <Text style={[styles.segmentText, active && styles.segmentTextActive]}>
                      {opt.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </Glass>

          {/* Booking never consults this — promise nothing it does not do. */}
          <SafetyNote style={styles.availabilityNote}>
            Availability is stored on this device only. It does not change your public listing and
            does not stop patients booking you.
          </SafetyNote>

          {/* ── one glass panel for the whole form, hairline rows ──── */}
          <Glass level="soft" padding={space.glass} style={styles.formGlass}>
            <SectionLabel>Profile</SectionLabel>
            <Field
              label="Full name"
              value={form.fullName}
              onChangeText={(v) => set('fullName', v)}
              placeholder="Dr. Full Name"
              autoCapitalize="words"
            />
            <Field
              label="Speciality"
              value={form.speciality}
              onChangeText={(v) => set('speciality', v)}
              placeholder="e.g. General Physician"
              autoCapitalize="words"
            />
            <Field
              label="Hospital / clinic"
              value={form.hospital}
              onChangeText={(v) => set('hospital', v)}
              placeholder="Clinic or hospital name"
              autoCapitalize="words"
            />
            <Field
              label="City"
              value={form.city}
              onChangeText={(v) => set('city', v)}
              placeholder="City"
              autoCapitalize="words"
            />
            <Field
              label="Pincode"
              value={form.pincode}
              onChangeText={(v) => set('pincode', v)}
              placeholder="000000"
              keyboardType="number-pad"
              showBorder={false}
            />

            <SectionLabel style={styles.groupLabel}>Practice</SectionLabel>
            <Field
              label="Years of experience"
              value={form.yearsExperience}
              onChangeText={(v) => set('yearsExperience', v)}
              placeholder="0"
              keyboardType="number-pad"
            />
            <Field
              label="Consultation fee (₹)"
              value={form.consultationFee}
              onChangeText={(v) => set('consultationFee', v)}
              placeholder="0"
              keyboardType="number-pad"
            />
            <Field
              label="Short bio"
              value={form.bio}
              onChangeText={(v) => set('bio', v)}
              placeholder="A sentence or two about your practice"
              multiline
              showBorder={false}
            />

            <SectionLabel style={styles.groupLabel}>Contact</SectionLabel>
            <Field
              label="Email"
              value={form.contactEmail}
              onChangeText={(v) => set('contactEmail', v)}
              placeholder="you@example.com"
              keyboardType="email-address"
              autoCapitalize="none"
            />
            <Field
              label="Phone"
              value={form.contactPhone}
              onChangeText={(v) => set('contactPhone', v)}
              placeholder="+91 00000 00000"
              keyboardType="phone-pad"
              showBorder={false}
            />
          </Glass>

          {/* There is no profile write endpoint — never imply the server has this. */}
          <SafetyNote style={styles.formNote}>
            These details are saved on this device only. The server has no doctor-profile update
            endpoint yet, so patients and pharmacies do not see them.
          </SafetyNote>

          {flash ? (
            <View style={styles.savedRow} accessibilityLiveRegion="polite">
              <Chip tone="mute">Saved on this device</Chip>
            </View>
          ) : null}

          <ButtonRow style={styles.actions}>
            <InkButton
              label="Save on this device"
              disabled={!dirty}
              onPress={onSave}
              style={styles.flex1}
            />
            <GhostButton label="Cancel" disabled={!dirty} onPress={onCancel} style={styles.flex1} />
          </ButtonRow>

          {/* ── account: the doctor portal's only route to sign-out ── */}
          <SectionLabel style={styles.accountLabel}>Account</SectionLabel>
          <Hairline soft />
          <Pressable
            style={({ pressed }) => [styles.settingsRow, pressed && styles.settingsRowPressed]}
            onPress={() => router.push('/settings')}
            accessibilityRole="button"
            accessibilityLabel="Settings: language, on-device models and sign out">
            <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={colors.ink} strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round">
              <Path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6" />
            </Svg>
            <View style={styles.settingsInfo}>
              <CardTitle small numberOfLines={1}>
                Settings
              </CardTitle>
              <Meta style={styles.settingsSub}>Language, on-device models, sign out</Meta>
            </View>
            <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke={colors.faint} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
              <Path d="m9 18 6-6-6-6" />
            </Svg>
          </Pressable>
          <Hairline soft />
        </ScrollView>
      </KeyboardAvoidingView>

      <DoctorTabBar />
    </FrostedCanvas>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  flex1: { flex: 1 },
  scrollInner: { paddingHorizontal: sizes.screenHPad },

  header: { flexDirection: 'row', alignItems: 'flex-start', gap: 16, marginBottom: space.section },
  headerText: { flex: 1, minWidth: 0 },
  headerSub: { marginTop: 8 },

  segmentBelow: { marginBottom: space.label },
  availabilityNote: { marginBottom: space.section },
  segment: { flexDirection: 'row', padding: 4, gap: 4 },
  segmentBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    height: sizes.hit,
    borderRadius: 10,
  },
  segmentBtnActive: { backgroundColor: colors.ink },
  segmentText: { fontFamily: font.bodyMed, fontSize: 13, color: colors.body },
  segmentTextActive: { color: '#FFFFFF' },

  formGlass: { marginBottom: space.section },
  groupLabel: { marginTop: space.major },

  field: { paddingVertical: 13 },
  fieldLabel: { ...type.label, marginBottom: 7 },
  fieldInput: { fontFamily: font.bodyMed, fontSize: 15, color: colors.ink, padding: 0, minHeight: 22 },
  fieldInputMultiline: { minHeight: 58, textAlignVertical: 'top' },

  formNote: { marginBottom: space.label },
  savedRow: { marginBottom: space.label },
  actions: { marginTop: 0 },

  accountLabel: { marginTop: space.major },
  settingsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
    paddingVertical: 15,
    minHeight: sizes.hit,
  },
  settingsRowPressed: { opacity: 0.7 },
  settingsInfo: { flex: 1, minWidth: 0 },
  settingsSub: { marginTop: 3 },
});
