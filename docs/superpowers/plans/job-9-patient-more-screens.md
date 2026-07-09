# Job 9 — Build "More Patient Screens" in the Expo app (visual + mock-data only)

**Status:** Ready to implement.
**Audience:** an AI coding agent with no prior context on this repo. Follow every step in order. Do not skip steps. Do not improvise beyond what this file says.

---

## 0. Read this whole section before touching any file

**What you are building:** 6 new patient-facing screens inside the Expo/React Native app at `app/`, pixel-matching a design file at `docs/design/More Patient Screens.dc.html`. This is a **visual + mock-data-only** task. You are NOT wiring these screens to Clerk auth, the Django backend, or the AI gateway. No network calls. No real authentication. Every list on every screen is hard-coded mock data defined in a TypeScript file you will create.

**Where you are:** this repo has TWO frontends living side by side right now:
1. A legacy Vite + React web app at the repo root (`App.tsx`, `components/`, `vite.config.ts`). **Ignore this entirely.** It is not your target.
2. An Expo React Native app at `app/` (its own `package.json`, its own `tsconfig.json`, expo-router file-based routing under `app/app/`). **This is your target.** All work in this job happens inside the `app/` directory.

Do not be confused by this worktree's root `CLAUDE.md` file — it describes the legacy Vite web app (#1 above) and is stale for this job. Ignore its "Tech Stack" and "Directory Structure" sections. The real target stack for this job is below.

**Current state of `app/`:** it is the stock output of `create-expo-app` (SDK 57, expo-router, TypeScript) plus some placeholder folders (`src/api`, `src/auth`, `src/models`, etc.) from other in-progress jobs. There is currently NO `(patient)` route group, NO Clerk, NO RoleGate. You will create a minimal, auth-free `(patient)` route group yourself as part of this job — just enough to host and navigate between the 6 screens. A future job will wrap it with real auth; that is not your concern.

**The design file:** `docs/design/More Patient Screens.dc.html`. Open and read it now with your file-read tool. It is NOT a real web page you can run — it's an export from a design tool. It uses fake templating syntax that does NOT exist in real HTML/React:
- `{{ someExpression }}` — a placeholder that means "insert this JS value here." When you port it to React Native, this becomes a normal `{someExpression}` JSX expression or a template-string interpolation.
- `<sc-for list="{{ items }}" as="x" hint-placeholder-count="N">...</sc-for>` — means "repeat the inner content once per item in `items`, with the current item available as `x`." Port this to `.map()`. Example: `<sc-for list="{{ specialists }}" as="s">...</sc-for>` becomes `{specialists.map((s) => (...))}`.
- `<sc-if value="{{ p.active }}">...</sc-if>` — means "render the inner content only when the condition is true." Port this to `{p.active && (...)}`.
- `<x-import component-from-global-scope="image-slot" ... placeholder="Document">` — means "an image goes here; there is no real image yet." Port this to a placeholder `View` with a light-gray/gradient background (see §4 per-screen instructions) — do NOT try to fetch or generate a real image.
- The `<script type="text/x-dc" data-dc-script>` block at the bottom of the file, inside `class Component extends DCLogic { renderVals() { ... } }`, is the mock data generator. It is plain, valid JavaScript. You will copy its logic almost verbatim into a TypeScript file (§3).
- Every phone-shaped `<div>` (390×844, rounded corners, big drop shadow) is a **device frame** the design tool draws around each screen for presentation. It is not part of the UI. Skip it — a real phone provides its own bezel.
- The row showing `9:41`, a signal icon, a wifi icon, and a battery icon at the top of every screen is a **fake iOS status bar** baked into the mockup image. Skip it entirely — the real device/OS draws the real status bar. Do not build a clock or battery icon.
- Every inline `<svg>...</svg>` icon in the file IS the real icon — copy it (see §2.3, exact tag-mapping table).

**Definition of done for this job:** all 6 screens below render with mock data, are reachable by navigating the app, `npx tsc --noEmit` passes with zero errors, and `npm run lint` passes. See §6 for the exact verification commands — this is a headless environment with no Docker and no simulator/device, so only non-interactive, no-device commands count as verification.

---

## 1. Screen-to-file map

Read the design file top to bottom. It contains 5 `<figure>` blocks (visually 5 screens, but the 5th figure contains two distinct screen states: "Pain Area" and "Uploaded"). Create exactly these 6 route files:

