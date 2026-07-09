# Job 8 — Web SPA wiring (stretch): Clerk React, live Django data, gateway chat triage, browser voice, real Agora tokens

**PRD:** `docs/superpowers/specs/2026-07-07-arogya-sethu-v3-prd.md` — governing sections: **§22 (all, priority order is binding)**, §12 (SSE contract), §18 stage 8, plus consumed contracts §5 (Clerk), §6 (urgency levels), §8.5 (result rendering), §10 (voice), §11.2 (endpoints), §13 (env), §17 (safety), D1/D2/D5/D9/D11.
**Repo root:** `c:/Users/vicky/Desktop/portfolio projects/arogya-sethu---ai-health-assistant` — all paths below are relative to it unless absolute. The web SPA lives at the repo root (`App.tsx`, `components/`, `services/`, `types.ts`); it is a Vite + React 19 SPA with **no router** (View-enum switching in `App.tsx`) and Tailwind via CDN (see `CLAUDE.md`).
**Status:** Ready to implement — STRETCH scope (§18: stages 1–4 protected; this job trims FIRST under time pressure and is NOT part of the §21 acceptance criteria).

---

## 1. Objective & scope

### Delivers (exactly §22's five items, in §22 priority order)

1. **Clerk on web** — `@clerk/clerk-react` replaces the hardcoded mock login in `components/Login.tsx`; role read from `user.publicMetadata.role` drives the **existing** `View`/`UserRole` enum switching in `App.tsx` (no router is introduced).
2. **Data screens → Django** — every screen that reads `data/mockData.ts` (or inline mock constants) is rewired to the §11.2 endpoints with the Clerk JWT, screen by screen (full screen→endpoint table in Task 5–7). `data/mockData.ts` is deleted at the end.
3. **MedChat → gateway** — `components/patient/MedChat.tsx` is rewritten against the real `POST {GATEWAY_URL}/v1/chat/stream` SSE contract (§12, wire framing frozen by Job 2), including the §8.5 urgency result card, the §6 advice strings, the RED emergency screen (tel: link, NO booking CTA), and `POST /api/triage-sessions/` persistence.
4. **Browser voice triage** — a new `VoiceTriage` patient view using plain browser WebRTC (`RTCPeerConnection`, no SDK) against the gateway's FastRTC `/voice` mount, with live transcript and the same urgency card component as chat.
5. **Real Agora tokens on web** — `services/agora.ts` stops using the null test-mode token; token acquisition switches to `POST /api/video/token/` (Job 4's real minting). Because that endpoint requires **appointment membership**, the web's ad-hoc call flow is bridged through `POST /api/appointments/ {kind: "instant_video"}` and Job 4's `arogya-appt-{id}` channel convention.

### Explicitly OUT of scope (per §22 "Explicitly NOT on web" + non-goals given for this job)

- **Offline mode** — no outbox, no SQLite cache, no airplane-mode anything. The web SPA is online-only by decision D1. Offline simply shows browser-native failures softened by error toasts.
- **Model manager / model downloads screen** — server and device model status boards are mobile/admin scope.
- **On-device models** — no `onnxruntime-web`, no MedGemma in the browser, no X-ray/cough tools on web (PRD marks WASM ports as future work *beyond* this stage).
- Web admin portal (§22 lists no admin screens for web; admin-role sign-ins get a "no web portal" screen — Task 3).
- iOS/mobile anything; feature parity with the Expo app (§22 rule: parity NOT required).
- `components/patient/SymptomChecker.tsx` and `components/patient/RiskScreener.tsx` rewiring — not listed in §22 item 2; left untouched as legacy standalone screens (see Open questions #5).
- RTM signaling token minting — no `POST /api/video/rtm-token/` exists in the PRD; the existing graceful degradation in `services/signaling.ts` is kept (see Open questions #3 and Task 11).
- Any new Django endpoint beyond one **additive serializer field** (`userId` on the doctor match payload, Task 11) — this job must not fork backend behavior owned by Jobs 1–7.
- Anything violating D5: the web SPA gains no flow that uploads images/audio for inference (voice audio goes to the gateway for STT only, per §10/D4 — that is the PRD-sanctioned voice path, not a D5 violation).

---

## 2. Dependencies

### Jobs that must land first

| Upstream job | What this job consumes from it | Hard/soft |
|---|---|---|
| **Job 1** (Foundation & Auth) | Clerk application + JWT template `backend`; `ClerkJWTAuthentication` as Django's only auth; `GET /api/auth/me/` → `{id, name, email, role, clerkId, initials}`; simplejwt removed (mock web login is already broken without this job) | **Hard** — nothing here works without it |
| **Job 2** (Triage chat + gateway) | `POST /v1/chat/stream` SSE wire format: request `{sessionId, messages:[{role:'patient'\|'assistant', text}], features?}`; frames `event: token` `data: {"text": "…"}`, terminal `event: result` `data: {followUpQuestion}` OR full §8.5 `TriageResult` (discriminate on presence of `level`), `event: error` `data: {"detail": …}`; `POST /api/triage-sessions/` idempotent upsert by `sessionUuid`; gateway `GET /health` | **Hard** for Tasks 8–9 |
| **Job 3** (Voice / FastRTC) | The `/voice` FastRTC mount on the gateway, Clerk-gated offer endpoint, `AdditionalOutputs` data-channel message shapes `{type: 'transcript'|'result'}` | **Hard** for Task 10 only — Task 10 is skippable independently if Job 3 slipped |
| **Job 4** (Match, booking, video) | `GET /api/doctors/match/` (+`nextFreeSlot`, rating), `GET /api/doctors/{id}/slots/`, `POST /api/appointments/` (`instant_video` needs no slot), `GET /api/appointments/` role-scoped, `POST /api/appointments/{id}/cancel/`, `POST /api/video/token/` (real token, 503 when unconfigured), channel convention `arogya-appt-{id}` | **Hard** for Tasks 5, 6, 11 |
| **Job 7** (Pharmacy POS) | `services/api.ts` may already exist with the **temporary dev-token path** (`AS_DEV_TOKEN` / `VITE_DEV_JWT`, marked `// TEMPORARY — remove in Job 8`); Billing/Sales history views; `GET /api/sales/?date=` | **Soft** — Task 2 reconciles either way |

### PRD contracts consumed
§5.2 (role from `publicMetadata.role`, fallback `patient`; `getToken({template:'backend'})` per request), §6 texts + ordering, §8.5 result shape + card spec, §10.2 client behavior (mirrored for browser), §11.2 endpoint table, §12 SSE contract, §13 env conventions, §17.3 disclaimer, §17.4 stub badge, §17.6 RED = no booking CTA.

### PRD contracts produced
- The web SPA becomes a second live consumer of every §11.2 endpoint and the §12 SSE stream — it hardens those contracts but **freezes nothing new**.
- One additive Django serializer field: `userId` on `GET /api/doctors/match/` items (Task 11) — documented for Job 4's owner to reconcile.
- Web env var names (`VITE_CLERK_PUBLISHABLE_KEY`, `VITE_DJANGO_URL`, `VITE_GATEWAY_URL`, `VITE_EMERGENCY_NUMBER`, `VITE_AGORA_APP_ID` existing) — §13 is silent on web; these are this job's definitions (Open questions #4).

---

## 3. Reuse map (PRD D11)

Every row flags a task where an existing package replaces custom code.

| Need | Existing library/package/OSS used instead of custom code | Custom code avoided | Task(s) |
|---|---|---|---|
| Auth UI, session persistence, token refresh on web | **`@clerk/clerk-react`** (`ClerkProvider`, `<SignIn/>`, `useAuth().getToken`, `useUser`, `useClerk().signOut`, `openUserProfile`) | Entire login form, session store, refresh loop, profile editor | 1, 2, 3 |
| Fresh short-lived JWT per request ("token refresh during long chat") | Clerk's `getToken({template:'backend'})` — SDK-internal cache + auto-refresh (template tokens are ~60 s) | Custom refresh-token rotation | 2, 8, 9 |
| CORS on Django | **`django-cors-headers`** — already installed and env-driven (`backend/config/settings.py:216-225`); `Authorization` is in its default allowed headers | Custom middleware | 4 |
| CORS on gateway | **FastAPI built-in `CORSMiddleware`** (added by Job 2 for `http://localhost:5173`; Task 4 only verifies/extends origins) | — | 4 |
| SSE server framing | Frozen by Job 2 (FastAPI `StreamingResponse`) — web writes only a **client** parser (~60 lines, `fetch` + `ReadableStream`); `EventSource` API rejected because it cannot POST or send `Authorization` headers; `@microsoft/fetch-event-source` rejected as a dependency for ~60 lines we must unit-test anyway | — (deliberate small custom parser; flagged as the one build-over-reuse call) | 8 |
| Session id generation | **`crypto.randomUUID()`** (browser built-in) | uuid package | 8 |
| Voice transport | **Browser-native WebRTC** (`getUserMedia`, `RTCPeerConnection`, data channel) against FastRTC's browser-first signaling — §22 item 4 says this is *simpler* than the RN client; no `fastrtc-client` npm wrapper needed beyond the offer POST | Voice SDK integration | 10 |
| Video call media | **`agora-rtc-sdk-ng`** (already a dependency, already working) — only token acquisition changes | — | 11 |
| Call ringing | **`agora-rtm`** (already integrated in `services/signaling.ts`, degrades to no-op) — kept as-is | — | 11 |
| Online/offline hint | **`navigator.onLine` + `online`/`offline` window events** (browser built-in) | network lib | 9, 10 |
| Unit tests | **`vitest`** (+ `happy-dom`, `@testing-library/react` for the card component) — repo has no test tooling; vitest is the zero-config choice for a Vite project | Custom harness / jest-with-babel config | 13 |
| Data fetching state | Plain `useEffect` + `useState` per screen (repo convention: no state library) — **`@tanstack/react-query` deliberately rejected**: ~11 screens with simple GETs don't justify a new dependency + provider (D11 integration-cost test fails) | — | 5, 6, 7 |

---

## 4. Task breakdown

> Commands are PowerShell from the repo root. Web dev server: `npm run dev` → `http://localhost:5173`. Django: `http://localhost:8000` (venv `backend/.venv` or `docker compose up`). Gateway: `http://localhost:8001`.
> Demo Clerk users (Job 1): `patient@arogya.test`, `doctor@arogya.test`, `pharmacy@arogya.test`, `admin@arogya.test` — password per Clerk dashboard setup.
> **Priority order below = §22 priority order.** If time runs out, ship tasks top-down; each group (auth → data → chat → voice → video) leaves the SPA in a working state.

---

### Task 1 — Dependencies + env plumbing

**Files**
- Modify: `package.json`
- Modify: `vite.config.ts` (only if it restricts env; Vite exposes `VITE_*` automatically — expect no change)
- Modify: `.env.local` (untracked), create/modify `.env.example` (tracked)
- Modify: `vite-env.d.ts` (typed `ImportMetaEnv`)

**Steps**
1. `npm install @clerk/clerk-react` (v5 line — supports React 19; pin the exact resolved version in `package.json`). `npm install -D vitest happy-dom @testing-library/react @testing-library/jest-dom` (used in Task 13; installing now keeps one dependency task).
2. Add script `"test": "vitest run"` to `package.json`.
3. Define web env vars (record in `.env.example` with comments; put real values in `.env.local`):
   ```
   VITE_CLERK_PUBLISHABLE_KEY=pk_test_...        # Clerk app "Arogya Sethu" (same app as mobile, Job 1)
   VITE_DJANGO_URL=http://localhost:8000         # no trailing slash
   VITE_GATEWAY_URL=http://localhost:8001        # no trailing slash
   VITE_EMERGENCY_NUMBER=112                     # §8.5 RED tel: link
   VITE_AGORA_APP_ID=...                         # existing, unchanged
   ```
4. Extend `vite-env.d.ts` with an `ImportMetaEnv` interface declaring the five vars above (all `string | undefined`) so TypeScript-strict code reads them safely.
5. Do NOT remove `@google/genai` yet (SymptomChecker still uses it — out of scope; see Open questions #5).

**Verification**
- `npm run build` → succeeds (exit 0), proving the new deps don't break the Vite build.
- `npx vitest --version` prints a version.

**Edge cases**
- Missing `VITE_CLERK_PUBLISHABLE_KEY`: Task 3 renders a full-screen config error ("Web sign-in not configured — set VITE_CLERK_PUBLISHABLE_KEY") instead of a white-screen crash from `ClerkProvider`.
- `VITE_DJANGO_URL`/`VITE_GATEWAY_URL` with trailing slash: the client in Task 2 strips trailing `/` defensively.

---

### Task 2 — Authed API client: `services/api.ts` (Clerk token source; reconcile Job 7's dev-token path)

**Files**
- Create OR modify (if Job 7 created it): `services/api.ts`
- Create: `services/__tests__/api.test.ts` (written in Task 13, listed here for ownership)

**Steps**
1. If `services/api.ts` exists from Job 7: **delete** the `AS_DEV_TOKEN` / `VITE_DEV_JWT` temporary path and the "DEV AUTH" banner trigger (they are marked `// TEMPORARY — remove in Job 8`). Keep Job 7's exported function signatures intact so Billing/Sales screens keep compiling.
2. Implement a token-source-agnostic client with an injected getter (Clerk's `getToken` is hook-scoped; the getter is registered from inside the React tree in Task 3):
   ```ts
   // services/api.ts
   export type TokenGetter = (opts?: { skipCache?: boolean }) => Promise<string | null>;
   let tokenGetter: TokenGetter | null = null;
   export const setTokenGetter = (fn: TokenGetter | null) => { tokenGetter = fn; };

   const strip = (u: string) => u.replace(/\/+$/, '');
   export const DJANGO_URL = strip(import.meta.env.VITE_DJANGO_URL ?? 'http://localhost:8000');
   export const GATEWAY_URL = strip(import.meta.env.VITE_GATEWAY_URL ?? 'http://localhost:8001');

   export class ApiError extends Error { constructor(public status: number, public body: unknown) { super(`API ${status}`); } }
   export class NotSignedInError extends Error {}

   export async function authHeader(skipCache = false): Promise<Record<string, string>> {
     const token = await tokenGetter?.({ skipCache });
     if (!token) throw new NotSignedInError();
     return { Authorization: `Bearer ${token}` };
   }

   export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
     const doFetch = async (skipCache: boolean) =>
       fetch(`${DJANGO_URL}${path}`, {
         ...init,
         headers: { 'Content-Type': 'application/json', ...(await authHeader(skipCache)), ...init.headers },
       });
     let res = await doFetch(false);
     if (res.status === 401) res = await doFetch(true);   // one retry with a force-fresh token
     if (!res.ok) throw new ApiError(res.status, await res.json().catch(() => null));
     return res.status === 204 ? (undefined as T) : res.json();
   }
   ```
3. Bodies are plain camelCase JSON (backend renders/parses camelCase globally — `CLAUDE.md`); callers pass `JSON.stringify`'d bodies.
4. Export small typed endpoint helpers as screens need them (added in Tasks 5–7, 11): keep them all in `services/api.ts` (single client module, repo has no `src/api/` tree).

**Verification**
- `npx tsc --noEmit` (or `npm run build`) passes.
- After Task 3 lands: sign in as patient in the browser, open devtools Network, navigate to Find a Doctor → request to `http://localhost:8000/api/doctors/match/` carries `Authorization: Bearer eyJ…` and returns 200.

**Edge cases**
- **Token refresh during long chat / long session (required edge case):** every call fetches a token via `getToken` — Clerk returns a cached token or transparently refreshes it (template tokens live ~60 s). A 401 (e.g. clock skew, revoked session) triggers exactly one `skipCache: true` retry; a second 401 surfaces as `ApiError(401)` → App-level handler (Task 3) signs the user out with a toast "Session expired — please sign in again."
- Getter not yet registered (call raced before `ClerkProvider` mounted) → `NotSignedInError`, caught by screens as the loading state; never an unlabeled crash.
- Non-JSON error body (Django HTML 500) → `body: null`, `ApiError.status` still correct.
- 403 (RBAC — e.g. doctor calling a pharmacy route) → surfaced as `ApiError(403)`; screens show "You don't have access to this data" instead of retrying.

---

### Task 3 — Clerk sign-in replaces mock Login; role → existing View enum switching (§22 item 1)

**Files**
- Modify: `index.tsx` (wrap in `ClerkProvider`)
- Rewrite: `components/Login.tsx` (keep filename/route-in; content becomes Clerk `<SignIn/>` inside the existing command-deck shell)
- Create: `services/role.ts` (pure role-mapping helpers — unit-testable)
- Modify: `App.tsx` (user derivation from Clerk, token-getter registration, role-mismatch guard, logout)
- Modify: `types.ts` (add `UserRole.Admin = 'admin'`)
- Modify: `components/Profile.tsx` (identity now Clerk-managed)

**Steps**
1. `index.tsx`: read `VITE_CLERK_PUBLISHABLE_KEY`; if absent render the config-error screen (Task 1 edge case); else wrap `<App/>`:
   ```tsx
   <ClerkProvider publishableKey={PUBLISHABLE_KEY} afterSignOutUrl="/">
     <App />
   </ClerkProvider>
   ```
2. `services/role.ts`:
   ```ts
   import { UserRole, View } from '../types';
   export const roleFromClerk = (meta: unknown): UserRole => {
     const r = (meta as any)?.role;
     return r === 'doctor' ? UserRole.Doctor
          : r === 'pharmacy' ? UserRole.Pharmacy
          : r === 'admin' ? UserRole.Admin
          : UserRole.Patient;                    // §5.2 fallback
   };
   // Views legal per role — used by the role-mismatch guard.
   export const VIEWS_FOR_ROLE: Record<UserRole, View[]> = { /* doctor: [Dashboard, Patients, Consultations, Search, VideoCall, VideoCallTest, Profile, Settings], patient: [PatientDashboard, MedChat, VoiceTriage*, SymptomChecker, RiskScreener, FindDoctor, HealthRecords, VideoCall, Profile, Settings], pharmacy: [PharmacyDashboard, Inventory, PrescriptionQueue, + Job 7 Billing/SalesHistory if present, Profile, Settings], admin: [] */ };
   export const isViewAllowed = (role: UserRole, v: View) => VIEWS_FOR_ROLE[role]?.includes(v) ?? false;
   ```
   (*`VoiceTriage` added in Task 10 — add to the map there.)
3. `components/Login.tsx`: delete `mockUsersData`, the role-prefill buttons, and the username/password form. Render Clerk's `<SignIn routing="hash" />` inside the existing left-rail layout (`cd-login-aside` marketing panel stays; the `cd-login-card` hosts `<SignIn/>`). Keep the `onBackToHome` button. Style via Clerk `appearance={{ elements: { formButtonPrimary: 'cd-btn cd-btn-primary' } }}` minimally — do not fight Clerk's internals.
4. `App.tsx`:
   - Replace `const [user, setUser] = useState<User|null>(null)` derivation: use `useUser()` + `useAuth()`; build the app `User` when Clerk is signed in AND `GET /api/auth/me/` resolves:
     ```ts
     const { isLoaded, isSignedIn, user: clerkUser } = useUser();
     const { getToken, signOut } = useAuth();
     useEffect(() => { setTokenGetter(isSignedIn ? (o) => getToken({ template: 'backend', skipCache: o?.skipCache }) : null); }, [isSignedIn, getToken]);
     // on sign-in: role = roleFromClerk(clerkUser.publicMetadata); me = await apiFetch('/api/auth/me/');
     // setUser({ id: String(me.id), name: me.name || clerkUser.fullName, role, initials: initials(name) })
     ```
     `user.id` = **Django** `me.id` stringified (RTM ring channels and existing components key on it).
   - `handleLogout` → `await signOut()` (also runs the existing `disconnectSignaling()` + state resets).
   - **Role-mismatch guard (required edge case):** a single effect —
     ```ts
     useEffect(() => { if (user && !isViewAllowed(user.role, activeView)) setActiveView(dashboardFor(user.role)); }, [user?.role, activeView]);
     ```
     This covers: (a) first sign-in, (b) an admin changing the user's role mid-session (Clerk refreshes `publicMetadata` → `roleFromClerk` output changes → user object rebuilds → guard snaps the view), (c) any stale `activeView` left over from a previous differently-roled session in the same tab.
   - `dashboardFor` gains an `UserRole.Admin` case → render a dedicated `NoWebPortal` inline component: "The admin portal is available in the mobile app" + Sign out button (admins never see patient data through a wrong-portal fallback).
   - While `!isLoaded` or `/api/auth/me/` is in flight → the existing public site renders with the login button replaced by a spinner state (no flash of the patient portal).
   - App-level catch for `ApiError(401 after retry)` / `NotSignedInError` from screens → `signOut()` + toast (Task 2 edge case).
5. `components/Profile.tsx`: name/email become read-only (sourced from `/api/auth/me/`); "Manage account" button calls `useClerk().openUserProfile()`. Delete the local `handleUpdateUser` mutation path in `App.tsx` (or keep it updating only display state — smallest diff wins; it must not pretend to persist).

**Verification**
- `npm run dev`; open `http://localhost:5173` → public site → "Sign in" → Clerk form renders (no username/password mock form anywhere).
- Sign in as `patient@arogya.test` → lands on `View.PatientDashboard`; as `doctor@arogya.test` → `View.Dashboard`; as `pharmacy@arogya.test` → `View.PharmacyDashboard`; as `admin@arogya.test` → `NoWebPortal` screen. (This mirrors the §18 stage-1 gate, now on web.)
- Devtools: `GET /api/auth/me/` returns 200 with `{role: "patient", clerkId: "user_…"}`.
- Sign out → returns to public site; a subsequent manual `apiFetch` (paste in console) throws `NotSignedInError`.
- Role-mismatch: while signed in as patient on the MedChat view, change that user's `publicMetadata.role` to `doctor` in the Clerk dashboard, wait for Clerk's client refresh (or reload) → view snaps to the doctor Dashboard, patient views unreachable.

**Edge cases**
- **Role mismatch Clerk vs cached UI state (required)** — covered by the guard above, in all three scenarios listed.
- `publicMetadata` missing/garbled → `UserRole.Patient` fallback (§5.2), never a crash.
- `/api/auth/me/` 5xx or Django down → error screen with Retry + Sign out (user object never half-built).
- Two tabs, sign-out in one → Clerk broadcasts; the other tab's `isSignedIn` flips → `user` cleared → public site (verify manually).
- Clerk user exists but Django unreachable for provisioning → same error screen; NOT a silent mock fallback.

---

### Task 4 — CORS verification & config for Clerk-authed browser requests (required edge case, promoted to a task)

**Files**
- Modify: `backend/.env` (untracked) / verify `backend/.env.example` (`CORS_ALLOWED_ORIGINS` already listed)
- Verify/modify: `gateway/main.py` (CORSMiddleware origins)
- Modify: `docs/superpowers/plans/job-8-web-spa-wiring.md` consumers → none; deployment note added to `render.yaml` comment or `backend/README.md`

**Steps**
1. **Django:** `django-cors-headers` is already wired (`backend/config/settings.py:216-225`, default `http://localhost:5173,http://127.0.0.1:5173`). Confirm `Authorization` passes preflight (it is in corsheaders' default `CORS_ALLOW_HEADERS` — no change needed). Add the deployed web origin to `CORS_ALLOWED_ORIGINS` in production env (document in `backend/README.md` env table).
2. **Gateway:** verify Job 2's `CORSMiddleware` in `gateway/main.py` includes `http://localhost:5173` AND allows `Authorization` + `Content-Type` headers and `POST` (SSE is a plain POST — preflighted because of the Authorization header). If origins are hardcoded, refactor to env `GATEWAY_CORS_ORIGINS` (comma list, default `http://localhost:5173`) and add to `gateway/.env.example` + docker-compose gateway service env.
3. **No cookies involved:** auth is pure Bearer header, so `CORS_ALLOW_CREDENTIALS` is not needed for these calls (it's already `True` for legacy reasons — leave it, it's harmless with explicit origins). Never set wildcard `*` origins (breaks with credentials, and Clerk-bound apps should pin origins).
4. WebRTC note: the `/voice` **offer** POST is a normal CORS request (same middleware covers it); media flows peer-to-peer afterwards and is not subject to CORS.

**Verification**
- With Django + gateway + `npm run dev` up, run in the browser console on `http://localhost:5173` while signed in:
  `fetch('http://localhost:8000/api/auth/me/', {headers:{Authorization:'Bearer '+await window.Clerk.session.getToken({template:'backend'})}}).then(r=>r.status)` → `200`, and the Network tab shows the preflight `OPTIONS /api/auth/me/` → `access-control-allow-origin: http://localhost:5173`, `access-control-allow-headers` including `authorization`.
- Same probe against `http://localhost:8001/health` → 200 with CORS headers.
- Negative: temporarily set `CORS_ALLOWED_ORIGINS=http://example.com`, restart Django → the same probe fails with a CORS error in console (proves config is live, not default-open). Restore.

**Edge cases**
- **CORS config for Clerk-authed requests (required)** — the `Authorization` header forces preflight on every endpoint; both servers must answer `OPTIONS` unauthenticated (DRF/corsheaders and FastAPI CORSMiddleware both do — verify the gateway's Clerk dependency is NOT applied to OPTIONS; CORSMiddleware handles preflight before routing, so it isn't).
- `127.0.0.1` vs `localhost` origin mismatch → both are in the default list; keep both.
- SSE + CORS: streaming responses need no extra CORS handling beyond the initial response headers (verify `event-stream` response carries `access-control-allow-origin`).

---

### Task 5 — Patient data screens → Django (§22 item 2, screen by screen)

**Files**
- Modify: `components/patient/FindDoctor.tsx`
- Modify: `components/patient/HealthRecords.tsx`
- Modify: `components/PatientDashboard.tsx`
- Modify: `services/api.ts` (add typed helpers + DTOs)
- Modify: `types.ts` (extend `Doctor` with `pincode`, `rating`, `nextFreeSlot`, `userId`; add `Appointment`, `TriageSessionSummary` interfaces)

**Screen → endpoint map (patient portal):**

| Screen (file) | View enum | Endpoint(s) | Mock removed |
|---|---|---|---|
| Find a Doctor (`components/patient/FindDoctor.tsx`) | `View.FindDoctor` | `GET /api/doctors/match/?speciality=&city=` (ranked, `nextFreeSlot` included) | `mockDoctors` import |
| Health Records (`components/patient/HealthRecords.tsx`) | `View.HealthRecords` | `GET /api/consultations/` (visits), `GET /api/medications/`, `GET /api/allergies/`, `GET /api/lab-results/`, `GET /api/triage-sessions/` (past triage list) | inline `VISITS`/`MEDICATIONS`/`ALLERGIES`/`LABS` constants |
| Patient Dashboard (`components/PatientDashboard.tsx`) | `View.PatientDashboard` | `GET /api/appointments/` (upcoming, own), `GET /api/doctors/match/` (top-ranked as "favourites" strip) | `mockDoctors` import |

**Steps**
1. Add to `services/api.ts`: `matchDoctors(params: {speciality?: string; city?: string; pincode?: string})`, `listAppointments()`, `listConsultations()`, `listMedications()`, `listAllergies()`, `listLabResults()`, `listTriageSessions()` — thin `apiFetch` wrappers with DTO return types matching the camelCase wire (e.g. `DoctorMatchDto { id, name, speciality, hospitalName, city, pincode, rating, status, userId, nextFreeSlot: {slotId, startsAt, endsAt} | null }` — Job 4 contract + Task 11's `userId`).
2. Each screen gets the same 3-state pattern (repo has no data library — Task 3 reuse decision): `loading` (existing skeleton/spinner styles), `error` (message + Retry button calling the fetch again), `data`. Fetch in `useEffect` on mount; `AbortController` cleanup.
3. `FindDoctor.tsx`:
   - Replace `mockDoctors` with `matchDoctors({speciality: filter === 'All' ? undefined : filter})`; refetch when the chip filter changes; keep the client-side text search over the fetched list.
   - Rebuild `SPECIALTIES` chips from the §8.4 canonical list (`General Physician, Cardiologist, Neurologist, Pediatrician, Dermatologist, Orthopedic, Gastroenterologist, Pulmonologist, ENT, Gynecologist`) — the current list has `General Practitioner`, which will match nothing against seeded data.
   - Accept a new optional prop `initialSpeciality?: string | null` (specialtyHint handoff from MedChat, wired in Task 8); when set, preselect that chip.
   - Group split: replace the hardcoded `'Metropolis'` partition with "In {me.city}" vs others **if** the match payload provides city grouping; otherwise render a single ranked list (the ranking already encodes soonest-slot-first — do not invent geo).
   - Show `rating` and `nextFreeSlot` time on each row (data now exists).
4. `HealthRecords.tsx`: four cards fetch in parallel (`Promise.allSettled` so one failing section shows its own inline error, not a page-level one); add a fifth card "Past symptom checks" listing `triage-sessions` rows (date, level chip using the §6 colors, `layerUsed`), each row expandable to show `rationale`. Rows with `usedStub: true` show the "DEMO MODE" badge (§17.4).
5. `PatientDashboard.tsx`: "favourites" strip = first 4 of `matchDoctors({})`; add an "Upcoming appointments" card from `listAppointments()` filtered to `status === 'booked'` and future `slot.startsAt`, each with a **Join call** button when within the join window (same rule Job 4 uses on mobile: from 10 min before `startsAt` until `endsAt`) → navigates to `View.VideoCall` with channel `arogya-appt-{id}` (Task 11 wiring).

**Verification**
- Seeded stack up (`docker compose up` + `seed_demo`), sign in as patient → Find a Doctor lists seeded doctors with ratings/slots; Network tab shows `/api/doctors/match/` 200 (no request to a `.ts` mock — obviously — and `grep -n "mockDoctors" components/patient/FindDoctor.tsx components/PatientDashboard.tsx` returns nothing).
- Health Records shows seeded medications/allergies/labs for `patient@arogya.test`; kill Django → each card shows its inline error + Retry; restart Django, click Retry → data loads (no full reload needed).
- `npm run build` passes.

**Edge cases**
- Empty lists (new patient) → friendly empty states, not blank cards.
- RBAC: patient token calling these endpoints returns ONLY own rows (server-enforced; the UI must not filter client-side by id).
- `nextFreeSlot: null` doctors → "No free slots" label, Video Call button still usable (instant call path, Task 11).
- Slow network: unmount during fetch → `AbortController` prevents setState-after-unmount warnings.

---

### Task 6 — Doctor data screens → Django (§22 item 2 continued) + instant-call join fallback

**Files**
- Modify: `components/Dashboard.tsx`
- Modify: `components/Patients.tsx`
- Modify: `components/Consultations.tsx`
- Modify: `components/Search.tsx`
- Modify: `services/api.ts` (helpers: `listPatients(search?)`, `searchConsultations(q)`, appointments reused)

**Screen → endpoint map (doctor portal):**

| Screen (file) | View enum | Endpoint(s) | Mock removed |
|---|---|---|---|
| Doctor Dashboard (`components/Dashboard.tsx`) | `View.Dashboard` | `GET /api/appointments/` (today's, with `triageSummary` per Job 4 payload), `GET /api/patients/` (count card) | `mockPatients`, `mockConsultations` |
| Patients (`components/Patients.tsx`) | `View.Patients` | `GET /api/patients/` (role-scoped: own patients via consultations) | `mockPatients` |
| Consultations (`components/Consultations.tsx`) | `View.Consultations` | `GET /api/appointments/` (bookings — source of truth) + `GET /api/consultations/` (legacy visit history section) | `mockConsultations` |
| Search (`components/Search.tsx`) | `View.Search` | `GET /api/patients/?search={q}`, `GET /api/consultations/?search={q}` (DRF `SearchFilter`, already configured). **Inventory results removed** — RBAC forbids doctor→inventory (403), the mock behavior was wrong | `mockPatients`, `mockConsultations`, `mockInventory` |

**Steps**
1. Same 3-state fetch pattern as Task 5.
2. `Dashboard.tsx`: today's appointments list shows patient name, time, `kind`, and the triage summary (level chip w/ §6 color + rationale one-liner) when `triageSummary` is non-null. **Instant-call fallback poll (degraded-RTM path, see Task 11):** while this view is mounted, re-fetch `GET /api/appointments/` every 15 s (`setInterval`, cleared on unmount); `kind === 'instant_video'` appointments with `status === 'booked'` created in the last 10 minutes render a pulsing "Patient waiting — Join video call" row → `View.VideoCall` with channel `arogya-appt-{id}`. This guarantees the doctor can pick up web-originated instant calls even when RTM ringing is degraded.
3. `Patients.tsx`: straight list swap; wire the existing search box to `?search=` (debounce 300 ms) instead of client filtering.
4. `Search.tsx`: two result groups (Patients, Consultations) fed by the two search endpoints, debounced 300 ms, `Promise.allSettled`; delete the inventory group.
5. `Consultations.tsx`: primary list = appointments (booked/completed, with join-call button in-window); collapsed secondary section = legacy `/api/consultations/` rows (seeded history). Label them distinctly so demo data provenance is clear.

**Verification**
- Sign in as `doctor@arogya.test` → Patients lists only patients linked to this doctor (cross-check by calling the endpoint with the patient's token in curl — different result set proves scoping).
- Book an appointment as the patient (mobile app or curl `POST /api/appointments/`), reload doctor Dashboard → appointment appears with triage summary chip.
- Type in Search → two network calls with `?search=`; results render; no `/api/inventory/` request occurs (assert in Network tab).
- `grep -rn "mockData" components/Dashboard.tsx components/Patients.tsx components/Consultations.tsx components/Search.tsx` → no matches.

**Edge cases**
- Doctor with zero patients/appointments → empty states.
- `triageSummary: null` (booking made without triage) → no chip, no crash.
- Poll fetch failing (Django restart) → silent retry next tick; no error toast storm (only surface after 3 consecutive failures).
- Appointment `slot: null` (instant_video) → time column shows "Instant" instead of `undefined`.

---

### Task 7 — Pharmacy data screens → Django (§22 item 2 completed)

**Files**
- Modify: `components/PharmacyDashboard.tsx`
- Modify: `components/pharmacy/Inventory.tsx`
- Modify: `components/pharmacy/PrescriptionQueue.tsx`
- Modify: `services/api.ts` (helpers: `listInventory(search?)`, `createInventoryItem`, `updateInventoryItem`, `deleteInventoryItem`, `lowStock()`, `listPrescriptions()`, `fillPrescription(id)`, `rejectPrescription(id)`)

**Screen → endpoint map (pharmacy portal):**

| Screen (file) | View enum | Endpoint(s) | Mock removed |
|---|---|---|---|
| Pharmacy Dashboard (`components/PharmacyDashboard.tsx`) | `View.PharmacyDashboard` | `GET /api/inventory/low-stock/`, `GET /api/inventory/` (counts), `GET /api/sales/?date=today` (revenue cards — Job 7; skip gracefully w/ 404 if Job 7 absent) | `mockInventory` |
| Inventory (`components/pharmacy/Inventory.tsx`) | `View.Inventory` | `GET /api/inventory/?search=`, `POST /api/inventory/`, `PATCH /api/inventory/{id}/`, `DELETE /api/inventory/{id}/` | `mockInventory` |
| Prescription Queue (`components/pharmacy/PrescriptionQueue.tsx`) | `View.PrescriptionQueue` | `GET /api/prescriptions/`, `POST /api/prescriptions/{id}/fill/`, `POST /api/prescriptions/{id}/reject/` (Job 7's Fill→Billing handoff kept if present) | inline `seed` constant |
| Billing / Sales History (Job 7 files, if landed) | Job 7's enum members | already wired by Job 7 — **only auth source changes** (Task 2 already swapped it globally) | — |

**Steps**
1. Same 3-state pattern. Inventory CRUD: optimistic-free (simplest correct thing) — mutate, await 2xx, refetch list; on `ApiError` show the server's `detail` in the existing toast.
2. `PrescriptionQueue.tsx`: replace the local `seed` array + local status flipping with server actions; after `fill`/`reject` 2xx, refetch. If Job 7's "Fill → Billing cart" handoff exists, keep it and only ensure it reads live prescription data.
3. `PharmacyDashboard.tsx`: low-stock card from `/api/inventory/low-stock/`; if Job 7 landed, keep its revenue cards (now Clerk-authed automatically via Task 2).
4. RBAC check in UI copy: pharmacy users see only their own pharmacy's inventory/prescriptions (server-scoped since Jobs 1/7) — remove any UI hint implying global catalogs.

**Verification**
- Sign in as `pharmacy@arogya.test` → Inventory lists seeded items of that pharmacy only; create an item → appears after refetch AND in Django admin; edit quantity below its `lowStockThreshold` → appears in the dashboard low-stock card after navigation.
- Prescription queue: seed (or create via doctor `POST /api/prescriptions/`) a pending prescription → Fill → row status changes to filled and persists across reload (server state, not local).
- `grep -rn "mockInventory\|const seed" components/pharmacy components/PharmacyDashboard.tsx` → no matches.

**Edge cases**
- Fill on an already-filled prescription (raced with another counter session) → server 400/409 → toast the server detail and refetch (row updates to the true state).
- DELETE on an inventory item referenced by a Sale → Django `PROTECT` → `ApiError(500 or 400)`; show "Item is referenced by past bills and cannot be deleted" when `status >= 400` and refetch.
- `GET /api/sales/` 404 (Job 7 not landed) → revenue cards hidden, no error UI.

---

### Task 8 — Shared urgency result card + triage persistence (§8.5 rendering, reused by chat AND voice)

**Files**
- Create: `components/patient/TriageResultCard.tsx`
- Create: `services/triage.ts` (types + level metadata + persistence helper)
- Modify: `types.ts` (nothing — triage types live in `services/triage.ts` to keep `types.ts` domain-UI focused; acceptable either way, pick one and be consistent)

**Steps**
1. `services/triage.ts`:
   ```ts
   export type UrgencyLevel = 'RED'|'YELLOW'|'GREEN'|'BLUE';
   export const LEVEL_ORDER: Record<UrgencyLevel, number> = { RED: 3, YELLOW: 2, GREEN: 1, BLUE: 0 };
   export interface TriageResult { sessionId: string; level: UrgencyLevel; rationale: string; specialtyHint: string | null; layerUsed: 'L1'|'L2'|'L3'|'fallback'; redFlagHit: string | null; usedStub: boolean; llmMode: 'gemini'|'medgemma-local'|'none'; transcript: {role: 'patient'|'assistant'; text: string}[]; coughResultId?: string; createdAt: string; }   // §8.5 verbatim
   export const ADVICE: Record<UrgencyLevel, string> = { RED: 'This may be an emergency. Seek immediate medical care or call for help now.', YELLOW: 'You should see a doctor today or as soon as possible.', GREEN: 'You should see a doctor in the next few days.', BLUE: 'This looks safe to manage at home for now. See a doctor if it gets worse.' };  // §6 verbatim
   export const persistTriageSession = (r: TriageResult) => apiFetch('/api/triage-sessions/', { method: 'POST', body: JSON.stringify({ sessionUuid: r.sessionId, level: r.level, rationale: r.rationale, specialtyHint: r.specialtyHint, layerUsed: r.layerUsed, redFlagHit: r.redFlagHit, usedStub: r.usedStub, llmMode: r.llmMode, transcript: r.transcript }) });  // idempotent upsert by sessionUuid (§11.2)
   ```
2. `TriageResultCard.tsx` props: `{ result: TriageResult; onFindDoctor: (hint: string | null) => void; onDismissEmergency?: () => void }`. Rendering per §8.5:
   - Full-width card, background = level color (`RED #dc2626 / YELLOW #d97706 / GREEN #16a34a / BLUE #2563eb` — align with `roles.css` tokens if equivalents exist), level word large, `rationale`, `ADVICE[level]`.
   - **RED** → emergency variant: advice + `<a href={`tel:${import.meta.env.VITE_EMERGENCY_NUMBER ?? '112'}`}>Call {number} now</a>` + "I am safe now" dismiss button. **NO booking CTA** (§17.6).
   - **YELLOW/GREEN** → "Find a doctor" button → `onFindDoctor(result.specialtyHint)`.
   - **BLUE** → self-care note + small "book anyway" link → `onFindDoctor(null)`.
   - `usedStub === true` → persistent "DEMO MODE — model not installed" badge (§17.4).
   - Always: persistent disclaimer line "Guidance, not diagnosis — consult a doctor." (§17.3).
3. Wire the `onFindDoctor` handoff in `App.tsx`: add state `const [specialtyHint, setSpecialtyHint] = useState<string|null>(null)`; handler sets it and `go(View.FindDoctor)`; `FindDoctor` receives `initialSpeciality={specialtyHint}` (Task 5 prop); hint cleared when FindDoctor unmounts.

**Verification**
- Storybook-less check: temporarily render `<TriageResultCard result={fixture}/>` for each level from a dev-only harness (or rely on Task 13's component tests) → RED shows tel link + dismiss + no Find-a-doctor button; YELLOW/GREEN show Find a doctor; BLUE shows book-anyway; stub fixture shows DEMO badge; all show the disclaimer.
- Task 13 component tests pass (`npx vitest run`).

**Edge cases**
- `specialtyHint` value not in FindDoctor's chip list (e.g. `null` or novel string) → FindDoctor falls back to "All" (never a dead filter).
- `tel:` on desktop browsers may no-op → the number is also rendered as visible text so it's actionable regardless.
- `persistTriageSession` failing (network blip) → retry once; then non-blocking toast "Couldn't save this check to your records" — the card still renders (web has no outbox; §14 offline sync is mobile-only, out of scope).
- Duplicate persistence (retry after an actually-successful POST) → safe: endpoint is an idempotent upsert by `sessionUuid` (§11.2).

---

### Task 9 — MedChat → gateway `POST /v1/chat/stream` SSE (§22 item 3)

**Files**
- Create: `services/sse.ts` (frame parser over `fetch` streams)
- Create: `services/gatewayChat.ts` (one triage turn against the gateway)
- Rewrite: `components/patient/MedChat.tsx`

**Steps**
1. `services/sse.ts` — a small, tested parser (reuse decision: `EventSource` can't POST/set headers; a dependency isn't justified — §3):
   ```ts
   export interface SseFrame { event: string; data: string; }
   export async function readSse(res: Response, onFrame: (f: SseFrame) => void, signal?: AbortSignal): Promise<void>
   ```
   Buffer text across chunks; frames are separated by `\n\n`; within a frame collect `event:` and concatenated `data:` lines (per SSE spec); default event name `message`. Must handle: frame split across network chunks, multiple frames per chunk, CRLF, trailing partial frame at stream end (discard).
2. `services/gatewayChat.ts`:
   ```ts
   export interface ChatTurnCallbacks { onToken: (text: string) => void; onFollowUp: (q: string) => void; onResult: (r: TriageResult) => void; onError: (e: Error) => void; }
   export async function streamChatTurn(state: { sessionId: string; messages: {role:'patient'|'assistant'; text:string}[] }, cb: ChatTurnCallbacks, signal: AbortSignal): Promise<void>
   ```
   - `fetch(`${GATEWAY_URL}/v1/chat/stream`, { method:'POST', headers: {'Content-Type':'application/json', ...(await authHeader())}, body: JSON.stringify(state), signal })` — request body per §12: `{sessionId, messages}` (full history each turn; **the gateway is stateless**, §12).
   - Frame handling (Job 2 wire format): `event: token` → `JSON.parse(data).text` → `onToken`; `event: result` → parse; `if ('level' in parsed)` → `onResult(parsed as TriageResult)` else `onFollowUp(parsed.followUpQuestion)`; `event: error` → `onError`.
   - **Reconnect (required edge case):** if the fetch rejects or the stream ends WITHOUT a terminal `result` frame (network blip, gateway restart), retry the SAME request once after 1 s with an identical body — safe because no server state exists; the partial assistant text from the failed attempt is discarded (the retry's tokens replace, not append). Second failure → `onError`.
   - Stall watchdog: no bytes for 30 s → abort + treat as stream failure (feeds the same retry path).
3. `MedChat.tsx` rewrite:
   - Delete: `@google/genai` import, `fetchFromGemini`, `AI_REPLIES` canned map, `localStorage.getItem('access_token')`, the `VITE_API_URL`-guessed `${API_BASE}/chat/stream` (`data: {reply|content|token|text}` / `[DONE]` parsing — Job 2 explicitly says the gateway will NOT bend to this shape).
   - Chat state: `sessionId = crypto.randomUUID()` per conversation (reset on Clear); `messages` kept in the §8.1 wire roles (`patient`/`assistant`) and mapped to the existing UI bubbles (`user`→patient, `ai`→assistant).
   - `send()`: append patient message → call `streamChatTurn` with FULL history → `onToken` appends into a streaming assistant bubble; `onFollowUp` finalizes the bubble (the streamed text IS the question — per Job 2 the question text is token-streamed, the result frame carries it structurally; use the structured value as the final bubble text to avoid drift); `onResult` finalizes, renders `<TriageResultCard/>` inline at the bottom of the conversation, calls `persistTriageSession(result)` (fire-and-forget with the Task 8 retry/toast), and **locks the composer** (conversation `status: concluded` — new question requires "Start new check" which resets `sessionId` + messages).
   - Replace the three generic SUGGESTIONS with symptom-shaped openers (e.g. "I have a fever and sore throat since yesterday") — the gateway is a triage orchestrator, not a general Q&A bot.
   - Update `MedChatProps`: add `onFindDoctor: (hint: string|null) => void` (wired from `App.tsx`, Task 8 step 3); drop `languageName` from the request (the §12 contract has no language field — utterances arrive in the user's language, §8.3; keep the prop for UI copy only).
   - Composer hint line: replace "Streaming from FastAPI" copy with the §17.3 disclaimer; keep Stop (abort) button behavior.

**Verification**
- Stack up (Django + gateway with `GEMINI_API_KEY` set, web dev server). Sign in as patient → MedChat → type "I have a fever and sore throat since yesterday" → tokens stream into the bubble; either a follow-up question arrives (answer it) or a card concludes — expected GREEN for this vignette (§18 stage-2 walkthrough); Network tab shows `POST http://localhost:8001/v1/chat/stream` with `Authorization` header, response `content-type: text/event-stream`.
- Type "crushing chest pain spreading to my arm" as a NEW check → **instant RED** card (`layerUsed: 'L1'`, `redFlagHit: 'chest-pain-radiating'`), emergency screen with tel: 112, no booking CTA (§18 stage-2 gate on web; §21.3 behavior).
- After conclusion: `GET /api/triage-sessions/` (curl with patient token) contains the session with matching `sessionUuid`; Health Records "Past symptom checks" card (Task 5) shows it.
- Reconnect: start a turn, stop the gateway mid-stream (`docker compose stop gateway` or Ctrl-C uvicorn), observe one silent retry then the inline "Connection lost — Retry" bubble with a working Retry button after gateway restart.
- `grep -n "GoogleGenAI\|AI_REPLIES\|access_token" components/patient/MedChat.tsx` → no matches.

**Edge cases**
- **SSE reconnect (required)** — covered above: stateless retry-once with identical body; no duplicate assistant bubbles; triage-session persistence stays idempotent via `sessionUuid`.
- **Token refresh during long chat (required)** — each turn calls `authHeader()` → fresh Clerk token per §5.2; a token expiring DURING a stream is harmless (gateway authenticates at request start); a 401 on a later turn triggers the Task 2 skipCache retry.
- User presses Enter repeatedly while streaming → `busy` guard (existing) blocks double-send.
- `event: error` frame (gateway internal error) → treated exactly like a transport failure → same retry-once + Retry bubble.
- Result JSON missing optional fields (`coughResultId`) → types mark them optional; card renders.
- Browser tab hidden during stream → streams continue (no special handling); abort on unmount via `AbortController` (existing pattern kept).

---

### Task 10 — Browser voice triage against the gateway `/voice` mount (§22 item 4)

**Files**
- Create: `services/voice.ts`
- Create: `components/patient/VoiceTriage.tsx`
- Modify: `types.ts` (`View.VoiceTriage = 'voice-triage'`, `VIEW_LABELS` entry "Voice Check")
- Modify: `App.tsx` (render branch), `components/shell/Sidebar.tsx` (patient nav entry), `services/role.ts` (add to `VIEWS_FOR_ROLE.patient`)

**Steps**
1. **Pin the offer route to Job 3's implementation** — read the RN client (`app/src/voice/`) for the exact path constant (FastRTC's `Stream.mount(app, path=...)` exposes an HTTP offer endpoint under the mount; PRD §10 calls the mount `/voice` without spelling the concrete route — Open questions #7). Export it from `services/voice.ts` as `VOICE_OFFER_PATH` (expected shape: `${GATEWAY_URL}/voice/webrtc/offer`).
2. `services/voice.ts`:
   ```ts
   export type VoiceState = 'idle'|'connecting'|'listening'|'assistant-speaking'|'concluded'|'error'|'mic-denied'|'unsupported';
   export interface VoiceSession { stop(): void; }
   export async function startVoice(cb: { onState: (s: VoiceState) => void; onTranscript: (role: 'patient'|'assistant', text: string) => void; onResult: (r: TriageResult) => void; }, audioEl: HTMLAudioElement): Promise<VoiceSession>
   ```
   - Feature-detect: `!navigator.mediaDevices?.getUserMedia || !window.RTCPeerConnection` → `unsupported` (also true on plain-HTTP non-localhost origins where mediaDevices is undefined).
   - `getUserMedia({audio: true})`; `NotAllowedError`/`SecurityError` → `mic-denied`; `NotFoundError` (no mic) → `mic-denied` with distinct copy.
   - `new RTCPeerConnection({iceServers: [{urls: 'stun:stun.l.google.com:19302'}]})`; `addTrack(micTrack)`; create the data channel with the channel label Job 3's RN client uses (FastRTC convention); `createOffer` → `setLocalDescription` → wait for ICE gathering complete (or FastRTC's trickle pattern if Job 3 uses it) → `POST VOICE_OFFER_PATH` with `{sdp, type, webrtc_id: crypto.randomUUID()}` + `await authHeader()` → `setRemoteDescription(answer)`.
   - `pc.ontrack` → `audioEl.srcObject = event.streams[0]`; `audioEl.play()` is called synchronously inside the user's click handler chain (autoplay policy).
   - Data channel `onmessage` → JSON: `{type:'transcript', role, text}` → `onTranscript`; `{type:'result', result}` → `onResult` + state `concluded`.
   - States: `connecting` until `pc.connectionState === 'connected'`; then `listening`; `assistant-speaking` while the remote track has audio energy OR on assistant transcript events (simple heuristic: flip on assistant transcript, back after `audioEl` silence — good enough for the indicator); `error` on `connectionState failed` / offer POST failure.
   - `stop()`: close data channel, stop mic tracks, `pc.close()`.
3. `VoiceTriage.tsx`: big mic button ("Start voice check" — the required user gesture), connection-state indicator, live transcript list (reuse chat bubble styles), End button, hidden `<audio>` element. On `result` → same `<TriageResultCard/>` (Task 8) with the same `onFindDoctor` handoff and RED emergency variant. On `error` → toast + "Voice didn't connect — use chat instead" CTA → `go(View.MedChat)` (§10.2 mirror). Disabled state with hint "Voice needs internet — use chat instead" when `navigator.onLine === false` (listen to `online`/`offline` events).
4. Persistence: per §10.1 the **gateway** persists the TriageResult for voice (forwarding the user JWT) — the web client does NOT call `persistTriageSession` here (avoid double rows; upsert would dedupe anyway, but don't rely on it).
5. Sidebar: add "Voice Check" under the patient group with a mic icon.

**Verification**
- Stack up with Job 3's gateway. Sign in as patient → Voice Check → click Start → browser mic permission prompt → allow → state reaches `listening`; say "I have had a mild cough for two days" → your words appear as a patient transcript row; assistant audio plays back AND its transcript row appears; continue until a card concludes.
- Say a red-flag phrase ("I can't breathe") → assistant concludes, RED card renders with emergency variant.
- Deny mic permission (site settings → block) → `mic-denied` panel with "use chat instead" CTA, no crash, no zombie `RTCPeerConnection` (check `chrome://webrtc-internals` shows the connection closed).
- DevTools offline mode → button disabled with hint.
- `GET /api/triage-sessions/` (patient token) shows exactly ONE row for the voice session (gateway-persisted, not doubled).

**Edge cases**
- **Browser without WebRTC permissions (required)** — three distinct sub-cases, all non-fatal: permission denied (`mic-denied` + chat CTA), no microphone hardware (`NotFoundError` copy), insecure context/no API (`unsupported` — copy: "Voice needs a secure (https) connection — use chat instead"). Chat triage remains one click away in every case.
- ICE failure behind strict NAT (STUN-only, no TURN in scope) → `connectionState: failed` → error CTA to chat (§10.2's prescribed degradation).
- User navigates away mid-call → `useEffect` cleanup calls `session.stop()` (mic released — verify the tab's mic indicator goes off).
- Gateway offer endpoint 401 (token expired at connect) → one retry with `skipCache` token, then error state.
- Interruption/barge-in is server-side (`can_interrupt=True`) — no client work, but do NOT mute the mic while assistant speaks.

---

### Task 11 — Real Agora RTC tokens via `POST /api/video/token/` + instant-video appointment channels (§22 item 5)

**Files**
- Modify: `services/agora.ts`
- Modify: `components/VideoCall.tsx`
- Modify: `App.tsx` (`startCall` creates an `instant_video` appointment first)
- Modify: `components/patient/FindDoctor.tsx` (pass full doctor DTO incl. `userId`)
- Modify (backend, additive): `backend/clinical/serializers.py` — add `userId` (`source="user_id"`, read-only, nullable) to the doctor match serializer; note for Job 4 owner
- Modify: `services/api.ts` (`createInstantAppointment(doctorId)`, `fetchRtcToken(channel)`, `cancelAppointment(id)`)

**Steps**
1. `services/agora.ts`: delete `export const AGORA_TOKEN: string | null = null` and the test-mode comment. Add:
   ```ts
   export class VideoNotConfiguredError extends Error {}
   export async function fetchRtcToken(channel: string): Promise<string> {
     try { const r = await apiFetch<{token: string}>('/api/video/token/', {method:'POST', body: JSON.stringify({channel})}); return r.token; }
     catch (e) { if (e instanceof ApiError && e.status === 503) throw new VideoNotConfiguredError(); throw e; }
   }
   export const apptChannel = (appointmentId: number|string) => `arogya-appt-${appointmentId}`;
   ```
   Keep `roomChannel`/`ringChannel` exported only if `signaling.ts`/`VideoCallTest` still reference them; `roomChannel` is no longer used for real calls.
2. `App.tsx` `startCall(doc)` (patient → doctor):
   1. `const appt = await createInstantAppointment(doc.id)` → `POST /api/appointments/ {doctorId: doc.id, kind: 'instant_video'}` (no slot needed, §11.2). Failure → toast, abort.
   2. `const channelName = apptChannel(appt.id)`.
   3. `sendInvite({... channelName, to: String(doc.userId)})` — ring the doctor's **User** id (RTM identities are User ids; the Doctor pk ≠ User pk in v3, which is why the additive `userId` field is needed). If `doc.userId` is null (unlinked seed doctor) → skip ringing, rely on the doctor-dashboard poll (Task 6), toast "Doctor will see your call in their dashboard."
   4. Navigate to `View.VideoCall` as today.
3. `components/VideoCall.tsx` (line ~109): replace `client.join(AGORA_APP_ID, channel, AGORA_TOKEN, user.id)` with:
   ```ts
   const token = await fetchRtcToken(channel);
   await client.join(AGORA_APP_ID, channel, token, null);   // uid null: token minted with uid 0 (wildcard, Job 4) — let Agora assign a numeric uid; do NOT pass the string user.id against a uid-0 token
   ```
   Add `client.on('token-privilege-will-expire', async () => client.renewToken(await fetchRtcToken(channel)))` (tokens live 1 h).
   `VideoNotConfiguredError` → leave-call flow + toast "Video calling is not configured on the server (Agora keys missing)." — mirrors the endpoint's honest 503 (no silent stub anymore, §11.2).
4. Doctor accept path (`acceptCall`) needs no change — the invite carries `channelName` (`arogya-appt-{id}`), and the doctor passes the endpoint's appointment-membership check as the appointment's doctor. The Task 6 dashboard poll covers the RTM-degraded case.
5. Patient `leaveCall` when the call never connected → also `cancelAppointment(appt.id)` (`POST /api/appointments/{id}/cancel/`) so abandoned instant calls don't pile up as booked; ignore cancel failures.
6. Scheduled appointments: the Join buttons added in Tasks 5/6 use the same `apptChannel(appt.id)` + `fetchRtcToken` path — one token code path for both call kinds.
7. `VideoCallTest.tsx`: leave as the dev harness; it will fail to join once the Agora project has a certificate — add a one-line banner "Test harness — requires token-less Agora project" (do not wire tokens into it).

**Verification**
- Backend `.env` has real `AGORA_APP_ID`/`AGORA_APP_CERTIFICATE` (Job 4). Patient clicks Video Call on a doctor → Network shows `POST /api/appointments/` → 201, `POST /api/video/token/` → 200 with a ~130+ char token; the patient joins (local video renders).
- Doctor (second browser/profile, `doctor@arogya.test`): if RTM ringing works → bell notification → Accept → both video tiles live. If RTM is degraded → within 15 s the doctor Dashboard shows "Patient waiting — Join" → Join → connected. Either path must connect (§21.4 behavior on web).
- Token gate proof: curl `POST /api/video/token/ {"channel":"arogya-appt-<other-appt-id>"}` with a patient token for an appointment they're not part of → 403/404 per Job 4; the UI never requests tokens for foreign channels.
- Unset `AGORA_APP_ID` in backend env, restart → clicking Video Call shows the not-configured toast (503 path), app remains usable.
- `grep -n "AGORA_TOKEN" services components` → no matches.

**Edge cases**
- 503 not-configured (required by §11.2) → honest toast, no stub, no crash.
- Token expiry during a >1 h call → `token-privilege-will-expire` renewal (verified only by code review + unit test; manual soak is impractical).
- Doctor declines → existing decline path; patient side also cancels the instant appointment (step 5 hook on decline).
- Two patients calling the same doctor concurrently → two distinct appointments/channels (the old shared `arogya-room-{doctorId}` collision disappears); the doctor's bell/poll shows both, joins one.
- Clock-skew 401 from token endpoint → Task 2's retry path covers it.

---

### Task 12 — Mock data removal + dead-path cleanup

**Files**
- Delete: `data/mockData.ts`
- Modify: `components/patient/RiskScreener.tsx` (guard only — see below)
- Verify-only: no remaining `VITE_API_URL` / `localStorage access_token` references

**Steps**
1. `grep -rn "mockData" --include="*.tsx" --include="*.ts" .` (excluding `node_modules`, `project-bolt-*`, `temp/`) → must be empty after Tasks 5–7; then delete `data/mockData.ts`.
2. `grep -rn "access_token\|VITE_API_URL"` → remove stragglers. `RiskScreener.tsx` still points at the phantom `/predict/{disease}` API: per Open questions #5 it stays a legacy screen, but wrap its fetch failure in the existing "model service offline" UI so it degrades visibly, and add a code comment `// LEGACY standalone — not part of v3 PRD; see job-8 plan Open questions #5`.
3. Confirm `components/Login.tsx` no longer exports/contains `mockUsersData` (done in Task 3) and `services/agora.ts` no longer exports `AGORA_TOKEN` (Task 11).
4. `npm run build` → tree-shake confirms nothing references deleted modules.

**Verification**
- All three greps return nothing; `npm run build` passes; every portal loads with live data (smoke click-through: one screen per portal).

**Edge cases**
- `VideoCallTest.tsx` or `SymptomChecker.tsx` importing removed symbols → caught by the build; fix imports rather than resurrecting mocks.

---

### Task 13 — Unit tests + the Stage-8 demo gate script

**Files**
- Create: `vitest.config.ts` (environment `happy-dom`, include `**/__tests__/**`)
- Create: `services/__tests__/sse.test.ts`
- Create: `services/__tests__/gatewayChat.test.ts`
- Create: `services/__tests__/api.test.ts`
- Create: `services/__tests__/role.test.ts`
- Create: `components/patient/__tests__/TriageResultCard.test.tsx`

**Steps** — write the tests listed in §6 below (that table is the authoritative list); mock `fetch` with vi.fn returning hand-built `ReadableStream`s for SSE cases.

**Verification**
- `npx vitest run` → all green.
- Then run the full **manual demo gate** (§6 manual script) — this IS the §18 stage-8 test gate: "Web demo: Clerk sign-in → live Django data → chat triage via gateway."

**Edge cases** — the tests themselves encode the edge cases (split frames, 401 retry, role fallback, RED-no-CTA); no runtime edge cases of its own.

---

## 5. Edge-case catalog

| # | Case | Expected behavior | Covered by task |
|---|---|---|---|
| 1 | **SSE stream drops mid-turn (reconnect)** | Retry the identical POST once after 1 s (gateway stateless); discard partial tokens; second failure → inline Retry bubble; persistence idempotent via `sessionUuid` | 9 |
| 2 | **Token refresh during long chat / session** | Fresh Clerk `getToken({template:'backend'})` per request (SDK auto-refresh); 401 → one `skipCache` retry; repeat 401 → sign-out + toast | 2, 9 |
| 3 | **Role mismatch: Clerk role vs cached UI state** | Guard effect snaps `activeView` to `dashboardFor(role)` whenever the current view is illegal for the (possibly newly-changed) role; admin/unknown → NoWebPortal screen | 3 |
| 4 | **CORS for Clerk-authed requests** | `Authorization` forces preflight on Django AND gateway; both answer OPTIONS unauthenticated; origins env-driven (`CORS_ALLOWED_ORIGINS`, `GATEWAY_CORS_ORIGINS`), never `*` | 4 |
| 5 | **Browser without WebRTC permissions** | Mic denied → `mic-denied` panel + "use chat instead"; no mic hardware → distinct copy; insecure context/no API → `unsupported` + chat CTA; never a crash | 10 |
| 6 | Missing `VITE_CLERK_PUBLISHABLE_KEY` | Config-error screen, not a white screen | 1, 3 |
| 7 | `/api/auth/me/` unreachable after Clerk sign-in | Error screen with Retry + Sign out; no mock fallback | 3 |
| 8 | Sign-out in another tab | Clerk broadcast clears session → public site | 3 |
| 9 | Patient RBAC leakage | Server-scoped querysets trusted; UI never filters by id client-side | 5–7 |
| 10 | Empty datasets (new user) | Friendly empty states on every screen | 5–7 |
| 11 | Doctor Search hitting inventory | Removed — RBAC forbids; only patients+consultations searched | 6 |
| 12 | Fill already-filled prescription (race) | Server 400/409 → toast detail + refetch to true state | 7 |
| 13 | Delete inventory item referenced by a Sale | PROTECT error surfaced as friendly message | 7 |
| 14 | RED result | Emergency card: tel:`VITE_EMERGENCY_NUMBER`(112), "I am safe now", **no booking CTA** (§17.6) | 8, 9, 10 |
| 15 | `usedStub: true` result | Persistent DEMO MODE badge (§17.4) | 8 |
| 16 | Triage persistence POST fails | Retry once → non-blocking toast; card still shows (no web outbox by design) | 8 |
| 17 | `event: error` frame from gateway | Same path as transport failure (retry once → Retry bubble) | 9 |
| 18 | Voice: ICE failure / gateway down | Error state + "use chat instead" CTA (§10.2) | 10 |
| 19 | Voice while `navigator.onLine === false` | Button disabled + hint "Voice needs internet — use chat instead" | 10 |
| 20 | Voice double-persistence | Gateway persists (§10.1); web client does NOT POST triage-sessions for voice | 10 |
| 21 | `POST /api/video/token/` → 503 (Agora unconfigured) | Honest toast "video not configured", call aborted cleanly | 11 |
| 22 | Token expiry in long call | `token-privilege-will-expire` → `renewToken(fetchRtcToken(channel))` | 11 |
| 23 | RTM signaling degraded (certificate enabled, null-token RTM login fails) | Existing no-op degradation kept; doctor picks up instant calls via 15 s dashboard poll | 6, 11 |
| 24 | Doctor DTO `userId` null (unlinked doctor) | Skip RTM ring; rely on poll; informative toast | 11 |
| 25 | Abandoned instant call | Patient leave/decline cancels the `instant_video` appointment | 11 |
| 26 | Concurrent instant calls to one doctor | Distinct appointments → distinct channels (no shared-room collision) | 11 |
| 27 | `specialtyHint` not matching a FindDoctor chip | Fall back to "All" filter | 5, 8 |
| 28 | Trailing slash in `VITE_DJANGO_URL`/`VITE_GATEWAY_URL` | Stripped defensively | 2 |
| 29 | Non-JSON error body from Django | `ApiError` with `body: null`, status preserved | 2 |
| 30 | Unmount during in-flight fetch/stream/call | `AbortController` / `session.stop()` cleanup; mic indicator off | 5, 9, 10 |

---

## 6. Test plan

### Unit/component tests (vitest — every test listed)

| Test file | Test name | Asserts |
|---|---|---|
| `services/__tests__/sse.test.ts` | `parses token then result frames` | Two frames in one chunk → `onFrame` called twice with correct `event`/`data` |
| | `handles frame split across chunks` | `data:` line split mid-JSON across two stream chunks reassembles into one frame |
| | `handles multiple data lines per frame` | Per SSE spec, `data:` lines concatenate with `\n` |
| | `ignores trailing partial frame at EOF` | Stream ending mid-frame emits nothing extra, resolves |
| | `handles CRLF line endings` | `\r\n` framing parses identically |
| `services/__tests__/gatewayChat.test.ts` | `streams tokens in order and concludes on result-with-level` | mocked stream: 3 token frames + result `{level:'GREEN',...}` → `onToken` ×3 in order, `onResult` once, no `onFollowUp` |
| | `result without level is a follow-up` | result frame `{"followUpQuestion":"How long?"}` → `onFollowUp('How long?')`, no `onResult` |
| | `retries identical body once on stream failure` | first fetch rejects → second fetch called with byte-identical body; tokens from attempt 1 discarded |
| | `error frame triggers retry path then onError` | `event: error` on both attempts → `onError` exactly once |
| | `sends full history and Authorization header` | request body contains ALL prior messages `{role:'patient'|'assistant'}`; header `Bearer test-token` |
| `services/__tests__/api.test.ts` | `attaches bearer token from getter` | `apiFetch` request has `Authorization: Bearer t1` |
| | `retries once with skipCache on 401` | 401 then 200 → getter called with `{skipCache:true}` second time; result returned |
| | `throws ApiError with status and body on non-2xx` | 403 `{detail:'x'}` → `ApiError(403, {detail:'x'})` |
| | `throws NotSignedInError when getter returns null` | no network call made |
| | `strips trailing slash from base URLs` | URL has no `//api` |
| `services/__tests__/role.test.ts` | `maps all four roles` | `{role:'doctor'}`→Doctor, `patient`, `pharmacy`, `admin` map to enum members |
| | `falls back to patient on missing/unknown metadata` | `undefined`, `{}`, `{role:'superuser'}` → `UserRole.Patient` (§5.2) |
| | `isViewAllowed blocks cross-role views` | `(Patient, View.Dashboard)` false; `(Doctor, View.Dashboard)` true; `(Admin, anything)` false |
| `components/patient/__tests__/TriageResultCard.test.tsx` | `RED renders emergency variant without booking CTA` | tel: link with `112` present; "Find a doctor" button ABSENT; "I am safe now" present (§17.6) |
| | `YELLOW and GREEN render Find a doctor with specialtyHint` | click fires `onFindDoctor('Cardiologist')` |
| | `BLUE renders self-care with book-anyway link` | link present, fires `onFindDoctor(null)` |
| | `stub result shows DEMO MODE badge` | `usedStub: true` → badge text rendered (§17.4) |
| | `disclaimer always present` | all four levels render "Guidance, not diagnosis — consult a doctor." (§17.3) |
| | `advice strings match §6 verbatim` | `ADVICE[level]` text appears for each level |

Run: `npx vitest run` (CI-able; no backend needed — all fetch mocked).

### Manual test script (the §18 Stage-8 gate)

Preconditions: `docker compose up` (db, Django seeded via `seed_demo`, gateway with `GEMINI_API_KEY`), real Agora keys in `backend/.env`, Clerk demo users configured (Job 1), `npm run dev`.

1. Open `http://localhost:5173` → public site renders; click Sign in → **Clerk** form (no username/password mock). ✅
2. Sign in `patient@arogya.test` → lands on Patient Dashboard; Network shows `GET /api/auth/me/` 200 and CORS preflights passing. ✅
3. Find a Doctor → seeded doctors with rating + next-free-slot from `GET /api/doctors/match/`. ✅
4. Health Records → seeded medications/allergies/labs + (empty for now) past symptom checks. ✅
5. MedChat → "I have a fever and sore throat since yesterday" → tokens stream; answer any follow-up → **GREEN** card with §6 advice + disclaimer + "Find a doctor". ✅ (stage-2 walkthrough parity)
6. Click "Find a doctor" on the card → FindDoctor opens pre-filtered to the hinted speciality. ✅
7. Start new check → "crushing chest pain spreading to my arm" → **instant RED** emergency card, tel:112 link, "I am safe now", NO booking button. ✅
8. Health Records again → both triage sessions listed (persistence). ✅
9. Voice Check → Start → allow mic → speak "I have a mild cough for two days" → live transcript both ways, audible assistant → concluded card. Then: block mic in site settings → Start → mic-denied panel with chat CTA. ✅
10. Video: from Find a Doctor click Video Call → in a second browser sign in `doctor@arogya.test` → accept via bell (or wait ≤15 s for "Patient waiting — Join" on the dashboard) → two-way video connects (real token — verify `POST /api/video/token/` 200 in Network). Hang up → appointment cancelled/completed. ✅
11. Sign out; sign in `doctor@arogya.test` → Dashboard shows today's appointments incl. the patient's booking with triage summary chip; Patients + Search return scoped live data. ✅
12. Sign out; sign in `pharmacy@arogya.test` → Inventory CRUD round-trips to Django admin; Prescription queue fill/reject persists across reload. ✅
13. Sign in `admin@arogya.test` → NoWebPortal screen with working sign-out. ✅
14. Mid-session role flip: change patient user's `publicMetadata.role` → `doctor` in Clerk dashboard, reload SPA → doctor portal renders, patient views inaccessible. ✅
15. Kill the gateway during a MedChat turn → one silent retry → Retry bubble; restart gateway → Retry works. ✅

---

## 7. Done checklist

- [ ] `@clerk/clerk-react` is the only sign-in path; `mockUsersData` and the demo username/password form are gone from `components/Login.tsx`.
- [ ] Role from `publicMetadata.role` drives the existing `View`/`UserRole` enum switching; role-mismatch guard proven by the mid-session role-flip test; admin gets NoWebPortal.
- [ ] Every screen in the Task 5–7 tables reads live Django data with the Clerk JWT; `data/mockData.ts` is deleted; the three cleanup greps (mockData / access_token / AGORA_TOKEN) return nothing.
- [ ] MedChat speaks the exact §12 SSE contract (token/result/error frames), renders §8.5 cards with §6 verbatim advice, RED has tel: + no booking CTA, results persist to `POST /api/triage-sessions/` idempotently.
- [ ] SSE mid-stream failure retries once statelessly, then offers manual Retry.
- [ ] Browser voice connects to the gateway `/voice` mount with plain WebRTC, shows live transcript + the shared urgency card; all three no-permission variants degrade to a chat CTA.
- [ ] Web video calls join with real tokens from `POST /api/video/token/` over `arogya-appt-{id}` channels created via `instant_video` appointments; 503 unconfigured is an honest toast; token renewal listener present.
- [ ] Doctor can receive a web instant call with RTM ringing AND with RTM degraded (dashboard poll).
- [ ] CORS verified live on both Django and gateway for the web origin, incl. preflights with `Authorization`.
- [ ] No offline mode, model manager, or on-device model code was added to the web SPA; no new endpoint accepts patient images/audio (D5 intact).
- [ ] All vitest tests in §6 pass (`npx vitest run`); `npm run build` passes.
- [ ] Full manual gate (§6 steps 1–15) executed and checked off — this is the §18 Stage-8 gate.
- [ ] The additive `userId` serializer field is documented to the Job 4 owner (or upstreamed).

---

## 8. Risks & rollback notes

| Risk | Likelihood | Mitigation / rollback |
|---|---|---|
| **Upstream jobs slip** (this is the last-priority stretch job) | High | Tasks are grouped to §22's priority ladder — ship auth (T1–4) alone, then data (T5–7), etc. Task 10 (voice) is independently skippable if Job 3 slipped. Never block: §22 rule says no mobile feature waits for web. |
| `@clerk/clerk-react` vs React 19 friction | Low | Clerk v5 supports React 19; pin the exact working version in Task 1. Rollback: revert T1–T3 commits → SPA returns to (already-broken-by-Job-1) mock login — acceptable because stage 8 is stretch and not in §21 acceptance. |
| FastRTC browser signaling differs from the RN path (offer route, data-channel label, trickle ICE) | Medium | Task 10 step 1 pins constants by READING Job 3's client, not guessing; FastRTC is browser-first so the web path should be simpler (per §22 item 4). If it still fights back, cut Task 10 (voice is item 4 of 5 in priority). |
| RTM ringing dies when the Agora certificate is enabled (real tokens require it; RTM login uses null token) | High (expected) | Designed-for: signaling already degrades to no-op; the 15 s doctor-dashboard poll (T6) is the guaranteed pickup path. Raise Open question #3 for a future RTM-token endpoint. |
| Legacy `Consultation` vs new `Appointment` duality confuses doctor screens | Medium | T6 renders them as clearly-labeled separate sections; bookings (appointments) are primary. Flagged as Open question #8. |
| Instant-appointment rows accumulating from abandoned web calls | Medium | T11 step 5 cancels on leave/decline; admin stats (Job 6) count bookings — cancelled instants are `status: cancelled` and excludable server-side. |
| Deleting `mockData.ts` breaks an untouched legacy screen (SymptomChecker/RiskScreener/VideoCallTest) | Low | They don't import it today (verified by grep); T12's build gate catches regressions. |
| CORS misconfig in production (web origin not in env lists) | Medium | T4 documents both env vars in README/env.examples; negative test in T4 proves config is live. Rollback: CORS changes are env-only — instantly revertible. |
| Gateway/Django API drift vs this plan's DTOs | Medium | DTOs live in ONE module (`services/api.ts`); contract source of truth is Jobs 2/4's tests — on mismatch fix the web DTO, never the backend. |
| **Rollback strategy overall** | — | Each task group is an independent commit series touching disjoint files (auth / data screens / chat / voice / video). `git revert` any group without breaking the others, EXCEPT T2 (api client) which T5–T11 depend on — revert it last. The user commits manually (repo memory): present commits as suggested checkpoints after T4, T7, T9, T10, T11, T13. |

---

## Open questions (PRD gaps — flagged, not silently invented)

1. **Stage numbering conflict:** §22's body says "In scope for the web SPA (Stage 7, in priority order)" while §18 assigns web wiring to **stage 8 (stretch)** and stage 7 to POS billing. This plan follows §18 (job 8, stretch, trims first). Confirm §22's "Stage 7" is a typo.
2. **Video token vs ad-hoc web calls:** §22 item 5 says only "switch token acquisition to `POST /api/video/token/`", but §11.2 requires appointment membership for that endpoint and the web's existing call flow has no appointment. This plan bridges via `POST /api/appointments/ {kind:'instant_video'}` + `arogya-appt-{id}` (both PRD-sanctioned). Confirm this is the intended mechanism rather than relaxing the endpoint's membership check.
3. **RTM signaling tokens:** enabling the Agora App Certificate (required for real RTC tokens) makes RTM null-token login fail, so web "ringing" degrades to the poll fallback. The PRD defines no RTM token endpoint. Should a `POST /api/video/rtm-token/` be added (Job 4 owner), or is degraded ringing acceptable for the stretch web surface?
4. **Web env var names:** §13 lists env vars for app/Django/gateway only. This plan defines `VITE_CLERK_PUBLISHABLE_KEY`, `VITE_DJANGO_URL`, `VITE_GATEWAY_URL`, `VITE_EMERGENCY_NUMBER` (plus existing `VITE_AGORA_APP_ID`). Confirm/record in the PRD.
5. **SymptomChecker.tsx / RiskScreener.tsx:** not listed in §22 item 2. SymptomChecker still calls Gemini directly from the browser (legacy standalone path; conflicts with the spirit of D6's "API key never in the app" but is pre-existing); RiskScreener targets a `/predict/{disease}` API that does not exist in v3. This plan leaves both untouched (RiskScreener gets a visible-degradation guard only). Should they be removed, hidden from the sidebar, or rewired to something?
6. **Admin on web:** §22 defines no web admin portal; web `UserRole` gains `Admin` only to route to a NoWebPortal screen. Confirm admins shouldn't get even a read-only stats page on web.
7. **Exact `/voice` offer route:** §10 says `stream.mount(fastapi_app)` "exposes /voice signaling endpoints" without the concrete path; Task 10 pins it from Job 3's RN client at implementation time (expected `POST {GATEWAY_URL}/voice/webrtc/offer`). If Job 3 mounted differently, only the `VOICE_OFFER_PATH` constant changes.
8. **Doctor "Consultations" screen semantics:** v3 adds `Appointment` while the legacy `Consultation` model remains seeded. The PRD doesn't say what the web Consultations view should show post-v3; this plan shows appointments as primary with legacy consultations as a labeled history section.
9. **Web `city` for match grouping:** `GET /api/doctors/match/` filters by city param, but the web UI has no patient-city source (`/api/auth/me/` may not include city). The plan renders one ranked list when no city is known. Confirm whether patient city should be added to `/api/auth/me/` or a city picker belongs in FindDoctor.
