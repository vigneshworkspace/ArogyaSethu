# TODO — Build "Provider & Admin Screens" in the Expo app

**Status:** ready to implement.
**Audience:** an AI coding agent with no prior context on this repo. Follow every step in order, top to bottom. Do not skip steps. Do not improvise beyond what this file says. Where this file gives an exact color, size, or file path, use exactly that value — do not approximate.

This file lives at the **main repo root** on purpose, even though the code you write lives elsewhere (see §0). Do not move it into a worktree.

---

## 0. Where you are, where the code goes

This repo has two frontends side by side:
1. A legacy Vite + React web app at the repo root (`App.tsx`, `components/`, `vite.config.ts`). **Ignore it. Not your target.**
2. An Expo React Native app under `app/`. **This is your target.** All file paths in this document (e.g. `app/app/(doctor)/index.tsx`) are relative to whatever directory contains that `app/` folder — see below for how to find it.

**First, check which of these two situations you're in:**

- **If you already see an `app/` directory** at the root of your current checkout (containing `app/app/_layout.tsx`, `app/package.json`, etc.) — you're already in the right place. Treat your current root as the working directory for every path/command in this file. Skip to §1.
- **If you do NOT see an `app/` directory** at your current root (e.g. you only see `App.tsx`, `components/`, `backend/` — the legacy Vite app) — you are on the wrong branch. The Expo scaffold lives on a branch called `worktree-job-1-foundation-auth`, pushed to `origin`. Run:
  ```
  git fetch origin worktree-job-1-foundation-auth
  git checkout worktree-job-1-foundation-auth
  ```
  After checking out that branch, `app/` will exist at your repo root. Treat that root as the working directory for every path/command in this file (i.e. `app/app/(doctor)/index.tsx` is directly under your repo root — do not additionally prefix it with any worktree path). If that branch doesn't exist on `origin` when you check, stop and ask before scaffolding a brand-new Expo project from scratch — do not silently recreate it, it would diverge from other in-progress work on that branch.

Ignore the `CLAUDE.md` at that branch's root — it describes the legacy Vite stack and is stale for this task. The real stack is the Expo app under `app/`, exactly as set up already (SDK 57, expo-router, TypeScript, React Native — no NativeWind, no Tailwind, no UI kit).

**Design source file:** `docs/design/Provider & Admin Screens.dc.html` — present at the repo root's `docs/design/` on the `worktree-job-1-foundation-auth` branch. Open and read the whole file with your file-read tool before writing any code.

**A companion job already done, read it for pattern reference:** `docs/superpowers/plans/job-9-patient-more-screens.md` (same branch, repo-root-relative path). It ported a different design file (patient screens) into this same Expo app and already set up: font loading, the icon-porting strategy, the gradient strategy, and headless verification commands. **Check whether its setup steps (§2 in that file — installing `react-native-svg`, `expo-linear-gradient`, `expo-font`, the two Google Font packages, and the font-loading code in `app/app/_layout.tsx`) have already been applied.** If yes, do not repeat them — skip straight to §2 below and start from the mock-data file. If no (job-9 was never run), do that setup first, following job-9 §2.1 and §2.2 exactly, then continue here.

**What this design file actually contains:** the title says "Provider & Admin Screens" but it does **not** contain separate admin-portal screens (no stats dashboard, no user list, no triage log, no model board). It contains 9 screens: 5 doctor screens, 2 pharmacy screens, and 2 shared screens (used by any role). Build exactly those 9. Do not invent admin screens to match the title — they are simply not in this file.

**Definition of done:** all 9 screens below render with mock data, every screen-to-screen navigation listed in §4 works, the one real interactive control (the on-duty toggle, §5.1) actually toggles local state, `npx tsc --noEmit` and `npm run lint` both pass, and the headless build check in §6 completes without a fatal error.

---

## 1. Read this before touching the design file — the same fake-syntax translations from job-9 apply here