| # | Design section (search for this label in the .dc.html file) | New file to create |
|---|---|---|
| 1 | `<!-- ============ CHECK MY REPORT ============ -->` | `app/app/(patient)/reports.tsx` |
| 2 | `<!-- ============ EXPLORE · MAP ============ -->` | `app/app/(patient)/doctors.tsx` |
| 3 | `<!-- ============ SEARCH ============ -->` | `app/app/(patient)/search.tsx` |
| 4 | `<!-- ============ BOOK APPOINTMENT ============ -->` | `app/app/(patient)/doctor/[id].tsx` |
| 5a | `<!-- ============ FINANCIAL CLAIM · PAIN AMOUNT ============ -->` | `app/app/(patient)/triage-pain.tsx` |
| 5b | `<!-- ============ UPLOADED ============ -->` | `app/app/(patient)/reports-uploaded.tsx` |

Do not rename these files. Do not invent extra screens. Do not merge screens together.

---

## 2. One-time setup — do this before writing any screen

### 2.1 Install the exact dependencies you need

Run these from inside the `app/` directory (not the repo root):

```
cd app
npx expo install react-native-svg expo-linear-gradient expo-font @expo-google-fonts/poppins @expo-google-fonts/league-spartan
```

Do not install any other packages (no icon libraries, no UI kit, no NativeWind, no styled-components). Everything needed is covered by the four packages above plus what's already installed (`react-native`, `expo-router`, `react-native-safe-area-context`).

### 2.2 Load the two fonts once, in the root layout

The design uses two font families: `Poppins` (body text, weights 300/400/500/600/700) and `League Spartan` (headings, weights 500/600/700/800).

Open `app/app/_layout.tsx`. It currently looks like this:

```tsx
import { DarkTheme, DefaultTheme, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useColorScheme } from 'react-native';

import { AnimatedSplashOverlay } from '@/components/animated-icon';
import AppTabs from '@/components/app-tabs';

SplashScreen.preventAutoHideAsync();

export default function TabLayout() {
  const colorScheme = useColorScheme();
  return (
    <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
      <AnimatedSplashOverlay />
      <AppTabs />
    </ThemeProvider>
  );
}
```

Add font loading with a guard that renders nothing until fonts are ready, WITHOUT deleting any of the existing splash/theme logic. Change it to:

```tsx
import { DarkTheme, DefaultTheme, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useColorScheme } from 'react-native';
import { useFonts } from 'expo-font';
import {
  Poppins_300Light,
  Poppins_400Regular,
  Poppins_500Medium,
  Poppins_600SemiBold,
  Poppins_700Bold,
} from '@expo-google-fonts/poppins';
import {
  LeagueSpartan_500Medium,
  LeagueSpartan_600SemiBold,
  LeagueSpartan_700Bold,
  LeagueSpartan_800ExtraBold,
} from '@expo-google-fonts/league-spartan';

import { AnimatedSplashOverlay } from '@/components/animated-icon';
import AppTabs from '@/components/app-tabs';

SplashScreen.preventAutoHideAsync();

export default function TabLayout() {
  const colorScheme = useColorScheme();
  const [fontsLoaded] = useFonts({
    Poppins_300Light,
    Poppins_400Regular,
    Poppins_500Medium,
    Poppins_600SemiBold,
    Poppins_700Bold,
    LeagueSpartan_500Medium,
    LeagueSpartan_600SemiBold,
    LeagueSpartan_700Bold,
    LeagueSpartan_800ExtraBold,
  });

  if (!fontsLoaded) {
    return null;
  }

  return (
    <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
      <AnimatedSplashOverlay />
      <AppTabs />
    </ThemeProvider>
  );
}
```

From now on, in every screen's `StyleSheet`, use `fontFamily: 'Poppins_600SemiBold'` etc. (the exact exported constant names above, written as strings) — never use a raw string like `'Poppins'` alone, it will not resolve.

**Font-weight-to-constant lookup table** (use this whenever the design says `font-weight: NNN`):

| design says | Poppins constant | League Spartan constant |
|---|---|---|
| 300 | `Poppins_300Light` | — |
| 400 | `Poppins_400Regular` | — |
| 500 | `Poppins_500Medium` | `LeagueSpartan_500Medium` |
| 600 | `Poppins_600SemiBold` | `LeagueSpartan_600SemiBold` |
| 700 | `Poppins_700Bold` | `LeagueSpartan_700Bold` |
| 800 | — | `LeagueSpartan_800ExtraBold` |

### 2.3 Icon and shape strategy — react-native-svg tag mapping

Every icon in the design is inline SVG. You will port every `<svg>...</svg>` block **mechanically, tag by tag**, using this exact rename table. Do not try to find an equivalent icon in an icon font library — copy the real path data from the design file every time.

At the top of every file that uses an icon, import from `'react-native-svg'`:

```tsx
import Svg, { Path, Rect, Circle, G, Text as SvgText } from 'react-native-svg';
```

(Only import the ones you actually use in that file.)

Rename table (HTML SVG tag/attribute → React Native SVG tag/attribute):

