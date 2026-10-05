# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What This Is

Arogya Sethu — rural telehealth portfolio app. Two stacks in one repo:

- **Frontend** (repo root): React 19 + TypeScript + Vite SPA. Four role-based portals (doctor, patient, pharmacy, admin), Clerk-hosted sign-in, Agora video calls, Groq-powered AI chat/symptom checker (Gemini fallback), 13-language i18n.
- **Backend** (`backend/`): Django 5 + DRF REST API. **Clerk** is the identity provider (JWT verified via JWKS); Django stays source of truth for `role` + `verificationStatus`. RBAC'd clinical/pharmacy data, provider verification, server-side AI engine, video call-invite flow. camelCase JSON end-to-end to match `types.ts`.

**Which branch you're on (read first):** this `CLAUDE.md` describes the `stable`/`main` **web** stack (Vite SPA at repo root + Django `backend/`). A parallel **Expo React Native** app lives under `app/` on the `worktree-job-1-foundation-auth` branch only — it does **not** exist on `stable`. If `TODO.md` at the repo root talks about an Expo app under `app/`, that file targets the *other* branch and is stale here — ignore it unless you have actually checked out `worktree-job-1-foundation-auth` and see an `app/` directory.

**Integration status:** everything is wired to Django for real — auth/profile (`/auth/me/`), provider verification, AI chat (`/api/ai/chat/stream/` SSE with tool-calling: search_doctors / request_location / start_video_call + mock X-ray/cough analyzers), symptom checker (`/api/ai/symptoms/`), risk screener (`/api/ai/predict/<disease>/` — mock), doctor directory + leaflet map (`latitude`/`longitude` on Doctor), 3D pain locator (`/api/pain-reports/`, coords-only payload; GLB stays at `public/models/human-body.glb`), prescriptions + inventory (fill decrements stock), billing (`/api/sales/`), and all portal dashboards. No screen renders `data/mockData.ts` for live flows anymore. Deliberate mocks with stable swap points: ML models in `backend/ai/ml_mocks.py` (TODO(user)), consult queue in `services/queue.ts` (external API planned), Stripe pay step in `components/patient/CallCheckout.tsx`. Agora is fully wired: the project has App Certificate enforcement on, so Django signs both RTC and RTM tokens (`backend/video/services.py`) — verified against live Agora. The browser never talks to the LLM — `@google/genai` was removed from the frontend; AI keys live only in `backend/.env`. Provider chain in `backend/ai/services.py`: Groq (`GROQ_API_KEY`, OpenAI-compatible API via stdlib urllib, tool-calling in `_groq_tool_loop`) → Gemini (`GEMINI_API_KEY`) → canned fallback.

## Commands

### Frontend (repo root)
```bash
npm run dev        # Vite dev server → http://localhost:5173
npm run build      # Production build → dist/
npm run preview    # Serve built dist/
```
No lint or test tooling configured for the frontend.

### Backend (`backend/`)
```bash
# One-command stack (Postgres + migrations + seed + API on :8000):
docker compose up --build          # run from repo root

# venv inner loop (SQLite fallback, faster on Windows):
cd backend
python -m venv .venv
.venv\Scripts\activate             # Windows
pip install -r requirements.txt
python manage.py migrate
python manage.py seed_demo         # demo accounts + mock data (idempotent)
python manage.py runserver         # http://localhost:8000

# Tests
python manage.py test              # all apps
python manage.py test clinical     # single app
python manage.py test clinical.tests.SomeTestCase.test_method  # single test
python manage.py check --deploy    # security checklist (DEBUG=False)
```

Backend URLs: API base `/api/`, health `/api/health/`, Swagger `/api/docs/`, admin `/admin/`.

**Auth in dev:** the SPA authenticates through Clerk, not passwords. `seed_demo` creates accounts (`admin@`, `doctor@`, `patient@`, `pharmacy@arogya.test`, plus `doctor2@`/`pharmacy2@` with **pending** verification to populate the admin queue). On first Clerk sign-in with a matching email, a seeded account's `clerk_id` is linked lazily and its role/verification are preserved. Mint the platform admin with `python manage.py set_role admin@arogya.test admin` — admin is CLI-only, never self-assignable. The seeded `Demo@1234` password only still works for the Django `/admin/` site and the **deprecated** simplejwt `/api/auth/login/` endpoint (left mounted but no longer authenticates API requests).

## Environment

