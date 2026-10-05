# Mobile (Expo) — Provider Verification + Clerk Auth — Design (frozen contract)

**Date:** 2026-07-21
**Where the code lives:** the Expo app at `.claude/worktrees/job-1-foundation-auth/app/` (branch `worktree-job-1-foundation-auth`). All app paths below are relative to that `app/` dir. Agents run from the STABLE repo root, so prefix shell commands with `cd .claude/worktrees/job-1-foundation-auth/app`.
**Backend:** reuse the ALREADY-BUILT Django backend on `stable` (Clerk JWT auth + verification). The app is a client only — it points `ENV.DJANGO_URL` at the running backend. No backend changes.
**Depends on:** `2026-07-21-provider-verification-design.md` + `2026-07-21-clerk-auth-swap-addendum.md` (same API + status model).
**Goal:** Bring the mobile app to feature parity with the web verification flow: Clerk sign-in/up (native), post-signup role choice, provider credential submission, admin review queue, role-gated portals — all against the live backend.

**STATUS (2026-07-25): IMPLEMENTED.** Spine + Phase 2 screens all present in `.claude/worktrees/job-1-foundation-auth/app/` — `src/auth/*`, `src/api/*`, `(auth)`, `(onboarding)`, `(admin)` (queue + detail, 245/418 lines), portal stubs. Verified 2026-07-21: `tsc` 0, `expo lint` 0, `expo export --platform web` exit 0.

## Environment (already set in `app/.env`, gitignored)
- `EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY=pk_test_...minnow-55` (client-safe; Clerk instance `sweeping-minnow-55.clerk.accounts.dev`).
- `EXPO_PUBLIC_DJANGO_URL=http://10.0.2.2:8001` (Android-emulator alias for host `:8001`; physical device → host LAN IP). Consumed via `src/config/env.ts` `ENV.DJANGO_URL` / `ENV.CLERK_PUBLISHABLE_KEY` (already exist — do NOT rename).
- Scheme: `arogyasethu` (app.json) — used for Clerk redirect/secure-store.
- Alias: `@/*` → `src/*`.

## Scaffold facts
Expo SDK 57, expo-router (tab layout in `app/app/_layout.tsx` rendering `AppTabs`), react-native 0.86, `expo-secure-store` present. Missing (install as needed, pin to Expo SDK 57): `@clerk/clerk-expo`, `expo-image-picker` (credential photo upload), `expo-document-picker` (optional, PDF). Most `src/` subdirs are empty `.gitkeep` placeholders. NO auth/screens yet.

---

## Backend API (frozen — already live, camelCase JSON, Clerk Bearer)
- `GET /api/auth/me/` → `{id, name, email, role, initials, verificationStatus, clerkId}`. `verificationStatus`: null for patient/admin; `unsubmitted|pending|approved|rejected|suspended` for doctor/pharmacy.
- `POST /api/auth/set-role/` body `{role}` ∈ `patient|doctor|pharmacy` (admin→400; only while role==patient & no provider profile).
- `POST /api/providers/doctor/apply/` multipart: `speciality, hospitalName, city, qualification, registrationCouncil, credentialNumber, credentialDoc(file), idProofDoc(file)` → pending.
- `POST /api/providers/pharmacy/apply/` multipart: `name, address, city, pincode, phone, credentialNumber, credentialDoc(file), idProofDoc(file)` → pending.
- `GET /api/providers/me/` → `{kind, verificationStatus, reviewNote, submittedAt, ...profile, credentialDocUrl, idProofDocUrl}`.
- `GET /api/admin/verifications/?status=&kind=` → `{count, results:[{id, kind, userName, userEmail, credentialNumber, verificationStatus, submittedAt}]}` (paginated).
- `GET /api/admin/verifications/<kind>/<id>/` → full detail + doc URLs.
- `POST /api/admin/verifications/<kind>/<id>/approve|reject|suspend/` (reject requires `{reason}`).
- `GET /api/doctors/` → approved-only for patients (server-enforced).

---

## Phase 1 — SPINE (build first; these exports are FROZEN, screens import them)

