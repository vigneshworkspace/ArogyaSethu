# Arogya Sethu — Django REST Backend

Rural telehealth backend for the Arogya Sethu React app: JWT auth with roles,
per-user clinical/pharmacy data, a channel-agnostic multilingual AI engine, and
video call-invite + Agora token endpoints. JSON is **camelCase** end-to-end to
match the frontend `types.ts` contract.

- **Framework:** Django 5 + Django REST Framework
- **Auth:** JWT (djangorestframework-simplejwt)
- **DB:** PostgreSQL (SQLite fallback for local venv)
- **Docs:** OpenAPI via drf-spectacular
- **Contract:** camelCase JSON (djangorestframework-camel-case)

---

## Quick start — Docker (one command)

From the repo root (where `docker-compose.yml` lives):

```bash
docker compose up --build
```

This starts PostgreSQL, runs migrations, seeds demo data, and serves the API.

- API base:      http://localhost:8000/api/
- Health:        http://localhost:8000/api/health/  → `{"status":"ok"}`
- Swagger UI:     http://localhost:8000/api/docs/
- ReDoc:          http://localhost:8000/api/redoc/
- OpenAPI schema: http://localhost:8000/api/schema/
- Django admin:   http://localhost:8000/admin/

---

## Quick start — venv fallback (fast inner loop, e.g. Windows)

```bash
cd backend
python -m venv .venv
# Windows:  .venv\Scripts\activate
# macOS/Linux:  source .venv/bin/activate
pip install -r requirements.txt

# No DATABASE_URL set -> uses local SQLite automatically.
python manage.py migrate
python manage.py seed_demo        # demo accounts + mock data
python manage.py runserver        # http://localhost:8000
```

Run tests:

```bash
python manage.py test
python manage.py check            # config sanity
python manage.py check --deploy   # security checklist (use DEBUG=False)
```

---

## Demo credentials

Created by `python manage.py seed_demo` (run automatically by docker compose).
Auth is Clerk-only (PRD D2) — the Django password below **no longer logs
into the API**; it only unlocks Django admin (`/admin/`) for convenience.
Sign in to the app itself with the Clerk demo password.

| Role     | Email                  | Django admin password | Clerk demo password |
|----------|------------------------|------------------------|----------------------|
| Doctor   | doctor@arogya.test     | `Demo@1234`             | `Demo@1234!clerk`    |
| Patient  | patient@arogya.test    | `Demo@1234`             | `Demo@1234!clerk`    |
| Pharmacy | pharmacy@arogya.test   | `Demo@1234`             | `Demo@1234!clerk`    |
| Admin    | admin@arogya.test      | `Demo@1234`             | `Demo@1234!clerk`    |

Sign in through Clerk (app or hosted sign-in) with the email + Clerk demo
password above, then send the Clerk session JWT as
`Authorization: Bearer <token>` — see `core/authentication.py::ClerkJWTAuthentication`.

Set `SEED_CLERK_ID_DOCTOR` / `_PATIENT` / `_PHARMACY` / `_ADMIN` in
`backend/.env` to each demo user's real Clerk id (`user_...`) so `seed_demo`
links `accounts.User.clerk_id` directly. Leaving them unset is fine — first
Clerk sign-in still auto-links the account by matching email.

---

## Clerk setup (manual, one-time)

Auth is Clerk-only (PRD D2) — see `core/authentication.py::ClerkJWTAuthentication`.
To stand up a working instance:

1. Create a Clerk application (free tier). Enable **email + password** and
   **Google** sign-in.