| HTML SVG | react-native-svg | Notes |
|---|---|---|
| `<svg width="18" height="12" viewBox="0 0 18 12" fill="currentColor">` | `<Svg width={18} height={12} viewBox="0 0 18 12" fill={color}>` | `currentColor` does not exist in RN — replace with an actual color, passed as a prop or hardcoded per instance (see per-screen sections for which color) |
| `<path d="M1 4.5a11 11 0 0 1 15 0..."/>` | `<Path d="M1 4.5a11 11 0 0 1 15 0..."/>` | copy the `d` value character-for-character, unchanged |
| `<rect x="0" y="7" width="3" height="5" rx="1"/>` | `<Rect x={0} y={7} width={3} height={5} rx={1}/>` | numeric attributes become `{numbers}`, not strings |
| `<circle cx="12" cy="8" r="5"/>` | `<Circle cx={12} cy={8} r={5}/>` | |
| `<g stroke="#D7DEE8" stroke-width="14" fill="none" stroke-linecap="round">` | `<G stroke="#D7DEE8" strokeWidth={14} fill="none" strokeLinecap="round">` | every hyphenated attribute becomes camelCase: `stroke-width`→`strokeWidth`, `stroke-linecap`→`strokeLinecap`, `stroke-linejoin`→`strokeLinejoin`, `fill-rule`→`fillRule` |
| `<text x="7" y="19" font-size="6" fill="#093095" ...>PDF</text>` | `<SvgText x={7} y={19} fontSize={6} fill="#093095" fontFamily="Poppins_700Bold">PDF</SvgText>` | rare, only used once (the PDF file-icon badge on the Reports screen) |
| `transform="rotate(45deg)"` on a `<div>` (CSS, not SVG) | RN `style={{ transform: [{ rotate: '45deg' }] }}` | this is CSS transform on a plain View, not SVG — used for the diamond-shaped map pins on the Explore screen |
| `transform="rotate(7 109 225)"` on an SVG `<rect>` | `<Rect ... transform="rotate(7 109 225)"/>` | react-native-svg accepts the SVG transform string as-is on SVG elements — leave unchanged |

**Do not** invent icons that aren't in the file. **Do not** skip an icon because it looks decorative — every icon in the design must appear in your port.

### 2.4 Gradients

Wherever the design has a CSS `background: linear-gradient(...)` or `background: repeating-linear-gradient(...)`, use `expo-linear-gradient`:

```tsx
import { LinearGradient } from 'expo-linear-gradient';
```

```tsx
<LinearGradient colors={['#DDE3F7', '#C7D2F1']} start={{ x: 0, y: 0 }} end={{ x: 0.3, y: 1 }} style={{ width: 64, height: 64, borderRadius: 16 }} />
```

CSS `160deg` direction ≈ `start={{x:0, y:0}} end={{x:0.3, y:1}}` (mostly-downward, slight rightward drift) — use that for every one of the doctor-avatar-placeholder gradients (`#DDE3F7` → `#C7D2F1`), there are several in the file, all the same two colors.

For the striped `repeating-linear-gradient` backgrounds behind the pain-level numbers (screen 5a) — these are decorative texture and NOT critical to replicate with a real repeating pattern. Use a plain solid `View` with the **first** color of each pair as `backgroundColor` instead (e.g. gray stripe → `backgroundColor: '#8a97b5'` at low opacity over `#eef1f8`... simplify to just `backgroundColor: '#eef1f8'` with a `borderColor` for definition). Do not attempt to build a real repeating diagonal-stripe pattern — that is out of scope for this job.

---

## 3. Mock data file

Create `app/src/data/patient-mock-screens.ts`. Port the `renderVals()` function's logic from the bottom of the design file into named exported constants. This is almost a direct copy — only the syntax changes from "generate an object the template reads" to "export typed constants."

