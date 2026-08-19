// Patient Profile — Frosted Care. Editable screen reached from the Home
// greeting row (→ has a back button).
//
// SAVES FOR REAL. It used to flash "Profile saved" while writing only to device
// storage, so nothing a patient typed ever reached their record. The six fields
// clinical.Patient actually has columns for now go to
// PATCH /api/patients/<id>/ — clinical.PatientViewSet is a full ModelViewSet and
// a patient's queryset is filtered to `user=self`, so that id is their own row
// and no one else's. The server's response becomes the new baseline: it is the
// authority on what was stored.
//
// Everything the Patient model has NO column for — blood group, pincode,
// preferred language, emergency contact — is device-only and lives in its own
// group, labelled as such. The split by destination is the point: a patient must
// be able to see which of these details a clinician will actually have.
//
// Empty is a real state, not an error: a Clerk user auto-provisioned on first
// sign-in has no clinical.Patient row at all. POSTing one is not a fix —
// PatientSerializer has no `user` field, so a created row would be orphaned
// (user=None) and instantly invisible to its own owner — so the screen says so
// rather than pretending. Loading / error / empty follow
// app/(patient)/appointments.tsx.
//
// One big thing (§1 rule 2): the 40px name. Glass is earned (§1 rule 1): the
// health-record group is the one primary object; the device-only group and the
// closing note are bare / soft.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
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
import { useRouter } from 'expo-router';

import { useDjangoApi } from '@/api/django';
import { usePatientsApi } from '@/api/patients';
import { ApiError, type PatientDto } from '@/api/types';
import { useMe } from '@/api/useMe';
import { ENV } from '@/config/env';
import { DemoBadge } from '@/components/DemoBadge';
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
  SafetyNote,
  SectionLabel,
} from '@/components/frosted';
import { colors, font, sizes, space } from '@/theme/tokens';
import {
  hasSavedPatientProfile,
  loadPatientProfile,
  savePatientProfile,
  type PatientProfile,
} from '@/data/patient-profile';

// Starting point for a profile nothing has been saved to yet. Deliberately NOT
// DEMO_PATIENT_PROFILE: those defaults are a fictional person (age, blood group,
// phone), and pre-filling a real signed-in patient's chart with them would put
// invented clinical data on screen. Blank fields are honest; the record's own
// values arrive from the server below.
const BLANK_PROFILE: PatientProfile = {
  fullName: '',
  age: '',
  sex: '',
  bloodGroup: '',
  contactPhone: '',
  contactEmail: '',
  city: '',
  pincode: '',
  language: '',
  emergencyContact: '',
};

/** Device-only fields as last persisted (blank when nothing is saved yet). */
function loadedExtras(): PatientProfile {
  return hasSavedPatientProfile() ? loadPatientProfile() : BLANK_PROFILE;
}

/** The six PatientProfile keys backed by a clinical.Patient column. */
function fromDto(dto: PatientDto): Pick<
  PatientProfile,
  'fullName' | 'age' | 'sex' | 'city' | 'contactPhone' | 'contactEmail'
> {
  return {
    fullName: dto.name,
    age: String(dto.age),
    sex: dto.gender,
    city: dto.location,
    contactPhone: dto.phone,
    contactEmail: dto.email,
  };
}