1. **Deps**: `cd .claude/worktrees/job-1-foundation-auth/app && npx expo install @clerk/clerk-expo expo-image-picker expo-document-picker`.
2. **`src/auth/tokenCache.ts`**: export `tokenCache` implementing Clerk's `TokenCache` via `expo-secure-store` (getToken/saveToken/clearToken; guard SecureStore key charset).
3. **`app/app/_layout.tsx`** (replace tab layout): wrap in `<ClerkProvider publishableKey={ENV.CLERK_PUBLISHABLE_KEY} tokenCache={tokenCache}>`; render `<Slot/>` (expo-router) not tabs; mount `<ApiTokenBridge/>` (below) + `<AuthGate/>`.
4. **`src/api/client.ts`** (FROZEN exports): `setTokenGetter(fn: () => Promise<string|null>)`, `apiFetch<T>(path: string, opts?: {method?, body?, formData?}): Promise<T>`. Base = `ENV.DJANGO_URL + '/api'`. Attaches `Authorization: Bearer <token>` from the registered getter; JSON by default; when `formData` given, send `FormData` WITHOUT a manual content-type (RN sets the multipart boundary). Throws `ApiError{status, detail}` on non-2xx.
5. **`src/auth/ApiTokenBridge.tsx`**: component using `useAuth()` from `@clerk/clerk-expo`; on mount `setTokenGetter(() => getToken())` (plain getToken, NO template). Renders null.
6. **`src/api/types.ts`** (FROZEN): `Me`, `VerificationItem`, `VerificationDetail`, `ProviderApplication`, `UserRole = 'patient'|'doctor'|'pharmacy'|'admin'`, `VerificationStatus`.
7. **`src/auth/useMe.ts`** (FROZEN): `useMe()` → `{ me: Me|null, loading, error, refetch(), setRole(role) }` (setRole POSTs /auth/set-role/ then refetches).
8. **`src/auth/AuthGate.tsx`** (FROZEN routing brain), rendered under ClerkProvider:
   - Clerk loading → splash.
   - `<SignedOut>` → `Redirect` to `/(auth)/sign-in`.
   - `<SignedIn>` → `useMe()`:
     - fresh-signup & role still patient & not yet chosen → `Redirect` to `/(onboarding)/role-picker` (use a per-Clerk-user flag in SecureStore so a returning patient is NOT re-prompted).
     - role doctor|pharmacy & `verificationStatus !== 'approved'` → `Redirect` to `/(onboarding)/apply` (unsubmitted), `/(onboarding)/pending`, or `/(onboarding)/rejected`.
     - role admin → `/(admin)`. role patient → `/(patient)`. doctor/pharmacy approved → `/(doctor)` / `/(pharmacy)`.
9. **Auth screens** `app/app/(auth)/_layout.tsx` (Stack) + `sign-in.tsx` + `sign-up.tsx`: built with `useSignIn`/`useSignUp` (clerk-expo has NO prebuilt UI). Email+password; sign-up does the email-verification-code step (`signUp.prepareEmailAddressVerification` → code input → `attemptEmailAddressVerification` → `setActive`). Minimal but functional; keep the app's theme tokens.
10. **`app/app/(onboarding)/_layout.tsx`** (Stack) + `role-picker.tsx` (patient/doctor/pharmacy → `useMe().setRole`). (apply/pending/rejected screens are Phase 2.)
11. **Route-group `_layout.tsx`** stubs (Stack, headerShown false) for `(patient)`, `(doctor)`, `(pharmacy)`, `(admin)` so redirects resolve. Landing `index.tsx` per group can be a Phase-2 placeholder, but the files must exist so navigation compiles.
12. Add `<UserButton>`-equivalent: a Sign-out control (Clerk `useAuth().signOut`) in a shared header/settings entry.

Spine self-verify: `cd .claude/worktrees/job-1-foundation-auth/app && npx tsc --noEmit` (exit 0).

## Phase 2 — SCREENS (parallel; import frozen spine exports)

**A. Provider onboarding** — `app/app/(onboarding)/`:
- `apply.tsx`: doctor vs pharmacy form (branch on `useMe().me.role`). Fields per backend contract. `credentialDoc`/`idProofDoc` via `expo-image-picker` (launchImageLibrary/Camera) → append to `FormData` as `{uri, name, type}`; submit multipart to the matching apply endpoint via `apiFetch({formData})`. On success → refetch me → gate routes to pending. Reused for resubmit.
- `pending.tsx`: "under review" + submitted summary (from `/providers/me/`) + sign-out.
- `rejected.tsx`: `reviewNote` reason + "Resubmit" → apply.

**B. Admin** — `app/app/(admin)/`:
- `index.tsx` (verification queue): status filter chips (Pending/Approved/Rejected/Suspended/All) + kind filter; list from `/api/admin/verifications/` (unwrap `results`); row → detail.
- `verification/[kind]/[id].tsx` (dynamic): full detail from `/admin/verifications/<kind>/<id>/`; render `credentialDocUrl`/`idProofDocUrl` (Image for images, link/text for PDFs); Approve / Reject (reason prompt) / Suspend → action endpoints → back+refetch.

**C. Portals** — minimal landing per role so post-gate lands somewhere real:
- `(patient)/index.tsx`: simple home + a `find-doctor.tsx` listing `GET /api/doctors/` (approved-only, proves the gate).
- `(doctor)/index.tsx`, `(pharmacy)/index.tsx`: minimal "approved" dashboards (welcome + role, placeholder cards). Keep small — full portals are out of scope.

## Phase 3 — Verify (headless; NO simulator/Docker available)
- `cd .claude/worktrees/job-1-foundation-auth/app && npx tsc --noEmit` → exit 0 (HARD gate).
- `npm run lint` (expo lint) → exit 0 for touched files (pre-existing warnings elsewhere not ours).
- `npx expo export --platform web --output-dir /tmp/mobile-export-check` → best-effort; native-only modules (secure-store, clerk-expo, image-picker) may warn/fail on web export — if it fails ONLY due to native-module web incompatibility, document it (tsc+lint remain the gate). Delete the export dir after.

## Out of scope
Triage/chat, video/Agora, on-device models, offline outbox, i18n port, full role portals, notifications, running on a real device (headless env — user runs `npx expo start` on their own device/emulator).

## Non-negotiables
- Clerk = identity; Django stays source of truth for role/verification (same as web). Publishable key only client-side; no secret key in the app.
- All API calls attach the Clerk token via the shared `apiFetch`; no ad-hoc fetch. File upload is multipart (never JSON).
- Gating enforced by AuthGate redirects, but the backend already enforces it server-side — do not weaken that assumption.
- Admin never self-selectable (set-role rejects it).