```ts
export type UploadedFile = { name: string; size: string };
export const uploadedFiles: UploadedFile[] = [
  { name: 'File name.....ipsum.pdf', size: '12MB' },
  { name: 'File name.....ipsum.pdf', size: '12MB' },
];

export const recentSearch: string[] = ['Dental Care', 'General Physician', 'Eye Care', 'Neurologist'];

export type Specialist = { name: string; spec: string; rating: string; initials: string };
export const specialists: Specialist[] = [
  { name: 'James C.', spec: 'Cardiologist', rating: '4.8', initials: 'JC' },
  { name: 'Emma K.', spec: 'Dentist', rating: '4.5', initials: 'EK' },
  { name: 'Alex Tho.', spec: 'Therapist', rating: '4.3', initials: 'AT' },
  { name: 'Emily Ca.', spec: 'Neurologist', rating: '4.6', initials: 'EC' },
];

export type Hospital = { name: string; addr: string; meta: string };
export const hospitals: Hospital[] = [
  { name: 'Vihaa - Multi-Speciality Hospital', addr: '3rd Ave, Block E, Annanagar East, Chen...', meta: '15 Min · 3.5 Km' },
  { name: 'Sundaram Medical Foundation', addr: '9C, 4th Ave, Shanthi Colony, AK Block, A...', meta: '12 Min · 3.1 Km' },
];

// Calendar grid for "May 2026" (May 1, 2026 is a Friday). 5 muted days from the
// previous month, 31 real days (day 10 pre-selected), padded to 42 cells with
// muted days from the next month.
export type CalendarCell = { day: number; muted: boolean; sel: boolean; cbg: string; cfg: string };
function buildMay2026Calendar(): CalendarCell[] {
  const cal: { day: number; muted: boolean; sel: boolean }[] = [];
  [26, 27, 28, 29, 30].forEach((d) => cal.push({ day: d, muted: true, sel: false }));
  for (let d = 1; d <= 31; d++) cal.push({ day: d, muted: false, sel: d === 10 });
  let t = 1;
  while (cal.length < 42) cal.push({ day: t++, muted: true, sel: false });
  return cal.map((c) => ({
    ...c,
    cbg: c.sel ? '#093095' : c.muted ? 'transparent' : '#F4F6FA',
    cfg: c.sel ? '#FFFFFF' : c.muted ? '#CBD1DE' : '#373739',
  }));
}
export const calendar: CalendarCell[] = buildMay2026Calendar();

export type TimeSlot = { t: string; bg: string; fg: string };
export const timeSlots: TimeSlot[] = [
  { t: '9:00 AM', bg: '#F4F6FA', fg: '#373739' }, // free
  { t: '9:30 AM', bg: '#FBE0E3', fg: '#D06A72' }, // booked
  { t: '10:00 AM', bg: '#F4F6FA', fg: '#373739' }, // free
  { t: '10:30 AM', bg: '#093095', fg: '#FFFFFF' }, // selected
  { t: '11:00 AM', bg: '#F4F6FA', fg: '#373739' }, // free
];

export type PainLevel = { n: string; bg: string; fg: string; line: string; active: boolean; scale: number };
export const painLevels: PainLevel[] = [
  { n: '01', bg: '#eef1f8', fg: '#3a4a6b', line: 'rgba(120,140,180,.5)', active: false, scale: 1 },
  { n: '02', bg: '#e5ecfb', fg: '#1b2f66', line: 'rgba(40,90,200,.5)', active: false, scale: 1 },
  { n: '03', bg: '#C6F24E', fg: '#0A0A0A', line: 'rgba(0,0,0,.12)', active: true, scale: 1.12 },
  { n: '04', bg: '#faf1dd', fg: '#5a4310', line: 'rgba(200,150,40,.55)', active: false, scale: 1 },
  { n: '05', bg: '#fbe5e5', fg: '#6b1f1f', line: 'rgba(210,80,80,.5)', active: false, scale: 1 },
];

export type UploadedDoc = { label: string };
export const uploadedDocs: UploadedDoc[] = [
  { label: 'Bill for surgery' },
  { label: 'Chief complaint' },
];
```

Every screen file imports what it needs from `@/data/patient-mock-screens` (this repo uses the `@/` alias for `app/src/`, matching the existing `@/components/...` imports you already saw in `_layout.tsx`). Do not inline mock data directly inside screen components — always import it from this file.

---

## 4. Minimal route scaffold (no auth) — create this before the 6 screens

Create `app/app/(patient)/_layout.tsx`:

```tsx
import { Stack } from 'expo-router';

export default function PatientLayout() {
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="reports" />
      <Stack.Screen name="reports-uploaded" />
      <Stack.Screen name="doctors" />
      <Stack.Screen name="search" />
      <Stack.Screen name="doctor/[id]" />
      <Stack.Screen name="triage-pain" />
    </Stack>
  );
}
```

This is intentionally a plain `Stack`, not a `Tabs` navigator, and there is intentionally no `RoleGate`/auth check here. A future job (foundation & auth) will replace this file with the real role-gated tab layout described in the product spec — do not attempt to build that yourself, and do not add Clerk, sign-in redirects, or role checks anywhere in this job.

Do **not** delete or modify `app/app/index.tsx`, `app/app/explore.tsx`, or `app/app/_layout.tsx`'s `<AppTabs />` line (besides the font-loading change in §2.2) — those belong to the existing stock template and other jobs.

To make the 6 new screens reachable for manual QA, add one temporary link on the existing home screen `app/app/index.tsx`: import `Link` from `expo-router` and add `<Link href="/(patient)/reports">Open: More Patient Screens (dev)</Link>` right after the existing content, styled with any plain `Text`-in-`Link` — do not spend time styling this link, it is a temporary dev-only entry point.

