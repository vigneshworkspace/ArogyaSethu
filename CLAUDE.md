# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What This Is

Arogya Sethu — rural telehealth portfolio app. Two stacks in one repo:

- **Frontend** (repo root): React 19 + TypeScript + Vite SPA. Three role-based portals (doctor, patient, pharmacy), Agora video calls, Gemini-powered AI chat/symptom checker, 13-language i18n.
- **Backend** (`backend/`): Django 5 + DRF REST API. JWT auth with roles, RBAC'd clinical/pharmacy data, server-side AI engine, video call-invite flow. camelCase JSON end-to-end to match `types.ts`.

**Integration status (important):** the frontend mostly runs standalone on mock data (`data/mockData.ts`) with a hardcoded demo login (`doctor`/`doctor`, `patient`/`patient`, `pharmacy`/`pharmacy` in `components/Login.tsx`). Only `MedChat.tsx` and `RiskScreener.tsx` call an external API, and they point at `VITE_API_URL ?? http://localhost:8000/v1` with routes (`/chat/stream`, `/predict/{disease}`) that do **not** match the Django backend's actual routes (`/api/ai/chat/`, etc.). The Django backend is complete and tested but not yet wired into the SPA. Don't assume frontend data flows through Django.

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

Demo API credentials (from `seed_demo`): `doctor@arogya.test` / `patient@arogya.test` / `pharmacy@arogya.test`, all password `Demo@1234`. Login via `POST /api/auth/login/` → `{access, refresh, user}`, then `Authorization: Bearer <access>`.

## Environment

- Frontend: `.env.local` with `GEMINI_API_KEY` (injected as `process.env.GEMINI_API_KEY` via `vite.config.ts` define). Optional `VITE_AGORA_APP_ID`, `VITE_API_URL`.
- Backend: `backend/.env` (see `backend/.env.example`). Everything has local defaults; `GEMINI_API_KEY` empty → AI falls back to canned replies; Agora vars empty → token endpoint returns a stub.
- Deploy: `render.yaml` at repo root (Render blueprint, backend only — Docker web service + free Postgres).

## Architecture

### Frontend

- **No router.** `App.tsx` holds `user` + `activeView` state; renders a component per `View` enum value (`types.ts`) filtered by `user.role` (`UserRole` enum). New screen = new enum member + branch in App.tsx + sidebar entry.
- **Shell:** `components/shell/Sidebar.tsx` + `Topbar.tsx`; shared UI primitives (toast, initials) in `components/ui/primitives.tsx`, icons in `components/ui/Icons.tsx`.
- **Role portals:** doctor views at `components/` top level (`Dashboard`, `Patients`, `Consultations`, `Search`); patient in `components/patient/`; pharmacy in `components/pharmacy/`; public marketing site in `components/public/`.
- **Video calling** is the most cross-cutting flow. Two layers, both Agora:
  - `services/agora.ts` — app ID, deterministic channel naming (`arogya-room-<doctorId>`, `arogya-ring-<userId>`). Runs in Agora *test mode* (null token); real token minting is a known TODO.
  - `services/signaling.ts` — call invite/accept/decline/cancel/end over Agora RTM v2, publishing JSON to the callee's ring channel. Degrades gracefully: if RTM login fails, sends become no-ops and calls still connect via the deterministic room channel — just no live "ringing" notification.
  - `App.tsx` owns the call lifecycle state (`callChannel`, `activeOutgoing`) and bridges signals to `NotificationContext` (bell notifications) and `VideoCall.tsx` (RTC join).
- **AI:** `MedChat.tsx` and `SymptomChecker.tsx` call Google GenAI directly from the browser; `RiskScreener.tsx` expects an ML prediction API.
- **i18n:** `data/translations.ts` — 13 languages (en, hi, bn, te, mr, ta, ur, gu, kn, or, ml, pa, as). Pattern: `const t = translations[language]; t.key`. New strings must be added to every language object.
- **Styling:** Tailwind via CDN in `index.html` (not a PostCSS build), plus plain CSS files (`components/public/public.css`, `components/styles/roles.css`, `styles/command-deck.css`). `manualChunks` in `vite.config.ts` splits agora/genai/react vendors.

### Backend

- Apps: `core` (health endpoint + shared RBAC permission classes in `core/permissions.py`), `accounts` (custom `User` — email login + `role` field, `AUTH_USER_MODEL = accounts.User`, JWT endpoints, `seed_demo` command), `clinical` (Patient/Doctor/Consultation/HealthRecord + Medication/Allergy/LabResult), `pharmacy` (InventoryItem with low-stock, Prescription queue with fill/reject actions), `ai` (channel-agnostic `AIService` in `ai/services.py` — Gemini with canned fallback, designed so a future SMS webhook reuses the same service), `video` (CallInvite create/poll/accept/decline/end + Agora token endpoint).
- **API contract:** camelCase JSON globally via `djangorestframework-camel-case` renderer/parser — Django snake_case model fields surface as camelCase matching frontend `types.ts`. Keep this in mind when writing serializers/tests.
- **RBAC:** patients see only their own records; doctors see their patients (via consultations) + doctor directory; pharmacy sees only inventory/prescriptions. Enforced in `core/permissions.py` + per-view querysets.
- **Config:** 12-factor via django-environ/dj-database-url (`config/settings.py`). No `DATABASE_URL` → SQLite; docker compose/Render set Postgres. Production (DEBUG=False) refuses to boot on the dev SECRET_KEY.
- **Known stubs** (search `TODO(user)`): Agora token signing in `video/services.py` returns `{token: null, stub: true}`; SMS AI channel is designed-for but not built.

## Conventions

- Functional React components only; props typed; shared types in `types.ts`.
- Components PascalCase, data/utilities camelCase, enums PascalCase.
- Tailwind classes inline in JSX; no CSS-in-JS or CSS modules.
- TypeScript strict — avoid `any` unless unavoidable.
- Secrets stay server-side on the backend (Gemini/Agora keys never reach the browser via Django); the frontend's direct Gemini usage is the legacy standalone path.
- `project-bolt-*/` and `temp/` directories are deleted scratch imports — ignore them.