- `{{ expr }}` → a real JS/JSX value, e.g. `{expr}`.
- `<sc-for list="{{ items }}" as="x">...</sc-for>` → `{items.map((x) => (...))}`.
- `<sc-if value="{{ cond }}">...</sc-if>` → `{cond && (...)}`.
- The `9:41` / signal / wifi / battery row at the top of every screen is a fake status bar baked into the mockup — **skip it entirely**, the OS draws the real one.
- The rounded 390×844 phone-frame `<div>` with the big drop-shadow around every screen is the design tool's device frame — **skip it**, a real phone provides its own bezel.
- The `<script type="text/x-dc" data-dc-script>` block at the bottom (`class Component extends DCLogic { state = {...}; renderVals() {...} }`) is the mock-data + local-state generator for every screen in this file. You will port it into a TypeScript file (§2) and, for the one screen with real local state (§5.1), a `useState` call.
- Every inline `<svg>` is a real icon — port it exactly, see the tag-mapping table in §3. Do not substitute an icon-font glyph for it.
- One mock-data array in the source, `transcript` (a chat message list), is defined by the script but is **not used by any of the 9 screens** in this file — it's leftover from another screen elsewhere in the design system. Do not port it, and do not go looking for a screen to put it on.

---

## 2. Mock data file

Create `app/src/data/provider-mock-screens.ts`. Port the `renderVals()` logic from the bottom of the design file, almost verbatim, as typed exported constants — same approach as job-9's `patient-mock-screens.ts`.

```ts
export const levelPalette = {
  RED: { chipBg: '#FCE8E8', chipFg: '#D23B3B' },
  YELLOW: { chipBg: '#FFF3E0', chipFg: '#C77700' },
  GREEN: { chipBg: '#E6F4EA', chipFg: '#1E7B3C' },
  BLUE: { chipBg: '#E7F0FF', chipFg: '#093095' },
  'No triage': { chipBg: '#EEF1FB', chipFg: '#8A8FA3' },
} as const;
export type UrgencyLevel = keyof typeof levelPalette;

export type Appointment = {
  time: string; patient: string; initials: string; level: UrgencyLevel;
  rationale: string; video: boolean; inWindow: boolean;
};
export const doctorToday: Appointment[] = [
  { time: '9:00 AM', patient: 'Ravi Menon', initials: 'RM', level: 'RED', rationale: 'Chest pain radiating to left arm', video: true, inWindow: true },
  { time: '9:30 AM', patient: 'Sara Kapoor', initials: 'SK', level: 'YELLOW', rationale: 'Persistent fever, 3 days', video: false, inWindow: false },
  { time: '10:15 AM', patient: 'Tom Alvarez', initials: 'TA', level: 'GREEN', rationale: 'Seasonal allergy follow-up', video: true, inWindow: false },
  { time: '11:00 AM', patient: 'Nadia Rahman', initials: 'NR', level: 'No triage', rationale: 'No triage completed', video: false, inWindow: false },
];

export type XrayBar = { label: string; pct: number; top: boolean };
export const xrayBars: XrayBar[] = [
  { label: 'Pneumonia', pct: 68, top: true },
  { label: 'Pleural effusion', pct: 16, top: false },
  { label: 'Normal', pct: 11, top: false },
  { label: 'Nodule', pct: 5, top: false },
];

export type PharmacyOption = { name: string; dist: string; stock: string; status: 'ok' | 'low' | 'out' };
export const pharmacyOptions: PharmacyOption[] = [
  { name: 'Vihaa Pharmacy', dist: '1.2 km', stock: 'In stock', status: 'ok' },
  { name: 'MedPlus Care', dist: '2.4 km', stock: 'Low · 4 left', status: 'low' },
  { name: 'CarePharm', dist: '3.1 km', stock: 'Out of stock', status: 'out' },
];
export const pharmacyStatusPalette = {
  ok: { chipBg: '#E6F4EA', chipFg: '#1E7B3C', border: '#093095' },
  low: { chipBg: '#FFF3E0', chipFg: '#C77700', border: '#EEF1FB' },
  out: { chipBg: '#FCE8E8', chipFg: '#D23B3B', border: '#EEF1FB' },
} as const;

export type MyPatient = { name: string; initials: string; last: string; note: string };
export const myPatients: MyPatient[] = [
  { name: 'Ravi Menon', initials: 'RM', last: 'Today', note: 'Cardiac review · follow-up' },
  { name: 'Sara Kapoor', initials: 'SK', last: '2 days ago', note: 'Viral fever' },
  { name: 'Tom Alvarez', initials: 'TA', last: '1 week ago', note: 'Allergic rhinitis' },
  { name: 'Priya Nair', initials: 'PN', last: '2 weeks ago', note: 'Hypertension · stable' },
  { name: 'Daniel Cho', initials: 'DC', last: '1 month ago', note: 'Post-op check' },
];

export type QueueItem = { med: string; qty: string; patient: string; doctor: string; time: string; prio: UrgencyLevel };
export const prescriptionQueue: QueueItem[] = [
  { med: 'Amoxicillin 500mg', qty: '×21', patient: 'Ravi Menon', doctor: 'Dr. Bennett', time: '10:02 AM', prio: 'RED' },
  { med: 'Paracetamol 650mg', qty: '×20', patient: 'Sara Kapoor', doctor: 'Dr. Bennett', time: '9:41 AM', prio: 'YELLOW' },
  { med: 'Cetirizine 10mg', qty: '×14', patient: 'Tom Alvarez', doctor: 'Dr. Lehner', time: 'Yesterday', prio: 'GREEN' },
];

export type InventoryItem = { name: string; cat: string; qty: number; low: boolean };
export const inventory: InventoryItem[] = [
  { name: 'Amoxicillin 500mg', cat: 'Antibiotic', qty: 128, low: false },
  { name: 'Paracetamol 650mg', cat: 'Analgesic', qty: 340, low: false },
  { name: 'Cetirizine 10mg', cat: 'Antihistamine', qty: 8, low: true },
  { name: 'Metformin 500mg', cat: 'Antidiabetic', qty: 5, low: true },
  { name: 'Atorvastatin 20mg', cat: 'Statin', qty: 76, low: false },
];

export type ModelStatus = { name: string; ver: string; status: string };
export const modelStatuses: ModelStatus[] = [
  { name: 'triage-tree', ver: 'v1.2', status: 'Loaded' },
  { name: 'xray-swin', ver: 'v0.9', status: 'Downloading 64%' },
  { name: 'cough-hear', ver: 'v1.0', status: 'Downloaded' },
  { name: 'medgemma-2b', ver: 'v0.4', status: 'Stub' },
];
export function modelStatusColors(status: string): { chipBg: string; chipFg: string } {
  if (status === 'Loaded') return { chipBg: '#E6F4EA', chipFg: '#1E7B3C' };
  if (status === 'Downloaded') return { chipBg: '#E7F0FF', chipFg: '#093095' };
  if (status === 'Stub') return { chipBg: '#FFF3E0', chipFg: '#C77700' };
  if (status.startsWith('Download')) return { chipBg: '#FFF3E0', chipFg: '#C77700' }; // "Downloading NN%"
  return { chipBg: '#EEF1FB', chipFg: '#5B6070' };
}
```