Within the 6 screens, navigate between them with `expo-router`'s `useRouter()` / `router.push('/(patient)/search')` etc. — wire up every button that the design implies should navigate:
- Reports screen's back arrow → `router.back()`.
- Reports screen's "Analyse Report" button → `router.push('/(patient)/reports-uploaded')`.
- Explore/Map screen's search bar (the whole search-bar row is tappable) → `router.push('/(patient)/search')`.
- Explore/Map screen's doctor card → `router.push('/(patient)/doctor/1')`.
- Search screen's back arrow → `router.back()`.
- Book Appointment screen's back arrow → `router.back()`.
- Book Appointment screen's "Continue" button → no-op for now (`onPress={() => {}}`) — booking submission is out of scope.
- Uploaded screen's "Confirm" button → `router.back()`.
- Pain Area screen's back arrow → `router.back()`.
- Pain Area screen's forward/arrow-circle button (bottom right) → no-op for now.

---

## 5. Per-screen build instructions

For every screen: build it with plain `View`/`Text`/`ScrollView`/`Pressable` from `react-native`, `SafeAreaView` from `react-native-safe-area-context` (already a dependency), and a `StyleSheet.create({...})` at the bottom of the file — same pattern as the existing `app/src/components/themed-view.tsx` / `themed-text.tsx`. Do not use inline `style={{...}}` objects for anything that isn't dynamic (colors/values that come from mock data, like `{ backgroundColor: c.cbg }`) — static styling always goes in `StyleSheet.create`.

Skip the fake status bar row and the phone-frame chrome on every screen, per §0.

### 5.1 `app/app/(patient)/reports.tsx` — "Check my Report"