- Frontend: `.env.local` with `VITE_CLERK_PUBLISHABLE_KEY` (required — Clerk sign-in). Optional `VITE_AGORA_APP_ID`, `VITE_API_URL`. No Gemini key on the frontend — AI goes through Django.
- Backend: `backend/.env` (see `backend/.env.example`). Everything has local defaults; `CLERK_ISSUER`/`CLERK_JWKS_URL` must match the same Clerk instance the frontend key belongs to (defaults point at the demo instance); `GROQ_API_KEY` set → real AI (primary, free key at console.groq.com/keys); else `GEMINI_API_KEY`; both empty → canned replies; Agora vars empty → token endpoint returns a stub.
- Deploy: `render.yaml` at repo root (Render blueprint, backend only — Docker web service + free Postgres).

## Architecture

### Frontend

- **No router.** `App.tsx` holds `user` + `activeView` state; renders a component per `View` enum value (`types.ts`) filtered by `user.role` (`UserRole` enum). New screen = new enum member + branch in App.tsx + sidebar entry.
- **Auth + API layer:** `index.tsx` wraps the app in Clerk's `<ClerkProvider>`. `components/auth/AuthContext.tsx` hydrates the Django profile from `GET /api/auth/me/` whenever Clerk reports signed-in; `ApiTokenBridge.tsx` registers Clerk's `getToken` with `services/api.ts` so `apiFetch` can attach the bearer. No tokens in `localStorage` — Clerk owns the session.
- **Auth gate (`App.tsx` `renderAuthed`):** signed-in users pass through, in order: loading (`/me/` hydrating) → **role choice** (a fresh Clerk user defaults to `patient`; `RolePicker` lets those who flagged provider intent switch, via `POST /api/auth/set-role/`) → **onboarding** carousel (once per identity, patient/doctor) → **provider verification gate** (a doctor/pharmacy whose `verificationStatus !== 'approved'` sees `PendingReview`/`RejectedReview`/`ProviderApply`, never the console — mirrors the server capability gate) → console. Changing this flow means editing `renderAuthed`, not adding a route.
- **Shell:** `components/shell/Sidebar.tsx` + `Topbar.tsx`; shared UI primitives (toast, initials) in `components/ui/primitives.tsx`, icons in `components/ui/Icons.tsx`.
- **Role portals:** doctor views at `components/` top level (`Dashboard`, `Patients`, `Consultations`, `Search`); patient in `components/patient/`; pharmacy in `components/pharmacy/`; **admin** verification queue/detail in `components/admin/`; provider onboarding in `components/auth/` + `components/onboarding/`; public marketing site in `components/public/`.
- **Video calling** is the most cross-cutting flow. Two layers, both Agora:
  - `services/agora.ts` — app ID, deterministic channel naming (`arogya-room-<doctorId>`, `arogya-ring-<userId>`), and the two token fetchers (`fetchRtcToken`, `fetchRtmToken`). The App Certificate is enforced on this project, so a null token is rejected — every join/login must carry a Django-signed token. The token is bound to the authenticated user's id, so `client.join()` must use the `uid` the backend returns, not a locally chosen one. Tokens are not renewed mid-call (RTC 1h, RTM 24h).
  - `services/signaling.ts` — call invite/accept/decline/cancel/end over Agora RTM v2, publishing JSON to the callee's ring channel. Degrades gracefully: if RTM login fails, sends become no-ops and calls still connect via the deterministic room channel — just no live "ringing" notification.
  - `App.tsx` owns the call lifecycle state (`callChannel`, `activeOutgoing`) and bridges signals to `NotificationContext` (bell notifications) and `VideoCall.tsx` (RTC join).
- **AI:** `MedChat.tsx` and `SymptomChecker.tsx` call Google GenAI directly from the browser; `RiskScreener.tsx` expects an ML prediction API.
- **i18n:** `data/translations.ts` — 13 languages (en, hi, bn, te, mr, ta, ur, gu, kn, or, ml, pa, as). Pattern: `const t = translations[language]; t.key`. New strings must be added to every language object.
- **Styling:** Tailwind via CDN in `index.html` (not a PostCSS build; only `VideoCall`/`VideoCallTest` still use its utilities), plus plain CSS files. `manualChunks` in `vite.config.ts` splits agora/three/leaflet/react vendors.
  - **Design system — "Frosted Care" (`styles/frosted.css`, spec in `design.md`).** Pearl-grey glass: a near-white canvas with two `.16`-opacity ambient orbs behind it, League Spartan for display type and Poppins for everything else, ink (`#1D1A28`) for primary actions, and hairlines instead of card borders. Three rules govern every screen: **glass is earned** (2–4 glass elements max), **one big thing** (one 40px greeting or one 64px numeral — never both competing), and **ink, not colour, for actions**. Load order is `command-deck.css` → `frosted.css` (from `index.tsx`), so frosted *re-skins* the older `.card`/`.panel`/`.btn`/`.chip`/`.status` vocabulary in place — most screens inherit the look without markup changes — and adds `.fr-*` primitives (`.fr-glass`, `.fr-glass-2`, `.fr-float`, `.fr-greet`, `.fr-metric`, `.fr-label`, `.fr-tile-*`, `.fr-chip-*`, `.fr-orb`, `.fr-pill`, `.fr-composer`, `.fr-bubble-*`, `.fr-safety`, `.fr-field`, `.fr-btn-ink`/`-ghost`) for screens built to the spec directly. New screens compose `.fr-*`; **never** introduce a colour, font, radius or effect that is not in `design.md`, and never a red panel — the alert accent `#D98C7F` is a 4px bar only.
  - `components/styles/roles.css` (doctor/pharmacy layout) ends with a Frosted override block; `styles/onboarding.css` and `styles/splash.css` are frosted. `components/public/public.css` is the **marketing site's** separate design language and is deliberately left alone — sign-in/sign-up borrow its `cd-*` classes, so their frosted treatment lives in `frosted.css` scoped under `.cd-login`.
  - The reference implementations are `components/PatientDashboard.tsx` (the "Patient Home" screen: greeting → search → primary object on glass → hairline metric block → service grid → secondary glass block → fixed assistant pill) and `components/patient/MedChat.tsx` (the "Care Assistant" chat: orb-led bubbles, glass suggestion card, floating composer). Copy their structure for new patient screens.

