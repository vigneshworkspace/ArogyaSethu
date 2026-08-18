# FIXPLAN — Arogya Sethu mobile app (Expo RN, `app/`)

Audit date: 2026-08-13. Sources: full route-reachability audit + placeholder/dead-UI sweep
(45 route files, 60+ src modules). Two further audits (AI pipeline, API↔backend cross-check)
are running and will append to this file; nothing below depends on them.

**Read this first — the three rules for every fix:**

1. **Common flow.** One way to fetch (`src/api/*` + `src/sync/cache` for offline), one way to
   gate roles (`RoleGate`), one way to navigate back (`ScreenHeader`), one tab bar
   (`PortalTabBar`). If a screen invents its own pattern, replace it with the shared one.
2. **ONE chat UI.** `medchat.tsx` and `triage.tsx` must render the SAME chat components
   (bubbles, composer, suggestion chips, typing indicator). Extract them into
   `src/components/chat/` (`ChatThread`, `ChatComposer`, `AiBubble`, `UserBubble`) and make both
   screens thin wrappers. Never fork a second bubble/composer implementation.
3. **Reuse, don't rebuild.** `src/components/frosted/*` is the design system — every fix
   composes it. `src/api/useMe.ts`, `src/api/doctors.ts`, `src/sync/cache.ts`,
   `src/i18n/index.ts` (13 languages, 1346 strings) already exist — wire them in instead of
   writing new ones.

**Do NOT touch (owned elsewhere / frozen):**
- `src/models/**` (model manager, adapters, GBNF grammar, lifecycle — just hardened; frozen contract `types.ts`)
- `backend/**` unless a fix explicitly says so
- `registry/` and anything APK/build related (`android/`, `gradle`, `.env`)

---

## WAVE 1 — Navigation & gates (small diffs, unblocks everything)

| # | File | Fix |
|---|------|-----|
| 1.1 | `app/(patient)/index.tsx` | Service grid: add entries → `/(patient)/triage` (Symptom check), `/(patient)/cough`, `/(patient)/triage-pain` (Pain locator), `/(patient)/voice`, `/(patient)/risk`, `/(patient)/map` (Nearby clinics). These 7 screens are fully built, API-wired, and currently UNREACHABLE. |
| 1.2 | `app/(patient)/index.tsx:172` | Search field must push `/(patient)/search` (the real search screen), not `/(patient)/doctors`. |
| 1.3 | `app/(doctor)/patients.tsx:77-95` | Make roster rows `Pressable` → push `/(doctor)/xray?patientId=…` and/or appointment detail. `xray.tsx` already reads `patientId` param; no producer exists. |
| 1.4 | `app/(doctor)/index.tsx` | Add an X-ray entry (quick action) → `/(doctor)/xray`. |
| 1.5 | NEW `app/app/(pharmacy)/_layout.tsx` content + NEW `app/app/(admin)/_layout.tsx` | Wrap both groups in `<RoleGate allow="pharmacy">` / `<RoleGate allow="admin">` + `<Stack>` — copy `(patient)/_layout.tsx` shape exactly. Admin group currently has NO layout file at all. |
| 1.6 | `app/settings.tsx` reachability | Add a settings/sign-out entry to `(patient)/my-profile.tsx`, `(doctor)/profile.tsx`, `(pharmacy)/index.tsx` → push `/settings`. Today only admins can reach settings = nobody else can sign out or manage AI models. |
| 1.7 | `app/(patient)/payment.tsx` | Read `useLocalSearchParams<{doctorId, slotId}>()`; render the real doctor/slot (fetch via `src/api/doctors.ts`); on Pay call the same `bookAppointment` path `doctor/[id].tsx:129-147` uses, THEN navigate. Currency ₹ not $. Keep the mock-Stripe SafetyNote. |
| 1.8 | Delete dead files | `app/app/explore.tsx`, `app/app/dev-spike.tsx`, `src/components/app-tabs.tsx`, `src/components/app-tabs.web.tsx`, `src/components/hint-row.tsx`, `src/components/MeCard.tsx` (fold its useMe usage into fixes below first if useful). |
| 1.9 | `app/(auth)/_layout.tsx` | Declare `sign-in` in the Stack (it's the group's entry; only `onboarding` is declared). |

## WAVE 2 — Kill fake data (wire real sources, honest empty states)

Rule: if the backend endpoint exists, fetch + cache (`src/sync/cache`); while empty, render an
honest empty state ("No records yet") — NEVER invented clinical data. Sanctioned stubs keep the
`DemoBadge`; everything else loses the fake.