2. Create a JWT template named exactly **`backend`**, and add custom claims
   (Clerk's default template omits `email`/`name`/`metadata`):
   ```json
   { "email": "{{user.primary_email_address}}",
     "name": "{{user.full_name}}",
     "metadata": "{{user.public_metadata}}" }
   ```
3. Create 4 demo users with the **same emails as the seed accounts** below, so
   first sign-in auto-links by email:
   - `patient@arogya.test` → `publicMetadata = {"role": "patient"}`
   - `doctor@arogya.test` → `{"role": "doctor"}`
   - `pharmacy@arogya.test` → `{"role": "pharmacy"}`
   - `admin@arogya.test` → `{"role": "admin"}`
   Demo Clerk password: `Demo@1234!clerk` (record your own here if you change it).
4. Copy the Publishable key, Secret key, Issuer, and the 4 demo users' Clerk
   IDs (`user_...`) into `backend/.env` (see `CLERK_*` / `SEED_CLERK_ID_*` in
   `.env.example`) and into `app/.env` (`EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY`).
   `SEED_CLERK_ID_*` is optional — unset, first sign-in links by email instead.

Without these values, `ClerkJWTAuthentication` fails closed with 401
`"Clerk not configured."` rather than crashing.

---

## API overview

| Area      | Endpoints (under `/api/`) |
|-----------|---------------------------|
| Health    | `GET health/` |
| Auth      | `POST auth/register/`, `POST auth/login/`, `POST auth/refresh/`, `GET auth/me/` |
| Clinical  | `patients/`, `doctors/` (filter `?speciality=&city=&status=`, `?search=`), `consultations/`, `health-records/`, `medications/`, `allergies/`, `lab-results/` |
| Pharmacy  | `inventory/` (+ `inventory/low-stock/`), `prescriptions/` (+ `{id}/fill/`, `{id}/reject/`) |
| AI        | `POST ai/chat/`, `POST ai/symptoms/` (body: `{prompt|symptoms, language}`) |
| Video     | `video/calls/` (create), `video/calls/incoming/` (poll), `video/calls/{id}/accept|decline|end/`, `POST video/token/` |

### Role-based access (RBAC)
- **Patient** sees only their own patient record, consultations, and health records.
- **Doctor** sees their patients (via consultations) and the doctor directory; may edit the directory.
- **Pharmacy** manages inventory + the prescription queue; no patient/clinical access.

---

## Environment variables

See `backend/.env.example` for the full list. Key ones:

| Var | Purpose | Default |
|-----|---------|---------|
| `SECRET_KEY` | Django secret | dev placeholder |
| `DEBUG` | Debug mode | `True` (local) |
| `ALLOWED_HOSTS` | Comma list | localhost set |
| `DATABASE_URL` | DB connection | SQLite if unset |
| `CORS_ALLOWED_ORIGINS` | Frontend origins | `http://localhost:5173` |
| `GEMINI_API_KEY` | Google GenAI key for the AI engine | empty → canned fallback |
| `GEMINI_MODEL` | Model id | `gemini-1.5-flash` |
| `AGORA_APP_ID` / `AGORA_APP_CERTIFICATE` | Agora video creds | empty (stub) |
| `SEED_DEMO` | Seed demo data on container start | `0` (compose sets `1`) |

Secrets stay server-side — the Gemini and Agora keys never reach the browser.

---

## Deploy (Render free tier)

1. Push this repo to GitHub.
2. In Render: **New → Blueprint**, point at the repo. Render reads `render.yaml`
   at the repo root and provisions a free web service + free PostgreSQL.
3. `DATABASE_URL` is wired from the managed DB; `SECRET_KEY` is auto-generated;
   `DEBUG=False`. Set `GEMINI_API_KEY` and the Agora vars in the dashboard if
   you have them (all optional — the app runs without them).
4. `RENDER_EXTERNAL_HOSTNAME` is auto-trusted in `ALLOWED_HOSTS`/`CSRF`.
5. First deploy runs migrations and seeds demo data (`SEED_DEMO=1`).
6. Verify: `https://<app>.onrender.com/api/health/` and `/api/docs/`.

> Render's free Postgres expires ~90 days — fine for a portfolio. Re-provision
> and re-run the seed if it lapses.

---

## What's left as TODO

- **Agora token signing (STUB).** `video/services.py` `build_rtc_token()`
  returns a placeholder payload (`token: null`, `stub: true`). The endpoint,
  models, and invite flow are complete; only the actual signature is pending.
  To finish: add `agora-token-builder` to `requirements.txt`, set
  `AGORA_APP_ID` + `AGORA_APP_CERTIFICATE`, and replace the stub with
  `RtcTokenBuilder.buildTokenWithUid(...)`. Search for `TODO(user)`.
- **SMS AI channel (designed-for, not built).** `ai/services.py` `AIService` is
  channel-agnostic; the bottom of that file shows the worked example of how a
  future SMS webhook calls the same `AIService.chat(prompt, language)`.

## Project layout

```
backend/
  config/        # settings, urls, wsgi/asgi
  core/          # health endpoint + shared RBAC permissions
  accounts/      # custom User (email+role), JWT auth, seed_demo command
  clinical/      # Patient, Doctor, Consultation, Health Records (RBAC)
  pharmacy/      # InventoryItem (low-stock), Prescription queue
  ai/            # channel-agnostic AIService + /ai/chat, /ai/symptoms
  video/         # CallInvite flow + Agora token endpoint (stub)
  Dockerfile, entrypoint.sh, requirements.txt, .env.example
```