Build, top to bottom:
1. Header row: back-arrow button (chevron-left icon, port from the design's `<path d="m15 18-6-6 6-6"/>`) + centered title text "Check my Report" (League Spartan 700, 19px, `#051B54`). Bottom border `#EEF1F6`.
2. Two-tab row directly under the header: "Analyse Reports" (active — `#093095` text, small underline bar beneath it) and "My Reports" (inactive — `#9AA0B4` text). Tabs are just `Pressable`s with local `useState` for which is active; only build the "Analyse Reports" tab's content, "My Reports" tab can be an empty `View` for now.
3. Scrollable content:
   - Dashed-border upload dropzone (`borderStyle: 'dashed'`, `borderColor: '#B9C6EC'`, `borderWidth: 1.6`, `borderRadius: 18`): a 60×60 rounded-square icon badge, background `#093095`, containing an upload-arrow icon (path `M12 16V4M7 9l5-5 5 5M5 20h14`, white stroke), then heading "Upload your reports" (League Spartan 700, 17px, `#051B54`) and caption "Supports jpg, pdf, png (Max. file size - 15MB)" (12px, `#9AA0B4`).
   - An "(or)" divider row: a 1px line, the text "(or)", another 1px line.
   - A "Paste a URL" input-shaped row (54px tall, border `#EEF1F6`, `borderRadius: 14`) with placeholder text "Paste a URL" in `#A8AEC1`, and a disabled-looking "Upload" button (background `#DDE1EA`, white text) docked to the right. This is decorative/non-functional — no `TextInput` state needed, just a `View` styled to look like one, per the "dumb AI" simplicity goal — but if you want a real `TextInput` here, that's an acceptable upgrade.
   - "Uploaded Reports" section header + "2 items" count, then the mock list: map over `uploadedFiles` from the mock-data file. Each row: a 40×40 rounded badge (`#E7ECFB` background) containing a small file icon with a "PDF" `SvgText` label baked into the icon (per §2.3's `SvgText` row), then `f.name` (13.5px, 600 weight, `#051B54`) and `f.size` (11.5px, `#9AA0B4`) stacked, then two circular icon buttons (eye icon, trash icon) on the right, background `#EEF1F6`.
   - An encryption notice bar: light-gray rounded box (`#F1F3F7`), a lock icon, and the text "Reports are encrypted end-to-end and never shared with third parties" (11.5px, `#8A8FA3`).
4. Fixed bottom button: full-width "Analyse Report" button, height 56, `borderRadius: 16`, background `#093095`, white 16px 600-weight text. `onPress` → navigate to `reports-uploaded` per §4.

### 5.2 `app/app/(patient)/reports-uploaded.tsx` — "Uploaded"

This screen uses the bold blue/lime palette, NOT the royal-blue palette of the other screens. Background `#1E6BFF`.
1. No header/back-arrow row on this one in the design — just leave the very top area empty (safe-area padded) above the "Upload Document" ghost text.
2. A large, low-opacity (`opacity: 0.4`), centered, white heading "Upload Document" (League Spartan 800, 34px) sitting on the blue background — this represents the screen "underneath" the sheet. Build it as a plain centered `View`.
3. A white rounded-top sheet (`borderRadius: 38` top corners, `46` bottom — use `borderTopLeftRadius`/`borderTopRightRadius`/`borderBottomLeftRadius`/`borderBottomRightRadius` individually) covering the bottom ~65% of the screen, containing:
   - A small horizontal "grabber" bar (44×5, `#DADDE3`, centered, `borderRadius: 3`).
   - A 92×92 circular lime badge (`#C6F24E`) with a black checkmark icon (path `m20 6-11 11-5-5`) centered inside.
   - Heading "Uploaded" (League Spartan 800, 44px, centered, black).
   - Caption "Your documents were successfully uploaded" (14px, `#5B6070`, centered).
   - A row of 2 cards (`flexDirection: 'row'`, `gap: 14`), one per item in `uploadedDocs` from the mock-data file: each card is `flex: 1`, background `#F3F4F6`, `borderRadius: 22`, containing a 150px-tall placeholder image area (white background — this is the `x-import image-slot` from §0, just render an empty white/light-gray rounded `View`, no real image), then a row with the doc's `label` (League Spartan 700, 18px, black) and a small black circular button with an arrow-out icon (path `M7 17 17 7M9 7h8v8`) docked right.
   - Full-width black "Confirm" button, height 60, fully rounded (`borderRadius: 999`), white 16px 600-weight text. `onPress` → navigate back per §4.

### 5.3 `app/app/(patient)/doctors.tsx` — "Explore · Map"

This is the most visually complex screen. Build in this order:
1. A full-screen background `View` behind everything else (`position: 'absolute'`, fills the screen) using `react-native-svg` to draw the simplified street-grid map: a light background rect (`#E9EEF3`), a few thick gray road lines (`stroke="#D7DEE8"` width 14), a few thinner lines (`stroke="#EEF2F7"` width 6), and 3 small filled rounded rectangles representing green park blocks (`fill="#DCE6DA"`). Copy the exact `<path>`/`<rect>` coordinates from the design file's map SVG. This does not need to be pixel-perfect since it's decorative background — but it must be present, not omitted.
2. Above the map, a floating white search bar (52px tall, `borderRadius: 15`, drop shadow) with a search icon, placeholder text "Search Doctor or Hospital" (`#A8AEC1`), and a filter icon on the right. Wrap the whole bar in a `Pressable` → navigate to `search` per §4.
3. Three diamond-shaped map pins positioned with `position: 'absolute'` at different `top`/`left`/`right` offsets (copy the offsets from the design: left 56/top 120, left 150/top 70, right 44/top 40). Each pin is a `View` rotated 45° (`style={{ transform: [{ rotate: '45deg' }] }}`) containing a counter-rotated (`-45deg`) `Text` with 2-letter initials — "WM" (background `#093095`, larger, this is the "selected" pin) and "EK"/"AT" (background `#2C57C4`, smaller, per §2.3's transform row).
4. A small blue pulsing "you are here" dot: a translucent circle (`rgba(9,48,149,.16)`) containing a smaller solid circle (`#093095`, white 4px border) — plain nested `View`s, no animation needed.
5. A floating white "layers/filter" circular button, top-right-ish over the map (icon: settings/sliders path `M12 2v3M12 19v3M2 12h3M19 12h3` + circle `cx=12 cy=12 r=3`).
6. Below the map area, a horizontally-scrollable row (`ScrollView horizontal`) containing one doctor card matching `specialists[0]` conceptually, but per the design's exact content use hard-coded card content "Dr. Warner Miller", "General Physician", rating "4.8" (star icon + number), "Vihaa Hospital - Multi-Speciality hospital" (map-pin icon + text), "15 Min · 3.5 Km" (clock icon + text), and a gradient placeholder image on top (`#DDE3F7` → `#C7D2F1`, per §2.4) with a large person-silhouette icon centered (path: circle `cx=12 cy=8 r=5` + body path `M3 23c0-5 4-8 9-8s9 3 9 8z`, drawn at large size, fill `rgba(9,48,149,.5)`). Card is `Pressable` → navigate to `doctor/1` per §4. After this card, one more narrow, mostly-empty white rounded card at low opacity (`0.6`) representing "more cards" — just a plain empty `View`, do not put content in it.
7. Do NOT build a custom bottom tab bar on this screen. The design shows one (Home/Explore/Bookings/Chat/Profile), but in a real expo-router app that bar belongs to a shared `Tabs` layout, not to an individual screen. Since this job's route group is a plain `Stack` (§4), skip the bottom bar entirely on every screen in this job — a future job wires up the real `Tabs` layout. Do not attempt to replicate it here.

### 5.4 `app/app/(patient)/search.tsx` — "Search"

1. Header row: back-arrow (chevron-left) + centered "Search" title, same style as §5.1's header but with a lighter, borderless back button background (`#F4F6FA` instead of a border).
2. A search input row (52px, border `#E1E6F2`, `borderRadius: 14`): search icon, then an actual focused-looking `TextInput` (autoFocus, this one should be a real `TextInput` since it's the primary purpose of the screen — border-left blue caret bar in the design is just a decorative focus indicator, a real `TextInput`'s native cursor replaces it), then a clear/"x" icon on the right.
3. "Recent Search" section: header row with "Recent Search" title + "Clear All" link (`#093095` text) right-aligned. Below it, a wrapping row (`flexWrap: 'wrap'`) of pill chips, one per string in `recentSearch` from the mock-data file — each pill has the text plus a small "x" icon, border `#E1E6F2`, `borderRadius: 12`.
4. "Recently Searched Specialist" section: header row with title + "View All" link. Below it, a horizontally-scrollable row (`ScrollView horizontal`) of cards, one per item in `specialists` from the mock-data file — each card 104px wide, white background, `borderRadius: 16`, containing: a 74×70 gradient placeholder (`#DDE3F7`→`#C7D2F1`) with a small person-silhouette icon (same icon as §5.3.6, smaller), then `s.name` (League Spartan 700, 13px), `s.spec` (10.5px, `#8A8FA3`), and a rating row (star icon + `s.rating`).
5. "Recently Searched Hospital" section: header row with title + "View All" link. Below it, a vertical list, one row per item in `hospitals` from the mock-data file — each row: a 56×56 gradient placeholder (`#DDE3F7`→`#C7D2F1`) with a small building/hospital icon (path from the design's hospital icon: `M3 21h18M5 21V7l7-4 7 4v14M9 21v-5h6v5M9 10h.01M15 10h.01M12 10h.01`), then `h.name` (League Spartan 700, 14px) with a map-pin-icon+`h.addr` line beneath it and a clock-icon+`h.meta` line beneath that.

### 5.5 `app/app/(patient)/doctor/[id].tsx` — "Book Appointment"

This is a dynamic route — the file path itself must be `app/app/(patient)/doctor/[id].tsx` (a folder named `doctor` containing `[id].tsx`), matching expo-router's file-based dynamic-route convention. Read the `id` param with `useLocalSearchParams()` from `expo-router`, but you do not need to do anything with it besides confirming the route loads — the doctor shown is always the same hard-coded "Dr. Warner Miller" content from the design, regardless of `id`.

1. Header row: back-arrow + centered "Book Appointment" title, same style as §5.1.
2. Doctor summary row (bottom-bordered): a 64×64 gradient placeholder with the person-silhouette icon (same as §5.3.6), then "Dr. Warner Miller" (League Spartan 700, 17px) with a small verified-badge icon next to the name (path: 12-point badge shape + checkmark — copy exactly from the design), "General Physician" beneath it (12.5px, `#9AA0B4`), and "Vihaa Hospital, Multi-Speciality hosp..." beneath that (12px, `#8A8FA3`, `numberOfLines={1}` to truncate).
3. "Select Date" heading, then a month-switcher row: left-chevron button, "May 2026" text (League Spartan 700, 16px), right-chevron button — both buttons are non-functional (`onPress={() => {}}`), the month is always "May 2026".
4. A 7-column day-of-week header row (SUN MON TUE WED THU FRI SAT, 11px, 600 weight, `#9AA0B4`), then a 7-column, 6-row grid (42 cells) rendering `calendar` from the mock-data file — each cell is a square (`aspect-ratio: 1` via RN's `aspectRatio: 1` style), centered text, `backgroundColor: c.cbg`, `color: c.cfg`. Use a plain `View` with `flexDirection: 'row'`, `flexWrap: 'wrap'` and each cell at `width: '14.2857%'` (100/7), or build 6 explicit row `View`s of 7 cells each — either is fine, but every one of the 42 cells from `calendar` must render.
5. "Select Time" heading + a small legend on the same row (a gray dot + "Available", a pink dot + "Booked").
6. A 3-column grid rendering `timeSlots` from the mock-data file — each cell: `paddingVertical: 12`, centered text, `borderRadius: 12`, `backgroundColor: ts.bg`, `color: ts.fg`.
7. Fixed bottom "Continue" button, same style as §5.1's "Analyse Report" button but with text "Continue". `onPress={() => {}}` per §4.

### 5.6 `app/app/(patient)/triage-pain.tsx` — "Pain Area"

Bold blue/lime palette, background `#1E6BFF`, white text by default.
1. A full-screen background `View` (`position: 'absolute'`) using `react-native-svg` to draw the simplified human-body outline: a circle for the head (`cx=185 cy=150 r=40`), a small neck rect, a torso rect, two arm rects (rotated ±7°), two leg rects (rotated ±3°) — all `fill="rgba(255,255,255,.16)"` `stroke="rgba(255,255,255,.5)"` `strokeWidth={2.5}`. Copy the exact coordinates from the design file's body-outline SVG. Below this, add an `expo-linear-gradient` overlay fading from transparent (top) to solid `#1E6BFF` (bottom ~55%–100%) so the body outline fades into the sheet below.
2. Top area: a translucent circular back button (`rgba(255,255,255,.18)` background, white chevron-left icon), then a large two-line heading "Pain\nArea" (League Spartan 800, 52px, white, `lineHeight` tight).
3. A circular "target" marker floating over the body (`position: 'absolute'`, right-ish/upper-area per the design's offsets): an outer ring with a diagonal-stripe pattern (simplify per §2.4 — solid translucent white circle with a white border is an acceptable simplification of the stripe texture) and a small solid white dot centered inside it.
4. A light blue/lavender rounded-top sheet (`#C3CFF2`→`#AFC0EE` — this can be a solid `#C8D3F0` `View`, the gradient here is subtle and a solid-color simplification is acceptable) covering the bottom portion of the screen:
   - Heading "Pain Amount" (League Spartan 800, 40px, black).
   - A row of 5 pill-shaped badges, one per item in `painLevels` from the mock-data file: each is `flex: 1`, height 78, fully rounded (`borderRadius: 999`), centered text showing `n`, `backgroundColor: bg`, `color: fg`, border `1.5px` colored `line`, and — only for the item where `active` is `true` — scaled up slightly (`transform: [{ scale: painLevel.scale }]`, i.e. `1.12`) and drawn with a higher `zIndex` so it visually overlaps its neighbors, plus a small vertical tick mark floating directly above it (a thin 2×34 `View`, black background, only rendered when `active` is true — this is the `sc-if` from §0).
   - A bottom row: "Mild level" (League Spartan 700, 20px, black) + "pain amount" caption (13px, `#54607A`) on the left; a 70×70 black circular button with a white right-arrow icon (path `M5 12h14M13 6l6 6-6 6`) on the right, `onPress={() => {}}` per §4.

---

## 6. Verification — run these exact commands, in this order

This is a **headless environment with no Docker and no simulator/device.** Do NOT run `expo start`, `docker compose up`, `eas build`, or anything that expects a device, simulator, or interactive terminal. Only the commands below are valid verification for this job:

```
cd app
npx tsc --noEmit
```
Must exit with code 0 and print no errors. If it prints errors, fix them — do not proceed to claim the job is done with type errors present.

```
npm run lint
```
Must exit with code 0 (Expo's flat ESLint config). Fix any reported errors. Warnings about files outside this job's scope (e.g. pre-existing warnings in `src/components/`) are not yours to fix — only fix errors/warnings in files you created or edited.

```
npx expo export --platform web --output-dir /tmp/export-check
```
This performs a real Metro bundle of the whole app for the web target, without needing a browser, simulator, or device — it is the closest thing to "does this actually build" available in a headless environment. It must complete without a fatal bundler error (missing-module errors, syntax errors, etc.). Warnings are fine. Delete `/tmp/export-check` afterward if it succeeds — it's a throwaway artifact, not something to commit.

Do not run `python manage.py test`, anything under `backend/`, or anything Docker-related — none of that is touched by this job.

**Final checklist before declaring this job done:**
- [ ] All 6 files listed in §1 exist at the exact paths given.
- [ ] `app/src/data/patient-mock-screens.ts` exists and every screen imports its mock data from it (no inline mock arrays inside screen files).
- [ ] `app/app/(patient)/_layout.tsx` exists per §4.
- [ ] `app/app/_layout.tsx` loads both font families per §2.2.
- [ ] A temporary dev link from `app/app/index.tsx` reaches `/(patient)/reports`, and from there every screen-to-screen navigation listed in §4 works.
- [ ] No screen renders a fake status bar, a phone-frame bezel, or a custom bottom tab bar (§0, §5.3.7).
- [ ] Every icon that appears in the design's `<figure>` block for a screen also appears in that screen's ported code (§2.3) — nothing silently dropped.
- [ ] `cd app && npx tsc --noEmit` exits 0.
- [ ] `cd app && npm run lint` exits 0.
- [ ] `cd app && npx expo export --platform web --output-dir /tmp/export-check` completes without a fatal error.
- [ ] Nothing in `backend/`, the legacy root Vite app (`App.tsx`, root `components/`), Clerk, RoleGate, or any network call was touched.