Every screen imports what it needs from `@/data/provider-mock-screens` (the `@/` alias resolves to `app/src/`, same convention already used by `_layout.tsx`). Never inline mock arrays inside a screen file.

---

## 3. Icon, gradient, and font conventions — same rules as job-9, restated here so this file stands alone

Import icons from `react-native-svg`: `import Svg, { Path, Rect, Circle, G } from 'react-native-svg';` (only import what a given file uses). Port every inline `<svg>` from the design mechanically:

| design HTML | react-native-svg |
|---|---|
| `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2">` | `<Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2.2}>` — replace `currentColor` with the real color used at that call site (see each screen's icon color below) |
| `<path d="m15 18-6-6 6-6"/>` | `<Path d="m15 18-6-6 6-6"/>` — copy `d` unchanged |
| `<rect x="9" y="2" width="6" height="12" rx="3"/>` | `<Rect x={9} y={2} width={6} height={12} rx={3}/>` — numeric attrs become `{number}` |
| `<circle cx="12" cy="9" r="4"/>` | `<Circle cx={12} cy={9} r={4}/>` |
| hyphenated attrs (`stroke-width`, `stroke-linecap`, `stroke-linejoin`) | camelCase (`strokeWidth`, `strokeLinecap`, `strokeLinejoin`) |
| `transform="rotate(135 12 12)"` on an SVG element | leave unchanged, react-native-svg accepts SVG transform strings as-is |

Gradients: `import { LinearGradient } from 'expo-linear-gradient';`. Every `linear-gradient(160deg, colorA, colorB)` avatar/icon-badge background in this file uses one of these two color pairs — always render with `start={{x:0,y:0}} end={{x:0.3,y:1}}`:
- `#2C57C4` → `#093095` (used for doctor avatar badges, e.g. "AB" initials)
- `#DDE3F7` → `#C7D2F1` (used for patient avatar badges, e.g. "RM" initials)

Two exceptions where the design uses a gradient RN can't do natively — simplify, do not add a new dependency for these:
- The X-ray screen's dark image placeholder (`radial-gradient(circle at 50% 40%,#2b3242,#0b0f18)`) → use a plain `View` with solid `backgroundColor: '#151a28'` (roughly the midpoint color). Do not attempt a radial gradient.
- The video-call screen's background (`radial-gradient(circle at 50% 32%,#20305e,#0A1330 70%)`) → use `LinearGradient colors={['#20305e', '#0A1330']} start={{x:0.5,y:0}} end={{x:0.5,y:1}}` covering the whole screen as a linear approximation.
- Any `backdrop-filter: blur(...)` (the translucent circular call-control buttons) → skip the blur, just use the plain translucent `backgroundColor` (e.g. `'rgba(255,255,255,0.16)'`). Do not add `expo-blur` for this.

Fonts: use `Poppins_400Regular` / `Poppins_500Medium` / `Poppins_600SemiBold` / `Poppins_700Bold` for body text and `LeagueSpartan_700Bold` / `LeagueSpartan_800ExtraBold` for headings, per the weights given in each screen section below — these are the same font constants job-9 registered in `app/app/_layout.tsx`. If job-9's font setup was never applied (§0), do it now before continuing, following job-9's plan file §2.1–§2.2 exactly.

---

## 4. Route scaffold (no auth) and navigation wiring

There is currently no `(doctor)` or `(pharmacy)` route group, no top-level `settings.tsx`, and no `call/[channel].tsx` in `app/app/`. Create this minimal, auth-free scaffold — same philosophy as job-9's `(patient)` scaffold: just enough structure to host and navigate between these 9 screens, no Clerk, no RoleGate, no backend calls anywhere in this job.

Create `app/app/(doctor)/_layout.tsx`:
```tsx
import { Stack } from 'expo-router';

export default function DoctorLayout() {
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="index" />
      <Stack.Screen name="appointment/[id]" />
      <Stack.Screen name="xray" />
      <Stack.Screen name="prescribe" />
      <Stack.Screen name="patients" />
    </Stack>
  );
}
```

Create `app/app/(pharmacy)/_layout.tsx`:
```tsx
import { Stack } from 'expo-router';

export default function PharmacyLayout() {
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="index" />
      <Stack.Screen name="inventory" />
    </Stack>
  );
}
```

`settings.tsx` and `call/[channel].tsx` are top-level routes (siblings of `(patient)`, `(doctor)`, `(pharmacy)` — not inside any group), matching the product spec's navigation skeleton, so they need no extra `_layout.tsx` — the existing root `app/app/_layout.tsx`'s `<AppTabs />` / stack already handles arbitrary top-level routes. Just create the files at `app/app/settings.tsx` and `app/app/call/[channel].tsx`.

Do **not** touch `app/app/index.tsx`, `app/app/explore.tsx`, or any `(patient)` file from job-9 except as job-9 itself directs.

Add one temporary dev entry point: in `app/app/index.tsx`, add a second `<Link>` (alongside job-9's, if present) reading `<Link href="/(doctor)">Open: Provider & Admin Screens (dev)</Link>`. Don't spend time styling it.

Wire navigation with `expo-router`'s `useRouter()` and `useLocalSearchParams()`:
- Doctor·Today's back-of-card "Join" button on an appointment → `router.push('/(doctor)/appointment/1')` (always id `1`, regardless of which mock row was tapped — this job doesn't need per-row ids to actually differ).
- Doctor·Today's bottom pill-nav "Calendar" / "Chat" / "Profile" icon-buttons → no-op (`onPress={() => {}}`); the "Today" pill itself is not tappable (it's the current-screen indicator).
- Doctor·Patient Detail's back arrow → `router.back()`. Its "Cancel" button → `router.back()`. Its "Prescribe" button is disabled in the design (grayed out, `cursor: not-allowed`) — render it as a disabled-looking `Pressable` with `disabled` and no `onPress`, do not wire it to the real Prescribe screen. Its "Video Call" button → `router.push('/call/1')`. Its red "Call Emergency" button → no-op.
- Doctor·X-ray's back arrow → `router.back()`. "Choose image" / "Take photo" buttons → no-op. "Save result to record" → `router.back()`.
- Doctor·Prescribe's back arrow → `router.back()`. The medicine-picker row (styled as a dropdown with a chevron) → no-op, it always shows "Amoxicillin 500mg" from mock data, no real picker needed. "Send Prescription" → `router.back()`.
- Doctor·Patients has no back arrow in the design (it's a tab-root screen) — don't add one. Each patient row → no-op (no per-patient detail screen in this job).
- Pharmacy·Queue's "Reject" / "Fill" buttons on each queue card → no-op. Bottom pill-nav icons → no-op.
- Pharmacy·Inventory's "+" button (top right) → no-op. "All" / "Low stock" filter chips → no-op (both always visible, "All" always shows as selected — no real filtering needed).
- Shared·Settings has no back arrow (top-level tab-ish screen) — don't add one. "Language" row → no-op. The "Notifications" toggle switch → no-op visually static (always on, green) — do NOT wire real local state to this one (unlike §5.1's duty toggle, this one is not the focus of the design and is fine as static). Each model row's download-icon button → no-op. "Retry" (unsynced records banner) → no-op. "Sign out" → no-op.
- Shared·Video Call's mic-mute / end-call / camera-flip buttons → all no-op (this is a static visual mock, not a real Agora integration — that belongs to a different job).