| # | Screen | Today | Fix |
|---|--------|-------|-----|
| 2.1 | `app/settings.tsx:46,94` | Hardcoded "Dr. Alexander Bennett" for every user | `useMe()` → real name/email/role. Avatar initials from real name. |
| 2.2 | `app/(patient)/index.tsx:97-107` | Fake BMI/appointment "Dr. Belinda Lehner 12 March" (`TODO(user)` admits it) | Upcoming appointment from the same source `appointments.tsx` uses; body card from patient profile (`src/data/patient-profile.ts`) or hide the card when empty. |
| 2.3 | `app/(patient)/health-records.tsx` | Entire record from static `src/data/health-records.ts` | File header says Django endpoints exist — fetch health records API, cache, honest empty state. |
| 2.4 | `app/(patient)/search.tsx` | Fake "recently searched" doctors/hospitals | Wire `matchDoctors` from `src/api/doctors.ts`; recents from local cache of actual searches (persist via `src/lib/persist.ts`); empty until real history exists. |
| 2.5 | `app/(doctor)/patients.tsx` | 5 hardcoded patients | Doctor's patient list API (backend has consultations→patients). Empty state if none. |
| 2.6 | `app/(patient)/reports.tsx:59` | "File name.....ipsum.pdf" lorem docs | List actually-uploaded docs (persisted upload metadata); remove `patient-mock-screens.ts` items. Fix dead "Paste a URL" row: real `TextInput` + enabled Upload, or delete the row. |
| 2.7 | `app/(patient)/reports-uploaded.tsx` | Always shows "Bill for surgery"/"Chief complaint" regardless of upload; dead arrow buttons | Read the uploaded file param(s) and render them; make arrow buttons `Pressable` (open viewer) or remove. |
| 2.8 | `app/(pharmacy)/inventory.tsx` + `(pharmacy)/index.tsx` | Hardcoded stock + queue; fake Reserve/Fill success alerts | Backend has pharmacy inventory + prescription queue APIs (web app uses them). Wire list + real fill/reject actions; success only after 2xx. |
| 2.9 | `app/(patient)/prescriptions.tsx` | 4 hardcoded prescriptions; "Request refill" is local-state only | Prescriptions API; refill request → real POST (or if backend lacks it, queue via `src/sync/outbox.ts` and mark "Queued"). |
| 2.10 | `app/(patient)/payment.tsx:170` | Fake full card number "5212 9887 9505 8814" | Remove card block or show masked "•••• 8814 (demo)". Never render a full PAN. |
| 2.11 | `app/(patient)/my-profile.tsx` + `(doctor)/profile.tsx` | "Saved" confirmation but device-local persistence only | POST to profile update endpoint; keep local cache as offline copy. Doctor availability must reach the backend (else "off" doctors stay bookable). |
| 2.12 | `app/(auth)/onboarding.tsx:67` | Literal word "illustration" as hero | Use an existing asset from `app/assets/images/` or drop the caption. Also: 3-dot carousel with 1 slide — either add the other 2 slides or remove dots. |

## WAVE 3 — Real actions (no more console.log successes)

| # | File | Fix |
|---|------|-----|
| 3.1 | `app/(doctor)/prescribe.tsx` | Accept `patientId`/`consultationId` params (from appointment detail / patients row); replace hardcoded "Ravi Menon"; "Send" → real POST to prescriptions endpoint; success alert only on 2xx; error state otherwise. Delete `console.log` payload dump. |
| 3.2 | `app/(patient)/medchat.tsx:53-72,138` | Canned keyword replies presented as AI, gateway errors swallowed into canned text | Gateway-first via the SAME provider the triage screen uses (`HybridL3Engine` / gateway `LlmChat`). Offline+consented → MedGemma. True fallback canned reply MUST carry `DemoBadge` (§17.4) and error state must be visible, not disguised. Use the shared `src/components/chat/` components (rule 2). |
| 3.3 | `app/settings.tsx` language row | Cycles 13 languages, changes nothing (app hardcodes 'en') | Introduce ONE global lang store: `src/i18n/LangContext.tsx` (React context + persist). `t(lang, …)` callers switch from `const LANG='en'` to `useLang()`. Minimum viable scope: the 8 screens already using `t()`, plus 3.4. |
| 3.4 | `src/components/triage/UrgencyCard.tsx` + `EmergencyScreen.tsx` | `void lang;` — emergency + verdict hardcoded English | Actually use the `lang` prop with existing i18n keys (translations already exist for these strings). Highest-stakes screens in the app — do these two first. |
| 3.5 | `src/components/triage/UrgencyCard.tsx` | `TriageResult.usedStub` never shown to patient (admins see DEMO, patient doesn't) | Render `DemoBadge` when `usedStub` — §17.4 rule. |
| 3.6 | `app/settings.tsx` notifications toggle | Animates, persists nothing | Wire to `src/notifications/NotificationsProvider.tsx` + persist, or remove the toggle. |

## WAVE 4 — Polish / structural (after 1–3)

- Root layout `app/app/_layout.tsx` uses `<Slot/>`: root-level routes (`/call/[channel]`, `/settings`) have no back stack → `canGoBack()` false → replace-to-`/` loops. Consider root `<Stack>`; test call flow after.
- `PortalTabBar` uses `router.replace` — history destroyed on tab switch; screens pushed after a tab switch back out to `/`. Consider `router.push` or navigate-to-top-of-tab semantics.
- `(patient)/index.tsx` has no tab bar while sibling tab roots do (one-way asymmetry) — add `PortalTabBar` to Home.
- Conditional hook calls behind `ENV.DEMO_BYPASS` (`settings.tsx:51`, `medchat.tsx:79`, `triage.tsx:61`, `RoleGate.tsx:34`): stable per build but React Compiler is on — refactor to unconditional hook + conditional use.
- `app/(doctor)/xray.tsx:53` pre-fills "Pneumonia 68%" before any image — start blank, demo result only behind explicit demo action.
- `map.tsx`/`map.web.tsx`: fake clinics shown without notice when location granted — show the demo notice always, or wire real clinic data.
- Dead exports cleanup: `provider-mock-screens.ts` unused blocks, `patient-mock-screens.ts` calendar/timeSlots, `SelectChip`, orphaned i18n key `xray.saveUnavailable`.
- Systemic i18n: only 8/45 screens use `t()` at all. After 3.3, migrate screen-by-screen (new strings → ALL 13 languages, per project convention).

## Coordination

- This file is the single task board. Mark items `[claimed: <who>]` / `[done]` inline.
- Parallel-model lane suggestion: Waves 2–3 (screen wiring — many independent files).
- Reserved to the other session (do not touch): `src/models/**`, `app/(patient)/cough.tsx` recording block (fresh expo-audio migration), build config.
- Type-check gate before any handback: `cd app && npx tsc --noEmit` must be clean.
- npm installs in `app/` need `--legacy-peer-deps` (webrtc config-plugin pins expo 56).