### Backend

- Apps: `core` (health endpoint, shared RBAC permission classes in `core/permissions.py`, **Clerk JWT auth** in `core/authentication.py`, and the abstract `VerifiableProvider` mixin + `VerificationStatus` in `core/models.py`), `accounts` (custom `User` — email + `role` + `clerk_id`, `AUTH_USER_MODEL = accounts.User`, `/auth/me/` + `/auth/set-role/`, `seed_demo` + `set_role` commands), `clinical` (Patient/Doctor/Consultation/HealthRecord + Medication/Allergy/LabResult; `Doctor` mixes in `VerifiableProvider`), `pharmacy` (`Pharmacy` provider profile also `VerifiableProvider`, InventoryItem with low-stock, Prescription queue with fill/reject), `providers` (provider self-service apply at `/api/providers/` + admin verification review at `/api/admin/verifications/` — approve/reject/suspend), `ai` (channel-agnostic `AIService` in `ai/services.py` — Gemini with canned fallback, designed so a future SMS webhook reuses the same service), `video` (CallInvite create/poll/accept/decline/end + Agora RTC token at `/api/video/token/` and RTM token at `/api/video/rtm-token/`, both signed for `request.user` — the client never names the identity).
- **Auth:** `ClerkJWTAuthentication` is the default DRF authenticator — it verifies the Clerk-issued bearer against Clerk's JWKS (cached ~1h, negative-cached against forged-`kid` floods), then maps the token `sub` to a local `User`, provisioning a `patient` lazily on first sight or linking a seeded account by `email_verified` email (never auto-linking staff/admin). `SessionAuthentication` stays for `/admin/` + browsable API. simplejwt endpoints are deprecated (see Commands).
- **API contract:** camelCase JSON globally via `djangorestframework-camel-case` renderer/parser — Django snake_case model fields surface as camelCase matching frontend `types.ts`. Verification status strings (`pending`/`approved`/`rejected`/`suspended`) are shared verbatim with the frontend. Keep this in mind when writing serializers/tests.
- **RBAC:** patients see only their own records; doctors see their patients (via consultations) + doctor directory; pharmacy sees only inventory/prescriptions; admin (`IsAdmin`) reviews provider applications. Clerk proves *who*; Django's `role` + `verificationStatus` decide *what they may do*. Enforced in `core/permissions.py` + per-view querysets.
- **Config:** 12-factor via django-environ/dj-database-url (`config/settings.py`). No `DATABASE_URL` → SQLite; docker compose/Render set Postgres. `CLERK_ISSUER`/`CLERK_JWKS_URL` configure auth. Production (DEBUG=False) refuses to boot on the dev SECRET_KEY. Uploaded credential docs (`credentials/`, `id_proofs/`) are served from `MEDIA_URL` only in DEBUG.
- **Known stubs** (search `TODO(user)`): SMS AI channel is designed-for but not built. (Agora token signing is done — `video/services.py` signs RTC + RTM with the App Certificate and only falls back to `{token: null, stub: true}` when no certificate is configured.)

## Conventions

- Functional React components only; props typed; shared types in `types.ts`.
- Components PascalCase, data/utilities camelCase, enums PascalCase.
- Tailwind classes inline in JSX; no CSS-in-JS or CSS modules.
- TypeScript strict — avoid `any` unless unavoidable.
- Secrets stay server-side on the backend (Gemini/Agora keys never reach the browser via Django); the frontend's direct Gemini usage is the legacy standalone path.
- `project-bolt-*/` and `temp/` directories are deleted scratch imports — ignore them.