---

## 5. Per-screen build instructions

Build every screen with plain `View` / `Text` / `ScrollView` / `Pressable` from `react-native`, `SafeAreaView` from `react-native-safe-area-context`, and a `StyleSheet.create({...})` at the bottom of the file. Static styling always goes in `StyleSheet.create`; only values that come from mock data (a color, a width percentage) are inline `style={{...}}`. Skip the fake status bar and phone-frame chrome on every screen (§1).

### 5.1 `app/app/(doctor)/index.tsx` — "Doctor · Today"

This is the one screen in this job with real interactive local state — port it faithfully, do not simplify it into a no-op:

```tsx
const [onDuty, setOnDuty] = useState(true);
```

1. Header row: "Tuesday, 12 March" caption (13px, `#8A8FA3`) above "Dr. Bennett" (League Spartan 800, 21px, `#051B54`), with a 46×46 rounded-square avatar badge on the right showing initials "AB" on the `#2C57C4`→`#093095` gradient (§3).
2. A white rounded card (`borderRadius: 18`) containing: a 40×40 icon badge (clock icon, background/stroke color driven by `onDuty` — green `#E6F4EA`/`#1E7B3C` when on, gray `#EEF1FB`/`#8A8FA3` when off), then a title ("On Duty" / "Off Duty") and subtitle ("Accepting new appointments" / "Not accepting new appointments") that flip with `onDuty`, then a real toggle switch on the right: a 52×30 pill (`background: '#1E7B3C'` when on, `'#C7CEDE'` when off) containing a 24×24 white circle knob that slides via `transform: [{ translateX: onDuty ? 22 : 0 }]`. Wrap the whole pill in a `Pressable` with `onPress={() => setOnDuty((v) => !v)}`.
3. Only when `onDuty` is `false`: render a warning banner ("You're off duty — new bookings are paused.", background `#FFF7E6`, border `#F5E3B8`, warning-circle icon stroke `#C77700`). This is the design's `sc-if` — a plain `{!onDuty && (...)}`.
4. "Today's Appointments" heading + a small green "● Live" indicator (dot + text, `#1E7B3C`) on the same row, then a caption line: "8 scheduled today · " followed by "1 needs urgent review" in bold red (`#E5484D`) — this text is always the same hard-coded string, not derived from the mock list length.
5. Scrollable list of `doctorToday` from the mock-data file. Each card: a top row with the appointment `time` (12.5px, 600 weight, `#093095`) on the left and, on the right, conditionally a small "▶ Video" chip (only when `video` is true, background `#E7F0FF`, text/icon `#093095`) followed by an urgency chip showing `level` text on `levelPalette[level].chipBg`/`chipFg`. Below that: a 42×42 initials badge (`#EEF1FB` background, `#093095` text) + `patient` name (League Spartan 700, 15px) + `rationale` caption (11.5px, `#8A8FA3`, truncate to one line) + conditionally, only when `inWindow` is true, a small blue "Join" button on the far right → navigate per §4.
6. Below the list, a static "Later this week" summary row ("14 more" + chevron-down icon, always this text, not derived from data).
7. A floating bottom pill-nav (absolute-positioned, centered, white background, big shadow): a filled dark-blue "Today" pill with a calendar icon (current-screen indicator, not tappable), then 3 plain icon buttons (contacts/people icon, chat-bubble icon, profile icon) on light-gray `#EEF1FB` circles — wire per §4 (all no-op).