type LoadState =
  | { kind: 'loading' }
  | { kind: 'error'; detail: string }
  /** `record: null` = signed in, but no clinical.Patient row exists. */
  | { kind: 'ready'; record: PatientDto | null };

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
  const router = useRouter();
  const { me } = useMe();
  const { listPatients } = usePatientsApi();
  const { request } = useDjangoApi();

  const [state, setState] = useState<LoadState>({ kind: 'loading' });
  const [form, setForm] = useState<PatientProfile>(loadedExtras);
  const [baseline, setBaseline] = useState<PatientProfile>(loadedExtras);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [flash, setFlash] = useState<'record' | 'device' | null>(null);
  const seededFromMe = useRef(false);
  const flashTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const load = useCallback(async () => {
    setState({ kind: 'loading' });
    try {
      // RBAC returns at most the caller's own row, so no client-side filtering.
      const rows = await listPatients();
      const record = rows[0] ?? null;
      setState({ kind: 'ready', record });
      if (record) {
        const merged = { ...loadedExtras(), ...fromDto(record) };
        setForm(merged);
        setBaseline(merged);
      }
    } catch (err) {
      setState({
        kind: 'error',
        detail: err instanceof ApiError ? err.detail : 'Unexpected error',
      });
    }
  }, [listPatients]);

  // Deliberately a mount-only load, not useFocusEffect: re-fetching whenever the
  // screen regains focus would silently discard whatever the patient has typed.
  useEffect(() => {
    void load();
  }, [load]);

  // No record to edit against → offer the authenticated user's own name and
  // email as a starting point. Real values from /api/auth/me/, never invented.
  useEffect(() => {
    if (!me || seededFromMe.current) return;
    if (state.kind !== 'ready' || state.record !== null) return;
    if (hasSavedPatientProfile()) return;
    seededFromMe.current = true;
    const seed = (p: PatientProfile): PatientProfile => ({
      ...p,
      fullName: me.name,
      contactEmail: me.email,
    });
    setForm(seed);
    setBaseline(seed);
  }, [me, state]);

  useEffect(
    () => () => {
      if (flashTimer.current) clearTimeout(flashTimer.current);
    },
    [],
  );

  const set = <K extends keyof PatientProfile>(key: K, val: PatientProfile[K]) =>
    setForm((f) => ({ ...f, [key]: val }));

  const record = state.kind === 'ready' ? state.record : null;
  // DEMO_BYPASS has no server to PATCH — demoResponse ignores the method and
  // echoes the fixture back, which would read as a successful save. So demo mode
  // writes to the device only and says exactly that.
  const savesToRecord = record !== null && !ENV.DEMO_BYPASS;
  const dirty = JSON.stringify(form) !== JSON.stringify(baseline);

  const showFlash = (kind: 'record' | 'device') => {
    setFlash(kind);
    if (flashTimer.current) clearTimeout(flashTimer.current);
    flashTimer.current = setTimeout(() => setFlash(null), 2600);
  };

  const onSave = async () => {
    setSaveError(null);
    setFlash(null);

    const name = form.fullName.trim();
    const age = form.age.trim();
    const email = form.contactEmail.trim();

    if (savesToRecord) {
      // Validate locally what the model constrains, so the patient gets the real
      // reason instead of a bare "HTTP 400" from DRF's field-error envelope.
      if (name === '') {
        setSaveError('Name cannot be empty.');
        return;
      }
      if (age !== '' && !/^\d+$/.test(age)) {
        setSaveError('Age must be a whole number of years.');
        return;
      }
      if (email !== '' && !email.includes('@')) {
        setSaveError('Enter a valid email address, or leave it blank.');
        return;
      }
    }

    setSaving(true);
    try {
      let next = form;
      if (savesToRecord && record) {
        // location / phone / email are blank=True columns, so clearing them is a
        // real edit. name / gender / age are NOT blank-able: an emptied field is
        // omitted (the stored value stands) rather than sent as '' for a 400 —
        // the re-sync below then shows the patient what the record still holds.
        const body: Record<string, string | number> = {
          name,
          location: form.city.trim(),
          phone: form.contactPhone.trim(),
          email,
        };
        if (form.sex.trim() !== '') body.gender = form.sex.trim();
        if (age !== '') body.age = Number(age);

        const updated = await request<PatientDto>(`/api/patients/${record.id}/`, {
          method: 'PATCH',
          body: JSON.stringify(body),
        });
        setState({ kind: 'ready', record: updated });
        next = { ...form, ...fromDto(updated) };
      }
      // The four device-only fields are persisted either way; savePatientProfile
      // writes the whole object, so nothing is left to a stale default.
      savePatientProfile(next);
      setForm(next);
      setBaseline(next);
      showFlash(savesToRecord ? 'record' : 'device');
    } catch (err) {
      setSaveError(
        err instanceof ApiError
          ? `Could not save — ${err.detail}`
          : 'Could not save your profile. Please try again.',
      );
    } finally {
      setSaving(false);
    }
  };

  if (state.kind === 'loading') {
    return (
      <FrostedCanvas>
        <ScreenHeader title="My Profile" />
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.ink} />
        </View>
      </FrostedCanvas>
    );
  }

  if (state.kind === 'error') {
    return (
      <FrostedCanvas>
        <ScreenHeader title="My Profile" />
        <View style={styles.errorWrap}>
          {/* `detail` verbatim: it is the server's own reason (offline, 401, 5xx). */}
          <SafetyNote>{`Could not load your profile — ${state.detail}`}</SafetyNote>
          <InkButton label="Retry" onPress={() => void load()} style={styles.retryBtn} />
        </View>
      </FrostedCanvas>
    );
  }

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

          {ENV.DEMO_BYPASS ? (
            <View style={styles.notice}>
              <DemoBadge />
            </View>
          ) : null}

          {/* Honest empty state: signed in, but nothing to attach edits to. */}
          {record === null ? (
            <View style={styles.notice}>
              <SafetyNote>
                No patient record is linked to your account yet, so nothing here can be
                saved to your health record. Details you enter stay on this device until a
                clinic creates your record.
              </SafetyNote>
            </View>
          ) : null}

          {/* Primary object on glass — the fields that reach the health record. */}
          <SectionLabel style={styles.sectionLabel}>
            {record === null ? 'Personal' : 'In your health record'}
          </SectionLabel>
          <Glass level="heavy" padding={space.glass}>
            <Field label="Full name" value={form.fullName} onChangeText={(v) => set('fullName', v)} placeholder="Your name" autoCapitalize="words" />
            <Field label="Age" value={form.age} onChangeText={(v) => set('age', v)} placeholder="Years" keyboardType="number-pad" />
            <Field label="Sex" value={form.sex} onChangeText={(v) => set('sex', v)} placeholder="Female / Male / Other" autoCapitalize="words" />
            <Field label="Phone" value={form.contactPhone} onChangeText={(v) => set('contactPhone', v)} placeholder="+91 00000 00000" keyboardType="phone-pad" />
            <Field label="Email" value={form.contactEmail} onChangeText={(v) => set('contactEmail', v)} placeholder="you@example.com" keyboardType="email-address" autoCapitalize="none" />
            <Field label="City" value={form.city} onChangeText={(v) => set('city', v)} placeholder="City" autoCapitalize="words" showBorder={false} />
          </Glass>

          {record !== null ? (
            <Meta style={styles.groupNote}>
              MRN {record.mrn} · issued by your clinic and not editable here.
            </Meta>
          ) : null}

          {/* clinical.Patient has no column for any of these, so they cannot be
              sent anywhere. Bare on the canvas, hairlines only. */}
          <SectionLabel style={styles.sectionLabel}>On this device only</SectionLabel>
          <View>
            <Field label="Blood group" value={form.bloodGroup} onChangeText={(v) => set('bloodGroup', v)} placeholder="e.g. O+" />
            <Field label="Pincode" value={form.pincode} onChangeText={(v) => set('pincode', v)} placeholder="000000" keyboardType="number-pad" />
            <Field label="Preferred language" value={form.language} onChangeText={(v) => set('language', v)} placeholder="e.g. English" autoCapitalize="words" />
            <Field label="Emergency contact" value={form.emergencyContact} onChangeText={(v) => set('emergencyContact', v)} placeholder="+91 00000 00000" keyboardType="phone-pad" showBorder={false} />
            <Hairline />
          </View>

          {saveError ? (
            <View style={styles.notice} accessibilityLiveRegion="polite">
              <SafetyNote>{saveError}</SafetyNote>
            </View>
          ) : null}

          {flash ? (
            <View style={styles.savedBanner} accessibilityLiveRegion="polite">
              <Chip tone="ok">
                {flash === 'record' ? 'Saved to your health record' : 'Saved on this device'}
              </Chip>
            </View>
          ) : null}

          <ButtonRow style={styles.actions}>
            <GhostButton
              label="Cancel"
              style={styles.action}
              disabled={!dirty || saving}
              onPress={() => {
                setForm(baseline);
                setSaveError(null);
              }}
              accessibilityLabel="Discard changes"
            />
            <InkButton
              label={saving ? 'Saving…' : 'Save changes'}
              style={styles.action}
              disabled={!dirty || saving}
              onPress={() => void onSave()}
              accessibilityLabel="Save changes"
            />
          </ButtonRow>

          <Glass level="soft" padding={space.glass} style={styles.closing}>
            <Meta>
              {savesToRecord
                ? 'Name, age, sex, phone, email and city are saved to your health record. Blood group, pincode, preferred language and emergency contact are kept on this device.'
                : 'Everything here is kept on this device only — nothing is sent to your health record.'}
            </Meta>
          </Glass>

          {/* The only route to sign-out and on-device AI models is /settings, and
              no patient screen linked to it before this. */}
          <SectionLabel style={styles.sectionLabel}>App</SectionLabel>
          <Meta>Sign out, interface language and on-device AI models live in Settings.</Meta>
          <GhostButton
            label="Open settings"
            onPress={() => router.push('/settings')}
            style={styles.settingsBtn}
            accessibilityLabel="Open settings"
          />
        </ScrollView>
      </KeyboardAvoidingView>
    </FrostedCanvas>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  scrollInner: { paddingHorizontal: sizes.screenHPad, paddingTop: 10 },

  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  errorWrap: { paddingHorizontal: sizes.screenHPad, paddingTop: space.section },
  retryBtn: { alignSelf: 'flex-start', marginTop: space.label },

  avatar: { marginBottom: space.label },
  lede: { marginTop: 10 },

  sectionLabel: { marginTop: space.section },
  groupNote: { marginTop: space.label },
  notice: { marginTop: space.label },

  field: { paddingVertical: 12 },
  fieldLabel: { fontFamily: font.body, fontSize: 12, color: colors.muted, marginBottom: 5 },
  fieldInput: { fontFamily: font.body, fontSize: 15, color: colors.ink, padding: 0, minHeight: 22 },

  savedBanner: { marginTop: space.section },

  actions: { marginTop: space.section },
  action: { flex: 1 },

  closing: { marginTop: space.section },
  settingsBtn: { alignSelf: 'flex-start', marginTop: space.label },
});