### 5.2 `app/app/(doctor)/appointment/[id].tsx` — "Doctor · Patient Detail"

Dynamic route — file path must be a `appointment` folder containing `[id].tsx`. Read the id with `useLocalSearchParams()` but don't do anything with it; content is always the hard-coded "Ravi Menon" case from the design.

1. Header: back-arrow (white circular button, drop shadow) + centered "Patient Detail" title (League Spartan 700, 18px).
2. Patient summary card: 54×54 gradient badge (`#DDE3F7`→`#C7D2F1`) with initials "RM" (`#093095` text), name "Ravi Menon" (League Spartan 700, 17px), subtitle "42 · Male · 9:00 AM · Video consult" (12.5px, `#8A8FA3`).
3. A red-flag alert card (background `#FEF1F1`, border `#F7D4D4`, `borderRadius: 20`):
   - Header row: a warning-triangle icon in a red 34×34 badge (`#E5484D` background) + "Possible cardiac emergency" (League Spartan 700, 16px, `#C0332F`), and a "RED" chip on the far right (`#FCE8E8`/`#D23B3B`).
   - Body paragraph (13px, line-height 1.55, `#7A4A48`) — copy the exact sentence from the design, including the bolded "RF-03" rule-code span.
   - A white inner card headed "IMMEDIATE STEPS" (11.5px, 700 weight, red, letter-spaced) containing 4 numbered rows (a small red-on-pink numbered circle `1`–`4` + instruction text, 12.5px, `#5B6070`) — copy the 4 instruction strings exactly from the design.
   - A full-width red "Call Emergency" button (height 50, `#E5484D`, phone icon + text, white).
4. A small disclaimer line below the card (10.5px, `#9AA0B4`): "AI triage is a decision-support aid and not a diagnosis. Clinical judgement applies."
5. A fixed bottom action row (3 buttons, gradient-faded background behind them so content scrolls under it): "Cancel" (outlined, `#5B6070` text) / "Prescribe" (visually disabled — light gray, `#A8AEC1` text, not pressable) / "Video Call" (`flex: 1.4`, filled `#093095`, camera icon + text, white) — wire per §4.

### 5.3 `app/app/(doctor)/xray.tsx` — "Doctor · X-ray Screening"

1. Header: back-arrow (light `#F1F3FC` circular button) + centered "X-ray Screening" title.
2. A 230px-tall dark rounded placeholder (§3's solid-color simplification of the radial gradient, `#151a28`) containing a large centered ribcage/lungs icon (translucent white stroke, `rgba(255,255,255,.28)`), with a small filename chip ("chest_ap_menon.dcm", translucent white background) pinned to the bottom-left corner.
3. Two side-by-side outlined buttons: "Choose image" (crop/frame icon) and "Take photo" (camera icon) — both `flex: 1`, no-op per §4.
4. A light-blue result card (`#F1F3FC`, `borderRadius: 20`):
   - Header row: "Screening Result" (League Spartan 700, 16px) + an orange "DEMO" chip on the right.
   - A white inner row: an amber dot (`#E8A81E`) + "Likely: Pneumonia" (League Spartan 700, 16px) + "68% confidence · review advised" caption (11.5px, `#8A8FA3`).
   - A list of horizontal bar rows, one per item in `xrayBars` from the mock-data file: a label/value line (label in `#5B6070`, value bold in `#093095` if `top` else `#8A8FA3`) above an 8px-tall rounded track (`#E3E8F5`) with a filled portion `width: pct + '%'`, colored `#093095` if `top` else `#9AB0E8`.
   - A disclaimer line (10.5px, `#9AA0B4`): "Screening only, not a diagnosis. Image processed on-device; only metadata is saved."
5. Full-width "Save result to record" button (`#093095`) → navigate per §4.

### 5.4 `app/app/(doctor)/prescribe.tsx` — "Doctor · Prescribe"

1. Header: back-arrow (white circular button, drop shadow) + centered "Prescribe" title.
2. Caption line: "For Ravi Menon · Cardiac follow-up" (13px, `#8A8FA3`).
3. "Medicine" label, then a dark-blue selector row (`#093095`, `borderRadius: 16`) with a pill/capsule icon badge, "Amoxicillin 500mg" (League Spartan 700, 15px, white) + "Capsule · Antibiotic" subtitle (white at 75% opacity), and a chevron-down icon on the right — no-op per §4, it's always this one medicine.
4. Two side-by-side info cards, `flex: 1` each: "Dosage" label + "1 × 3/day" value; "Duration" label + "7 days" value.
5. "Pharmacy stock nearby" label, then a list from `pharmacyOptions` in the mock-data file: each row has a pill/capsule icon badge, `name` (League Spartan 700, 14px) + `dist` + " away" caption, and a `stock` chip colored by `pharmacyStatusPalette[status]`. The row's border color also comes from `pharmacyStatusPalette[status].border` (only the "ok" row gets the blue `#093095` border per the design; the other two get a barely-visible `#EEF1FB` border).
6. Fixed bottom "Send Prescription" button (`#093095`, same style as §5.1's other primary buttons) → navigate per §4.

### 5.5 `app/app/(doctor)/patients.tsx` — "Doctor · My Patients"

1. No back arrow. Plain heading "My Patients" (League Spartan 800, 24px).
2. A non-functional search bar (white, `borderRadius: 15`, search icon + "Search patients" placeholder, `#A8AEC1`) — a styled `View`, real `TextInput` optional but not required.
3. Scrollable list from `myPatients` in the mock-data file: each row is a white rounded card with a 48×48 gradient badge (`#DDE3F7`→`#C7D2F1`) showing `initials`, then `name` (League Spartan 700, 15px) + `note` caption (12px, `#8A8FA3`), then a right-aligned "Last visit" label (11px, `#9AA0B4`) over the `last` value (12px, 600 weight, `#093095`).

### 5.6 `app/app/(pharmacy)/index.tsx` — "Pharmacy · Queue"

1. Header row: "Vihaa Pharmacy" caption (13px, `#8A8FA3`) above "Prescription Queue" (League Spartan 800, 23px), with a dark-blue pill badge on the right showing the queue count "3" (hard-coded, matches the 3 mock rows).
2. Scrollable list from `prescriptionQueue` in the mock-data file: each card has a top row (pill/capsule icon badge + `med` name with `qty` in a lighter weight beside it, and a right-aligned urgency chip using `levelPalette[prio]`) and a caption row ("Received " + `time`), plus `patient` + " · " + `doctor` as a secondary caption beneath the medicine name. Bottom-right of each card: outlined red "Reject" button + filled blue "Fill" button, both no-op per §4.
3. A floating bottom pill-nav (same visual pattern as §5.1.7): a filled "Queue" pill with its capsule icon (current-screen indicator) + 2 plain icon buttons (a pharmacy/storefront icon, a profile icon) — wire per §4 (no-op).

### 5.7 `app/app/(pharmacy)/inventory.tsx` — "Pharmacy · Inventory"

1. Header row: "Inventory" heading (League Spartan 800, 24px) + a small dark-blue circular "+" button on the right.
2. Two filter chips: "All" (filled dark-blue, currently selected) and "Low stock" with a small red count badge showing "2" (matches the 2 mock rows where `low` is true) — both static, no real filtering per §4.
3. Scrollable list from `inventory` in the mock-data file: each row has a pill/capsule icon badge, `name` (League Spartan 700, 14.5px) + `cat` caption, and a right-aligned `qty` value (League Spartan 700, 18px, colored red `#D23B3B` when `low` else `#051B54`) with a small "Low stock" red label underneath only when `low` is true.

### 5.8 `app/app/settings.tsx` — "Shared · Settings"

1. No back arrow. Plain heading "Settings" (League Spartan 800, 24px).
2. Profile card: a 50×50 gradient badge (`#2C57C4`→`#093095`) with initials "AB", name "Dr. Alexander Bennett" (League Spartan 700, 16px), email "bennett@arogyasethu.health" (12px, `#8A8FA3`), chevron-right icon on the far right — the whole card is a static display, not tappable.
3. "PREFERENCES" section label (12px, 700 weight, `#8A8FA3`, letter-spaced), then a white card containing two rows: "Language" (globe icon + label + "English" value + chevron) and "Notifications" (bell icon + label + an always-on green toggle switch, static per §4 — do not wire real state to this one, only §5.1's duty toggle gets real state).
4. "AI MODELS · ON DEVICE" section label, then a white card listing `modelStatuses` from the mock-data file: each row shows `name` (13.5px, 600 weight, `#051B54`) + `ver` caption (11px, `#9AA0B4`), a status chip using `modelStatusColors(status)`, and a small outlined download/refresh-icon button (no-op).
5. An amber "Unsynced records: 3" banner (refresh icon, `#FFF7E6` background) with a "Retry" button on the right (no-op).
6. Full-width outlined red "Sign out" button at the bottom (no-op — do not actually implement sign-out, there is no auth session to sign out of in this job).

### 5.9 `app/app/call/[channel].tsx` — "Shared · Video Call"

Dynamic route — file path must be a `call` folder containing `[channel].tsx`. Read the param with `useLocalSearchParams()` but don't act on it.

1. Full-screen dark background (`#0A1330`) with the linear-gradient approximation from §3 layered over it.
2. A large centered circular avatar (120×120, gradient `#2C57C4`→`#093095`, initials "AB" at 44px) roughly vertically centered, sitting behind the rest of the UI (`position: 'absolute'`, lower z-index).
3. A translucent pill near the top showing call status: "● 12:48 · Connected" (always this exact string — it is not a live timer, do not implement a real clock).
4. Below that, vertically bottom-anchored within the remaining space: the callee's name "Dr. Alexander Bennett" (League Spartan 700, 22px, white, centered) + "Internal Medicine · Video consult" caption (13px, white at 70% opacity, centered).
5. A small self-camera preview box (96×132, top-right, `borderRadius: 18`, gradient `#3A4A78`→`#1A2547`, border `rgba(255,255,255,.25)`) containing a large translucent-white person-silhouette icon anchored to the bottom of the box.
6. A bottom control row, 3 circular buttons: mic-mute (60×60, translucent white per §3's no-blur simplification), end-call (76×76, red `#E5484D`, phone icon rotated 135° per the design's `transform="rotate(135 12 12)"` — keep that transform on the `<Path>`), camera-flip/switch (60×60, translucent white) — all no-op per §4.

---

## 6. Verification — headless, no Docker, no simulator

Same constraints as job-9: this environment has no Docker and no device/simulator. Only these commands count as verification:

```
cd app
npx tsc --noEmit
```
Must exit 0.

```
npm run lint
```
Must exit 0. Only fix errors in files you created or touched — pre-existing warnings elsewhere are not yours to fix.

```
npx expo export --platform web --output-dir /tmp/export-check-provider
```
Must complete without a fatal bundler error. Delete `/tmp/export-check-provider` afterward — throwaway, not committed.

Do not run `expo start`, `docker compose`, `eas build`, or anything under `backend/` or `python manage.py` — none of that is touched by this job.

**Final checklist:**
- [ ] All 9 files from §4/§5 exist at their exact paths.
- [ ] `app/src/data/provider-mock-screens.ts` exists; every screen imports from it, nothing inlined.
- [ ] `app/app/(doctor)/_layout.tsx` and `app/app/(pharmacy)/_layout.tsx` exist per §4.
- [ ] Font setup from job-9 is present (either already done, or you did it per §0).
- [ ] The Doctor·Today on-duty toggle (§5.1) actually flips real `useState` — background, label, subtitle, icon colors, knob position, and the off-duty banner all react to it live.
- [ ] Every navigation listed in §4 works; every explicitly-no-op button is wired to a harmless no-op, not left unwired/crashing.
- [ ] No screen has a fake status bar, phone-frame bezel, or (per job-9's precedent) a hand-built bottom tab bar duplicating the app's real tab navigation.
- [ ] `cd app && npx tsc --noEmit` exits 0.
- [ ] `cd app && npm run lint` exits 0.
- [ ] `cd app && npx expo export --platform web --output-dir /tmp/export-check-provider` completes without a fatal error.
- [ ] Nothing in `backend/`, the legacy root Vite app, Clerk, RoleGate, or any real network/Agora call was touched.
