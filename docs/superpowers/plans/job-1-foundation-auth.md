# Job 1 — Foundation & Auth: Expo scaffold, Clerk, role portals, Django Clerk JWT

**PRD:** `docs/superpowers/specs/2026-07-07-arogya-sethu-v3-prd.md` (single source of truth — §1 D1/D2, §3, §4, §5, §7, §11.1 subset, §11.3, §13, §18 Stage 1)
**Repo root:** `c:/Users/vicky/Desktop/portfolio projects/arogya-sethu---ai-health-assistant`
**Status:** Ready to implement

---

## 1. Objective & scope

### Delivers

1. **Expo React Native app scaffold** at `app/` — dev-client (NOT Expo Go), `expo-router`, TypeScript, the §3 `src/` folder structure, and the §13 `EXPO_PUBLIC_*` env plumbing.
2. **Clerk as the only auth system** (D2): `@clerk/clerk-expo` sign-in / sign-up, SecureStore-backed token cache, session cached for offline app opens.
3. **RoleGate** + **4 portal route groups** (`(patient)` `(doctor)` `(pharmacy)` `(admin)`) with placeholder screens for every route in the §7 skeleton, plus `settings.tsx` and `call/[channel].tsx`.
4. **Django Clerk JWT verification**: `core/authentication.py::ClerkJWTAuthentication` — JWKS fetch cached 1 h, refetch on unknown `kid`, RS256 + `iss`/`exp`/`nbf` checks with clock-skew leeway, auto-provision `User` by `clerk_id`, role sync (Clerk authoritative).
5. **simplejwt fully removed** — settings, `INSTALLED_APPS`, urls, views, serializers, requirements. `GET /api/auth/me/` kept (now returns `clerkId` too).
6. **Schema additions needed by this job only**: `accounts.User.clerk_id` + `admin` role choice; `clinical.Doctor.pincode`/`rating`; NEW `clinical.AvailabilitySlot`; NEW `pharmacy.Pharmacy`; `pharmacy.InventoryItem.pharmacy` FK.
7. **`seed_demo` v2** per §11.3: 3 pharmacies (2 in the demo patient's city; exactly one stocks the demo medicine), doctors get pincode + rating + 2 weeks of 30-min slots, demo users linkable by `clerk_id`, new admin demo account.
8. **docker-compose `gateway` placeholder service** (FastAPI, `GET /health` only) so the compose topology of §13 exists from day one.
9. **Stage-1 native-module spike**: `llama.rn` + `onnxruntime-react-native` + `react-native-webrtc` + `react-native-agora` all load in ONE dev-client build; exact version pinning is the deliverable (§19 risk mitigation).

### Explicitly OUT of scope (later jobs)

- Triage brain (L1/L2/L3), `redflags.v1.yaml`, urgency cards (Stage 2).
- Gateway real endpoints — `/v1/chat/stream`, `/voice`, `gateway/auth.py` Clerk dependency (Stages 2–3). Job 1 ships a placeholder gateway only.
- Doctor match/slots/appointments endpoints, Agora token minting (Stage 4). Job 1 creates the `AvailabilitySlot` **model** (seed needs it) but NO endpoints for it.
- Model manager, ONNX adapters, offline outbox, i18n port (Stage 5).
- Admin stats/role-management endpoint `POST /api/admin/users/{id}/role/` (§5.5 — Stage 6). The `(admin)` portal in Job 1 is placeholder screens only.
- `Appointment`, `TriageSession`, `XrayScreening`, `Sale`, `SaleItem` models and `Prescription`/`InventoryItem` fields not listed above (Stages 2/4/7).
- Any change to the web SPA (Stage 7/8 stretch). **Note:** removing simplejwt intentionally breaks the web SPA's mock/JWT login until Stage 7 — accepted by D1/D2 (see §8 Risks).

---

## 2. Dependencies

- **Upstream jobs:** none. Job 1 is the first job; Stage 1 gate (§18) blocks all later stages.
- **External prerequisites:** a Clerk account (free tier fine); Android SDK + a device or emulator for the dev-client build; Docker Desktop.
- **PRD contracts this job PRODUCES (frozen for later jobs):**
  - Auth header contract: `Authorization: Bearer <Clerk JWT from template "backend">` verified by `core.authentication.ClerkJWTAuthentication` (consumed by every later Django endpoint and, pattern-wise, by `gateway/auth.py` in Stage 2/3).
  - `request.user` is an `accounts.User` with `clerk_id` and role in `{patient, doctor, pharmacy, admin}`.
  - `GET /api/auth/me/` → `{id, name, email, role, clerkId, initials}` (camelCase per global renderer).
  - App route skeleton (§7) — later jobs fill screens in place, never move them.
  - `app/src/api/django.ts` typed client (later jobs add endpoint functions to it).
  - Pinned native-module versions in `app/package.json` (Stages 3, 4, 5 build on this exact combination).
  - Models: `AvailabilitySlot` (Stage 4 booking), `Pharmacy` + `InventoryItem.pharmacy` (Stage 4 prescribe + Stage 7 POS).
- **PRD contracts this job CONSUMES:** §5 auth spec, §7 route skeleton, §11.1 model definitions (subset), §11.3 seed spec, §13 env vars, §18 Stage-1 test gate.

---

## 3. Reuse map (PRD D11)

Every row marks a task where an existing package replaces custom code.

| Need | Existing library/package used instead of custom code | Custom code avoided | Task(s) |
|---|---|---|---|
| Auth UI, session lifecycle, token refresh | `@clerk/clerk-expo` (`ClerkProvider`, `useSignIn`, `useSignUp`, `useAuth`, `useUser`) | Entire custom auth stack (screens, refresh logic, session persistence) | 13 |
| Secure token cache | `@clerk/clerk-expo/token-cache` (backed by `expo-secure-store`) — if absent in the pinned version, a 10-line SecureStore adapter per Clerk docs | Custom keychain/keystore wrapper | 13 |
| JWKS fetch + 1 h in-memory cache + refetch on unknown `kid` | `PyJWT[crypto]` `jwt.PyJWKClient(cache_jwk_set=True, lifespan=3600)` — its `get_signing_key_from_jwt` retries a fresh fetch when the `kid` is not in the cached set | Hand-rolled JWKS HTTP client, cache, rotation logic | 4 |
| RS256 signature + `iss`/`exp`/`nbf` validation with leeway | `jwt.decode(..., algorithms=["RS256"], issuer=..., leeway=30)` (`PyJWT` + `cryptography`) | Custom crypto/claim validation | 4 |
| File-based routing + role route groups + redirects | `expo-router` (route groups, `<Redirect/>`) | Custom navigator / auth-flow state machine | 11, 14, 15 |
| Native-module Android config (WebRTC/Agora need manifest + gradle edits) | `@config-plugins/react-native-webrtc`, `react-native-agora`'s bundled Expo config plugin, `expo-build-properties` | Hand-editing `AndroidManifest.xml` / gradle after prebuild | 12 |
| 12-factor env in app | Expo built-in `EXPO_PUBLIC_*` env inlining | Custom config loader | 11 |
| 12-factor env in Django | `django-environ` (already in repo) | — | 3 |
| Gateway placeholder HTTP service | `fastapi` + `uvicorn[standard]` | — | 2 |
| Test JWT forging | `cryptography` keygen + `PyJWT` `jwt.encode` / `jwt.algorithms.RSAAlgorithm.to_jwk` | Custom token fixtures | 10 |

Rejected imports (D11 “never import a platform”): no `django-clerk`/third-party Clerk-Django bridge packages — they are unmaintained/opinionated; the auth class is ~80 lines on top of PyJWT, which IS the integration. No state library in the app (React Context suffices for Job 1).

---

## 4. Task breakdown

> Path convention: all paths below are relative to the repo root. The Expo project lives at `app/`; its expo-router routes therefore live under `app/app/`.
> Windows shell commands assume PowerShell from the repo root; the backend venv is `backend/.venv`.

---

### Task 1 — Clerk dashboard setup (manual, one-time) + secrets capture

**Files:**
- `backend/.env` (modify, untracked)
- `backend/.env.example` (create if missing, tracked)
- `app/.env.example` (created in Task 11; values recorded now)
- `backend/README.md` (modify — document demo users)

**Steps:**
1. Create Clerk application **"Arogya Sethu"**. Enable **email + password** and **Google** sign-in (§5.1).
2. Create JWT template named exactly **`backend`**. Keep default claims and ADD custom claims (the defaults do NOT include email/name/metadata — see Open questions #2):
   ```json
   {
     "email": "{{user.primary_email_address}}",
     "name": "{{user.full_name}}",
     "metadata": "{{user.public_metadata}}"
   }
   ```
3. Create 4 demo users **with the same emails as the Django seed accounts** (this makes auto-linking by email work — Task 4):
   - `patient@arogya.test` → `publicMetadata = {"role": "patient"}`
   - `doctor@arogya.test` → `{"role": "doctor"}`
   - `pharmacy@arogya.test` → `{"role": "pharmacy"}`
   - `admin@arogya.test` → `{"role": "admin"}`
   Set a known demo password (record in `backend/README.md`, e.g. `Demo@1234!clerk`).
4. Record from the Clerk dashboard: **Publishable key**, **Secret key**, **Issuer** (`https://<slug>.clerk.accounts.dev` for dev instances), **JWKS URL** (`<issuer>/.well-known/jwks.json`), and the 4 demo users' Clerk user IDs (`user_...`).
5. Write into `backend/.env`:
   ```
   CLERK_JWKS_URL=https://<slug>.clerk.accounts.dev/.well-known/jwks.json
   CLERK_ISSUER=https://<slug>.clerk.accounts.dev
   CLERK_SECRET_KEY=sk_test_...
   SEED_CLERK_ID_PATIENT=user_...
   SEED_CLERK_ID_DOCTOR=user_...
   SEED_CLERK_ID_PHARMACY=user_...
   SEED_CLERK_ID_ADMIN=user_...
   ```
   Mirror keys (with placeholder values) into `backend/.env.example`. Document the 4 demo users + their Clerk IDs in `backend/README.md` (§11.3 “values documented in README”).

**Verification:**
- In the Clerk dashboard, open a demo user → JWT template `backend` → generate a test token; paste into jwt.io: payload contains `sub`, `iss` matching `CLERK_ISSUER`, and `"metadata": {"role": "..."}`.
- `curl <CLERK_JWKS_URL>` returns a JSON document with a `keys` array containing at least one RS256 key.

**Edge cases:**
- Publishable/secret keys crossed between dev/prod Clerk instances → tokens fail `iss` check; verification step above catches it before any code runs.
- `public_metadata` claim missing from template → role claim missing at runtime; handled by patient-default (Task 4), but fix the template.

---

### Task 2 — Gateway placeholder service + docker-compose wiring

**Files:**
- `gateway/main.py` (create)
- `gateway/requirements.txt` (create)
- `gateway/Dockerfile` (create)
- `gateway/.env.example` (create)
- `docker-compose.yml` (modify)

**Steps:**
1. `gateway/requirements.txt`:
   ```
   fastapi==0.115.*
   uvicorn[standard]==0.34.*
   ```
   (The full §12 dependency set — `fastrtc`, `google-genai`, `PyJWT`, etc. — is added by Stages 2–3, not now.)
2. `gateway/main.py` — minimal placeholder honoring the §12 `/health` shape:
   ```python
   from fastapi import FastAPI

   app = FastAPI(title="Arogya Sethu AI Gateway", version="0.0.1-placeholder")

   @app.get("/health")
   def health():
       # Real slot statuses arrive with Stage 2/3; shape matches §12.
       return {
           "status": "placeholder",
           "slots": {"gemini": "missing-key", "stt": "not-installed",
                     "tts": "not-installed", "tree": "stub", "redflags": "none"},
       }
   ```
3. `gateway/Dockerfile`:
   ```dockerfile
   FROM python:3.11-slim
   WORKDIR /srv
   COPY requirements.txt .
   RUN pip install --no-cache-dir -r requirements.txt
   COPY . .
   EXPOSE 8001
   CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8001"]
   ```
4. `gateway/.env.example` with the §13 gateway vars (documented now, consumed later): `CLERK_JWKS_URL=`, `CLERK_ISSUER=`, `GEMINI_API_KEY=`, `GEMINI_MODEL=gemini-2.0-flash`, `DJANGO_URL=http://web:8000`, `TREE_MODEL_PATH=`.
5. `docker-compose.yml` — add service (per §13 “db + web + gateway”):
   ```yaml
   gateway:
     build:
       context: ./gateway
       dockerfile: Dockerfile
     depends_on:
       - web
     environment:
       CLERK_JWKS_URL: ${CLERK_JWKS_URL:-}
       CLERK_ISSUER: ${CLERK_ISSUER:-}
       GEMINI_API_KEY: ${GEMINI_API_KEY:-}
       GEMINI_MODEL: gemini-2.0-flash
       DJANGO_URL: http://web:8000
     ports:
       - "8001:8001"
   ```
6. While editing compose, also update the `web` service for this job: add `CLERK_JWKS_URL: ${CLERK_JWKS_URL:-}`, `CLERK_ISSUER: ${CLERK_ISSUER:-}`, `CLERK_SECRET_KEY: ${CLERK_SECRET_KEY:-}`, the 4 `SEED_CLERK_ID_*` passthroughs, and append `10.0.2.2` to `ALLOWED_HOSTS` (Android emulator reaches the host via `10.0.2.2` — §13 default `EXPO_PUBLIC_DJANGO_URL`). Delete the stale `# Agora token signing is a STUB` comment lines (Agora env stays, real minting is Stage 4).

**Verification:**
- `docker compose up --build gateway` then `curl http://localhost:8001/health` → HTTP 200 with `"status": "placeholder"`.
- `docker compose config` exits 0 (valid YAML, env interpolation resolves).

**Edge cases:**
- `CLERK_*` env unset on the host → compose still boots (defaults to empty via `${VAR:-}`); Django auth then 401s everything until set — acceptable for a fresh clone, documented in README.
- Port 8001 already bound locally → compose fails loudly; no silent remap.

---

### Task 3 — Django settings: Clerk env vars, auth-class swap, simplejwt removal from settings

**Files:**
- `backend/config/settings.py` (modify)

**Steps:**
1. Add under "Third-party integrations":
   ```python
   # Clerk — the ONLY auth system (PRD D2).
   CLERK_JWKS_URL = env("CLERK_JWKS_URL", default="")
   CLERK_ISSUER = env("CLERK_ISSUER", default="")
   CLERK_SECRET_KEY = env("CLERK_SECRET_KEY", default="")
   # Accepted clock skew (seconds) for exp/nbf/iat validation.
   CLERK_JWT_LEEWAY = env.int("CLERK_JWT_LEEWAY", default=30)
   ```
2. Remove `"rest_framework_simplejwt"` from `THIRD_PARTY_APPS`.
3. Replace `REST_FRAMEWORK["DEFAULT_AUTHENTICATION_CLASSES"]` with exactly one class (§5.3 “the only class”):
   ```python
   "DEFAULT_AUTHENTICATION_CLASSES": (
       "core.authentication.ClerkJWTAuthentication",
   ),
   ```
   (Dropping `SessionAuthentication` is intended: the Django admin at `/admin/` uses its own middleware-based auth and is unaffected; the DRF browsable API and Swagger become token-only.)
4. Delete the entire `SIMPLE_JWT = {...}` block and the now-unused `from datetime import timedelta` import (§13: “Removed: simplejwt lifetimes”).

**Verification:**
- `cd backend; .\.venv\Scripts\python.exe manage.py check` → “System check identified no issues” (run AFTER Task 4/5 exist; until then this task is verified together with them — see Task 5 verification).
- `Select-String -Path backend/config/settings.py -Pattern "simplejwt|SIMPLE_JWT"` → no matches.

**Edge cases:**
- `CLERK_JWKS_URL`/`CLERK_ISSUER` empty → `ClerkJWTAuthentication` must fail closed with 401 `"Clerk not configured"` (implemented in Task 4), never crash at import time.
- Boot with `DEBUG=False` unaffected (no new required-at-boot settings).

---

### Task 4 — `ClerkJWTAuthentication` (JWKS cache, unknown-kid refetch, claims checks, auto-provision, role sync)

**Files:**
- `backend/core/authentication.py` (create)
- `backend/requirements.txt` (modify — add deps here; removal of simplejwt happens in Task 5)

**Steps:**
1. Add to `backend/requirements.txt`:
   ```
   # Clerk JWT verification (RS256 via JWKS)
   PyJWT[crypto]==2.10.1
   ```
   (`PyJWT[crypto]` pulls `cryptography`; §5.3 “New deps: PyJWT[crypto]==2.*, cryptography”.) Install: `cd backend; .\.venv\Scripts\pip.exe install -r requirements.txt`.
2. Implement `backend/core/authentication.py`:
   ```python
   """Clerk JWT authentication — the only auth mechanism (PRD D2, §5.3)."""
   import jwt
   from django.conf import settings
   from django.contrib.auth import get_user_model
   from jwt import PyJWKClient, PyJWKClientError
   from rest_framework import authentication, exceptions

   _jwks_client = None  # module-level singleton: PyJWKClient caches the JWK set

   def get_jwks_client() -> PyJWKClient:
       global _jwks_client
       if _jwks_client is None:
           _jwks_client = PyJWKClient(
               settings.CLERK_JWKS_URL,
               cache_jwk_set=True,
               lifespan=3600,   # §5.3: cache 1 h in memory
           )
       return _jwks_client

   class ClerkJWTAuthentication(authentication.BaseAuthentication):
       www_authenticate_realm = "api"

       def authenticate(self, request):
           header = authentication.get_authorization_header(request).split()
           if not header or header[0].lower() != b"bearer":
               return None                     # no credentials -> 401 via permission
           if len(header) != 2:
               raise exceptions.AuthenticationFailed("Malformed Authorization header.")
           if not settings.CLERK_JWKS_URL or not settings.CLERK_ISSUER:
               raise exceptions.AuthenticationFailed("Clerk not configured.")
           token = header[1].decode()

           try:
               # PyJWKClient refetches the JWKS when the kid is absent from
               # the cached set (unknown-kid rotation, §5.3 step 2).
               signing_key = get_jwks_client().get_signing_key_from_jwt(token)
           except PyJWKClientError:
               raise exceptions.AuthenticationFailed("Unknown signing key.")
           except Exception:
               raise exceptions.AuthenticationFailed("Unable to fetch JWKS.")

           try:
               payload = jwt.decode(
                   token,
                   signing_key.key,
                   algorithms=["RS256"],
                   issuer=settings.CLERK_ISSUER,
                   leeway=settings.CLERK_JWT_LEEWAY,   # clock skew: exp AND nbf
                   options={"require": ["exp", "iat", "sub"], "verify_aud": False},
               )
           except jwt.ExpiredSignatureError:
               raise exceptions.AuthenticationFailed("Token expired.")
           except jwt.ImmatureSignatureError:
               raise exceptions.AuthenticationFailed("Token not yet valid.")
           except jwt.InvalidIssuerError:
               raise exceptions.AuthenticationFailed("Invalid issuer.")
           except jwt.InvalidTokenError:
               raise exceptions.AuthenticationFailed("Invalid token.")

           user = self._get_or_provision_user(payload)
           if not user.is_active:
               raise exceptions.AuthenticationFailed("User inactive or deleted.")
           return (user, payload)

       def authenticate_header(self, request):
           return f'Bearer realm="{self.www_authenticate_realm}"'

       @staticmethod
       def _get_or_provision_user(payload):
           User = get_user_model()
           sub = payload["sub"]
           metadata = payload.get("metadata") or {}
           role = metadata.get("role") or "patient"          # missing role -> patient
           valid_roles = {c[0] for c in User._meta.get_field("role").choices}
           if role not in valid_roles:
               role = "patient"                              # unknown role -> patient
           email = payload.get("email") or f"{sub}@clerk.local"
           name = payload.get("name") or email.split("@")[0]

           user = User.objects.filter(clerk_id=sub).first()
           if user is None:
               # Link pre-seeded demo users by email instead of colliding on
               # the unique email constraint (see plan Open questions #3).
               user = User.objects.filter(email__iexact=email).first()
               if user is not None:
                   user.clerk_id = sub
                   user.save(update_fields=["clerk_id"])
               else:
                   user = User.objects.create(
                       clerk_id=sub, email=email, name=name, role=role)
                   user.set_unusable_password()
                   user.save(update_fields=["password"])
           if user.role != role:                             # §5.3: Clerk authoritative
               user.role = role
               user.save(update_fields=["role"])
           return user
   ```
3. Notes locked by this task:
   - `nbf` is verified automatically by PyJWT **when present**, with the same `leeway` (Clerk includes `nbf` in template tokens). `exp`/`iat`/`sub` are required claims.
   - No custom JWKS cache is written — `PyJWKClient` is the cache (reuse map row).
   - JWKS network failure → fail closed 401 (never 500, never bypass).

**Verification:**
- `cd backend; .\.venv\Scripts\python.exe manage.py check` → no issues.
- Full behavioral verification is Task 10's test suite (`manage.py test core`). Quick smoke after Task 5: `curl -H "Authorization: Bearer <token from Task 1 verification>" http://localhost:8000/api/auth/me/` → 200 with the demo user JSON; same call with no header → 401.

**Edge cases (this task must handle):**
- **Expired token** → 401 `"Token expired."`
- **Wrong issuer** → 401 `"Invalid issuer."`
- **Unknown `kid`** → PyJWKClient refetches JWKS once; key found → auth proceeds; still unknown → 401 `"Unknown signing key."`
- **Missing role claim / missing `metadata`** → role defaults to `patient`.
- **Unknown role string** (e.g. `"superuser"`) → defaults to `patient`.
- **Clock skew**: `exp`/`nbf`/`iat` tolerate ±30 s (`CLERK_JWT_LEEWAY`); `nbf` 10 s in the future authenticates, 5 min in the future 401s.
- **User deleted in Clerk but present locally**: Clerk stops issuing tokens (template tokens live ~60 s), so requests fail with `"Token expired."`/no token within a minute; the local row remains inert (no cleanup in v3 — see Edge-case catalog).
- **Email collision on auto-provision** (seeded demo user, no `clerk_id` yet) → linked by email, `clerk_id` attached; no `IntegrityError`.
- **Role changed in Clerk mid-session** → next authenticated request syncs the local role.
- **No Authorization header** → `authenticate` returns `None` → DRF 401 (with `WWW-Authenticate: Bearer` via `authenticate_header`).
- **Malformed header / garbage token / wrong signature** → 401 with specific messages, never 500.
- **Inactive local user** → 401.
- **`CLERK_*` env unset** → 401 `"Clerk not configured."`, no crash.

---

### Task 5 — Remove simplejwt endpoints/serializers; keep `GET /api/auth/me/` (+ `clerkId`)

**Files:**
- `backend/accounts/views.py` (modify)
- `backend/accounts/urls.py` (modify)
- `backend/accounts/serializers.py` (modify)
- `backend/requirements.txt` (modify)

**Steps:**
1. `backend/accounts/views.py`: delete `RegisterView` and `LoginView` and the `rest_framework_simplejwt` / `RegisterSerializer` / `EmailTokenObtainPairSerializer` imports. Keep `MeView` unchanged (default auth class now authenticates it).
2. `backend/accounts/urls.py`: reduce to
   ```python
   from django.urls import path
   from .views import MeView

   # Mounted under /api/auth/ in config/urls.py. Clerk owns login/register/refresh (PRD D2).
   urlpatterns = [
       path("me/", MeView.as_view(), name="auth-me"),
   ]
   ```
   (§11.2 “Deleted: POST auth/login/, auth/register/, auth/refresh/”.)
3. `backend/accounts/serializers.py`: delete `RegisterSerializer` and `EmailTokenObtainPairSerializer` (and the simplejwt import). Extend `UserSerializer`:
   ```python
   class UserSerializer(serializers.ModelSerializer):
       class Meta:
           model = User
           fields = ["id", "name", "email", "role", "clerk_id", "initials"]
           read_only_fields = ["id", "clerk_id", "initials"]
   ```
   The global camelCase renderer emits `clerk_id` as `clerkId` (§11.2 `GET auth/me/` shape). *(Requires Task 6's migration — do Tasks 5 and 6 together.)*
4. `backend/requirements.txt`: delete the `djangorestframework-simplejwt==5.3.1` line and its comment block. Then `pip uninstall djangorestframework-simplejwt -y` in the venv (or rebuild the Docker image).

**Verification:**
- `Select-String -Path backend -Pattern "simplejwt" -Recurse -Exclude *.pyc | Where-Object Path -notmatch ".venv"` → zero matches under `backend/` project code.
- `cd backend; .\.venv\Scripts\python.exe manage.py check` → no issues (proves Tasks 3–5 leave no dangling imports).
- `curl -X POST http://localhost:8000/api/auth/login/` → 404. Same for `register/` and `refresh/`.
- `curl -H "Authorization: Bearer <valid token>" http://localhost:8000/api/auth/me/` → 200, body includes `"clerkId"`.

**Edge cases:**
- OpenAPI schema still generates: `python manage.py spectacular --file schema-check.yaml` exits 0 (no references to deleted serializers); delete the temp file after.
- Django admin login at `/admin/` still works (session middleware auth, untouched by DRF changes).

---

### Task 6 — Accounts migration: `clerk_id` + `admin` role; `IsAdminRole` permission

**Files:**
- `backend/accounts/models.py` (modify)
- `backend/accounts/migrations/00XX_user_clerk_id_admin_role.py` (generated)
- `backend/core/permissions.py` (modify)

**Steps:**
1. `backend/accounts/models.py`:
   - Add to `UserRole`: `ADMIN = "admin", "Admin"` (§11.1 `ROLE_CHOICES += [("admin", "Admin")]`).
   - Add to `User`: `clerk_id = models.CharField(max_length=64, unique=True, null=True, blank=True)` (§11.1; `blank=True` added so Django admin forms accept empty).
2. `cd backend; .\.venv\Scripts\python.exe manage.py makemigrations accounts` → single migration adding the field + altering role choices.
3. `backend/core/permissions.py`: append, following the existing class style:
   ```python
   class IsAdminRole(BasePermission):
       """Platform admin (accounts.User.role == 'admin') — NOT Django is_staff."""
       message = "Only admin accounts may access this resource."

       def has_permission(self, request, view):
           return bool(
               request.user
               and request.user.is_authenticated
               and request.user.role == "admin"
           )
   ```
   Also update the module docstring roles list to `doctor / patient / pharmacy / admin`. (No endpoint uses it yet; Stage 6 consumes it. Named `IsAdminRole` to avoid clashing with DRF's `IsAdminUser`.)

**Verification:**
- `.\.venv\Scripts\python.exe manage.py migrate` → applies cleanly on both a fresh SQLite DB and the compose Postgres.
- `.\.venv\Scripts\python.exe manage.py makemigrations --check --dry-run` → “No changes detected” (model state fully captured).
- `python manage.py shell -c "from accounts.models import UserRole; print(UserRole.ADMIN)"` → `admin`.

**Edge cases:**
- Two users with NULL `clerk_id` — allowed (`unique=True, null=True` permits multiple NULLs on Postgres and SQLite).
- Existing rows (seeded users) migrate with `clerk_id=NULL` and keep working.

---

### Task 7 — Clinical migration: `Doctor.pincode`/`rating` (+ `user` on_delete align) and NEW `AvailabilitySlot`

**Files:**
- `backend/clinical/models.py` (modify)
- `backend/clinical/migrations/00XX_doctor_pincode_rating_availabilityslot.py` (generated)

**Steps:**
1. `Doctor` additions (§11.1):
   ```python
   pincode = models.CharField(max_length=10, blank=True)
   rating = models.DecimalField(max_digits=2, decimal_places=1, default=4.0)
   ```
2. Align the EXISTING `Doctor.user` field with the PRD (PRD says `on_delete=SET_NULL`; repo currently has `CASCADE` — see Open questions #1): change to `on_delete=models.SET_NULL` keeping `null=True, blank=True, related_name="doctor_profile"`.
3. Add NEW model (§11.1, needed by seed v2 now, endpoints in Stage 4):
   ```python
   class SlotStatus(models.TextChoices):
       FREE = "free", "Free"
       BOOKED = "booked", "Booked"

   class AvailabilitySlot(models.Model):
       doctor = models.ForeignKey(Doctor, on_delete=models.CASCADE, related_name="slots")
       date = models.DateField()
       start_time = models.TimeField()
       end_time = models.TimeField()
       status = models.CharField(max_length=10, choices=SlotStatus.choices, default=SlotStatus.FREE)

       class Meta:
           unique_together = ("doctor", "date", "start_time")
           ordering = ["date", "start_time"]

       def __str__(self):
           return f"{self.doctor.name} {self.date} {self.start_time} ({self.status})"
   ```
4. `python manage.py makemigrations clinical`.

**Verification:**
- `python manage.py migrate` clean on fresh DB and on an existing seeded DB.
- `python manage.py makemigrations --check --dry-run` → no changes.
- Shell: create two slots with the same `(doctor, date, start_time)` → second raises `IntegrityError` (unique_together enforced).

**Edge cases:**
- Existing doctors get `pincode=""`, `rating=4.0` defaults — no data migration needed.
- Deleting a demo `User` linked to a Doctor now leaves the directory entry (`SET_NULL`) instead of cascading it away.

---

### Task 8 — Pharmacy migration: NEW `Pharmacy` model + `InventoryItem.pharmacy` FK

**Files:**
- `backend/pharmacy/models.py` (modify)
- `backend/pharmacy/migrations/00XX_pharmacy_inventory_fk.py` (generated)

**Steps:**
1. Add (§11.1):
   ```python
   class Pharmacy(models.Model):
       name = models.CharField(max_length=150)
       city = models.CharField(max_length=120)
       pincode = models.CharField(max_length=10, blank=True)
       user = models.OneToOneField(
           settings.AUTH_USER_MODEL, on_delete=models.SET_NULL,
           null=True, blank=True, related_name="pharmacy_profile")

       class Meta:
           ordering = ["name"]
           verbose_name_plural = "pharmacies"

       def __str__(self):
           return f"{self.name} ({self.city})"
   ```
2. Add to `InventoryItem`:
   ```python
   pharmacy = models.ForeignKey(
       Pharmacy, on_delete=models.CASCADE, related_name="inventory",
       null=True, blank=True)   # null tolerated for pre-v2 rows; seed assigns all
   ```
   (`gst_percent` and the `Prescription` FK changes are Stage 7/4 scope — NOT here.)
3. `python manage.py makemigrations pharmacy`.

**Verification:**
- `python manage.py migrate` clean on fresh + existing DBs.
- `python manage.py makemigrations --check --dry-run` → no changes.

**Edge cases:**
- Pre-existing inventory rows survive with `pharmacy=NULL` until `seed_demo` v2 assigns them (Task 9).
- Deleting a pharmacy cascades its inventory (intended: inventory is meaningless without its pharmacy); the linked login `User` survives (`SET_NULL` is on `Pharmacy.user`, not the reverse).

---

### Task 9 — `seed_demo` v2 (§11.3)

**Files:**
- `backend/accounts/management/commands/seed_demo.py` (modify)
- `backend/README.md` (modify)

**Steps:**
1. **Demo accounts:** add `{"email": "admin@arogya.test", "name": "Arogya Admin", "role": "admin"}` to `DEMO_ACCOUNTS`. Attach `clerk_id` from env: read `SEED_CLERK_ID_<ROLE>` via `os.environ.get`, set `user.clerk_id` when non-empty (skip when empty — the email-link fallback in Task 4 covers first sign-in anyway). Keep `set_password` for Django-admin convenience but update the header docstring: **passwords no longer log into the API — Clerk owns auth**.
2. **Demo patient city:** change John Doe's (`MRN001`) `location` to `"Metropolis"` so the §11.3 “2 pharmacies same city as demo patient” requirement lines up with the seeded doctors (see Open questions #4).
3. **Pharmacies (3):**
   | name | city | pincode | user link |
   |---|---|---|---|
   | Central Pharmacy | Metropolis | 500001 | `accounts["pharmacy"]` |
   | HealthPlus Pharmacy | Metropolis | 500002 | — |
   | Bayview Chemists | Bayview | 500101 | — |
   Use `update_or_create(name=..., defaults={city, pincode, user})`.
4. **Inventory per pharmacy with overlap; exactly ONE stocks the demo medicine** (`Amoxicillin 500mg`, the medicine in the seeded prescription):
   - Central Pharmacy: ALL 30 existing `INVENTORY` items (including Amoxicillin 500mg, qty 45).
   - HealthPlus: items at even indexes of `INVENTORY` **excluding** `Amoxicillin 500mg` (~14 items, overlapping Central).
   - Bayview: first 10 items **excluding** `Amoxicillin 500mg`.
   - Keying: `update_or_create(pharmacy=..., name=..., brand=..., defaults={...})` — the old `(name, brand)` key must gain `pharmacy` or reruns collapse pharmacies together.
   - Data repair: any legacy `InventoryItem` with `pharmacy=NULL` is assigned to Central Pharmacy (`InventoryItem.objects.filter(pharmacy__isnull=True).update(pharmacy=central)`).
5. **Doctors — pincode + rating:** extend each dict in `DOCTORS` with `pincode` (Metropolis doctors `500001`, Central City `500201`, Northtown `500301`, Bayview `500101`) and `rating` (spread 3.9–4.9, e.g. Chen 4.8, Ramirez 4.5, Patel 4.9, Rodriguez 4.2, Harris 4.4, Lee 4.1, Martinez 4.7, Carter (demo) 4.6, one at 3.9). Pass through in `update_or_create` defaults.
6. **Doctor slots — 2 weeks, 9:00–17:00, 30-min:** for every doctor (including Dr. Emily Carter):
   ```python
   from datetime import date, time, timedelta
   slots = []
   for day in range(14):
       d = date.today() + timedelta(days=day)
       for half_hour in range(16):                      # 9:00 .. 16:30 starts
           start = time(9 + half_hour // 2, 30 * (half_hour % 2))
           end_minutes = (9 * 60) + (half_hour + 1) * 30
           end = time(end_minutes // 60, end_minutes % 60)
           slots.append(AvailabilitySlot(doctor=doc, date=d,
                                         start_time=start, end_time=end))
   AvailabilitySlot.objects.bulk_create(slots, ignore_conflicts=True)  # idempotent
   ```
   (8 doctors + demo doctor ⇒ ~2,016 rows; `ignore_conflicts` + `unique_together` makes reruns safe.)
7. **README:** document the 4 demo emails, the Clerk demo password, the `SEED_CLERK_ID_*` env vars, and the note that first Clerk sign-in auto-links by email when the env vars are unset.

**Verification:**
- `cd backend; .\.venv\Scripts\python.exe manage.py seed_demo` twice in a row → second run completes without errors and without duplicating rows:
  ```
  python manage.py shell -c "from pharmacy.models import Pharmacy, InventoryItem; from clinical.models import AvailabilitySlot; print(Pharmacy.objects.count(), InventoryItem.objects.filter(name='Amoxicillin 500mg', quantity__gt=0).count(), AvailabilitySlot.objects.count())"
  ```
  → `3 1 <N>` where N is identical after both runs.
- `python manage.py shell -c "from django.contrib.auth import get_user_model; U=get_user_model(); print(U.objects.filter(role='admin').count())"` → `1`.

**Edge cases:**
- Rerun on a later date → new day slots appended, past slots retained (acceptable: `ignore_conflicts` keeps it idempotent per `(doctor, date, start_time)`).
- `SEED_CLERK_ID_*` unset → `clerk_id` stays NULL; sign-in links by email (Task 4).
- `SEED_CLERK_ID_*` pointing at an id already attached to a different row → `IntegrityError`; wrap the assignment in try/except and print a warning rather than aborting the whole seed.
- Legacy NULL-pharmacy inventory adopted by Central so `GET pharmacies/stock/` (Stage 4) never sees orphans.

---

### Task 10 — Django auth + seed test suite (Stage-1 test gate, §18)

**Files:**
- `backend/core/tests/__init__.py` (create; if a legacy `backend/core/tests.py` exists, delete it first — a module and package cannot coexist)
- `backend/core/tests/test_clerk_auth.py` (create)
- `backend/accounts/tests/__init__.py`, `backend/accounts/tests/test_seed_demo.py` (create; same tests.py caveat)

**Steps:**
1. Test harness (top of `test_clerk_auth.py`):
   - Generate an RSA keypair once per module with `cryptography` (`rsa.generate_private_key(65537, 2048)`).
   - Build a JWKS dict: `{"keys": [json.loads(jwt.algorithms.RSAAlgorithm.to_jwk(public_key)) | {"kid": "test-kid-1", "alg": "RS256", "use": "sig"}]}`.
   - Patch network + cache: `unittest.mock.patch("jwt.PyJWKClient.fetch_data", return_value=JWKS)` and reset `core.authentication._jwks_client = None` in `setUp` so each test controls the cache. Use `override_settings(CLERK_JWKS_URL="https://test.clerk/jwks.json", CLERK_ISSUER="https://test.clerk", CLERK_JWT_LEEWAY=30)`.
   - `make_token(**overrides)` helper: signs `{"sub": "user_abc", "iss": <issuer>, "iat": now, "exp": now+60, "nbf": now, "email": "patient@arogya.test", "name": "John Doe", "metadata": {"role": "patient"}}` with `headers={"kid": "test-kid-1"}`, RS256.
   - All requests exercise the real stack via `APIClient` against `GET /api/auth/me/`.
2. Tests (each listed in §6 Test plan): valid token, expired, wrong iss, unknown kid (both rotation-success and rotation-fail variants asserting `fetch_data` call count == 2), nbf skew inside/outside leeway, missing role → patient, unknown role → patient, auto-provision, email-link, role sync, no header, malformed header, bad signature (token signed with a different key), inactive user, simplejwt endpoints gone, JWKS fetch raising → 401.
3. Seed tests in `test_seed_demo.py` call `call_command("seed_demo")` (twice for idempotency) and assert the Task 9 verification facts.

**Verification:**
- `cd backend; .\.venv\Scripts\python.exe manage.py test core accounts -v 2` → all tests pass, 0 failures/errors. This command is the Stage-1 automated gate (§18 row 1: “Django tests: ClerkJWTAuthentication (valid/expired/bad-iss/unknown-kid), auto-provisioning, role update”).

**Edge cases:** the suite IS the edge-case coverage — see §6 for the full enumerated list; every §5.3 behavior and every job-spec edge case (expired / wrong issuer / unknown kid / missing role / clock skew) has a named test.

---

### Task 11 — Expo dev-client scaffold (`app/`, expo-router, TypeScript, env)

**Files:**
- `app/` (create — new Expo project): `app/package.json`, `app/app.json`, `app/tsconfig.json`, `app/babel.config.js`/`metro.config.js` (as generated)
- `app/app/_layout.tsx`, `app/app/index.tsx` (entry; fleshed out in Task 14)
- `app/src/{api,auth,triage,models,voice,video,sync,components,i18n}/` — create each with a `.gitkeep` (or first real file) so the §3 tree exists
- `app/src/config/env.ts` (create)
- `app/.env`, `app/.env.example` (create; `.env` git-ignored)
- `.gitignore` (modify — add `app/.env`, `app/android/`, `app/ios/`)

**Steps:**
1. From repo root: `npx create-expo-app@latest app` (default template = expo-router + TypeScript on current SDKs; require **SDK ≥ 52** per §7). If the generator asks, name it `arogya-sethu`.
2. `cd app; npx expo install expo-dev-client expo-secure-store expo-network` (further §7 deps — `expo-av`, `expo-image-picker`, `expo-file-system`, `expo-sqlite`, `js-yaml` — arrive with their owning jobs; installing now is optional but versions must then be pinned in Task 12).
3. `app/app.json`: set `"name": "Arogya Sethu"`, `"slug": "arogya-sethu"`, `"scheme": "arogyasethu"` (required for Clerk OAuth redirects), `"android": {"package": "com.arogyasethu.app"}`.
4. `app/src/config/env.ts` — single typed access point for §13 vars:
   ```ts
   export const ENV = {
     CLERK_PUBLISHABLE_KEY: process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY ?? '',
     DJANGO_URL: process.env.EXPO_PUBLIC_DJANGO_URL ?? 'http://10.0.2.2:8000',
     GATEWAY_URL: process.env.EXPO_PUBLIC_GATEWAY_URL ?? 'http://10.0.2.2:8001',
     MODELS_BASE_URL: process.env.EXPO_PUBLIC_MODELS_BASE_URL ?? '',
     AGORA_APP_ID: process.env.EXPO_PUBLIC_AGORA_APP_ID ?? '',
     EMERGENCY_NUMBER: process.env.EXPO_PUBLIC_EMERGENCY_NUMBER ?? '112',
   } as const;
   ```
5. `app/.env.example` lists all six `EXPO_PUBLIC_*` keys with the §13 defaults; copy to `app/.env` and fill `EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY` from Task 1.
6. Create the `src/` subfolders per §3 (empty besides `.gitkeep` where no Job-1 file lands: `triage/`, `models/`, `voice/`, `video/`, `sync/`, `i18n/`).

**Verification:**
- `cd app; npx tsc --noEmit` → exits 0.
- `npx expo start` boots Metro without errors (full native verification happens in Task 12; Expo Go is NOT a supported runtime for this project — dev-client only).
- `Get-ChildItem app/src` shows all nine §3 folders.

**Edge cases:**
- `EXPO_PUBLIC_*` values are inlined at bundle time — changing `.env` requires restarting Metro with cache clear (`npx expo start -c`); document this in `app/README.md`.
- Emulator vs physical device: `10.0.2.2` only resolves on the Android emulator; a physical device needs the host LAN IP in `app/.env`. Document both.

---

### Task 12 — Stage-1 native-module spike + version pinning (llama.rn, onnxruntime-react-native, react-native-webrtc, react-native-agora)

**Files:**
- `app/package.json` (modify — exact pins, no `^`/`~`, for the four native modules and their config plugins)
- `app/app.json` (modify — plugins array)
- `app/app/dev-spike.tsx` (create — spike screen, kept in-tree as a permanent canary)
- `app/README.md` (create/modify — “Pinned native stack” table + rationale)

**Steps:**
1. Install candidates (latest versions compatible with the chosen Expo SDK at implementation time — the spike DETERMINES the pins, per §7 “pin exact versions during Stage 1 spike” and §19):
   ```
   npx expo install expo-build-properties
   npm install llama.rn onnxruntime-react-native react-native-webrtc react-native-agora
   npm install @config-plugins/react-native-webrtc
   ```
2. `app/app.json` plugins:
   ```json
   "plugins": [
     "expo-router",
     "expo-dev-client",
     "expo-secure-store",
     "@config-plugins/react-native-webrtc",
     ["expo-build-properties", {
       "android": { "minSdkVersion": 24, "extraMavenRepos": [] }
     }]
   ]
   ```
   `react-native-agora` ships its own Expo config plugin in recent versions — add `"react-native-agora"` to plugins if the installed version provides one; otherwise add `@config-plugins/react-native-agora`. `llama.rn` and `onnxruntime-react-native` autolink without plugins.
3. `app/app/dev-spike.tsx` — a screen (route `/dev-spike`) that imports all four and renders a PASS/FAIL row per module:
   ```tsx
   import { initLlama } from 'llama.rn';                       // resolves native module
   import { InferenceSession } from 'onnxruntime-react-native';
   import { RTCPeerConnection } from 'react-native-webrtc';
   import { createAgoraRtcEngine } from 'react-native-agora';
   ```
   Checks executed in a `useEffect` with try/catch per module: `typeof initLlama === 'function'`; `typeof InferenceSession.create === 'function'`; `new RTCPeerConnection({}).close()` succeeds; `createAgoraRtcEngine()` returns an object. Render green “PASS vX.Y.Z” (read versions from `require('llama.rn/package.json').version` etc.) or red “FAIL: <error>”.
4. Build the dev client: `npx expo prebuild --platform android --clean` then `npx expo run:android` (or `eas build --profile development --platform android` if no local Android toolchain). Iterate on versions until ONE build compiles and all four rows PASS on a device/emulator. Known friction to expect: gradle/Kotlin version alignment (fix via `expo-build-properties`), duplicate `libc++_shared.so` (fix with `packagingOptions` pickFirst via build-properties `extraProguardRules`/gradle config plugin), new-architecture flags (set `"newArchEnabled"` in app.json to whatever the four modules jointly support — verify llama.rn + onnxruntime compatibility notes).
5. **Pin:** rewrite `app/package.json` entries for `expo` + all `expo-*` used, the four native modules, and their config plugins to EXACT versions (strip `^`). Commit `package-lock.json`. Record the working matrix in `app/README.md`:
   | package | pinned version | notes |
   with an explicit warning: “Do not bump any row without re-running /dev-spike in a fresh dev-client build.”

**Verification (this IS the version-pinning verification, per the job spec):**
- `npx expo run:android` on the pinned versions → app installs and boots.
- Navigate to `/dev-spike` → all four rows show PASS with the pinned version numbers visible on screen. Screenshot archived to `docs/superpowers/plans/assets/job1-spike-pass.png` (evidence for the stage gate).
- `Select-String -Path app/package.json -Pattern '"\^'` → no caret ranges on the four native modules or expo packages.

**Edge cases:**
- One module's latest is incompatible with the SDK → walk that module back a minor/major version, not the Expo SDK, unless two or more modules force an SDK change; record every rejected combination in `app/README.md`.
- Emulator without camera/mic: WebRTC/Agora instantiation checks must not request permissions (construct + close only) so the spike passes on a bare emulator.
- 16 KB page-size requirement on newer Android/Play targets can break older native libs — if a module fails only on Android 15+, note it and pin the newest compliant build.
- Expo Go launched by accident → all four FAIL (no native code); the spike screen shows a banner “Dev-client build required” when `Constants.appOwnership === 'expo'`.

---

### Task 13 — Clerk Expo integration: provider, SecureStore token cache, sign-in/sign-up screens

**Files:**
- `app/app/_layout.tsx` (modify)
- `app/src/auth/tokenCache.ts` (create)
- `app/app/(auth)/_layout.tsx`, `app/app/(auth)/sign-in.tsx`, `app/app/(auth)/sign-up.tsx` (create)

**Steps:**
1. `npm install @clerk/clerk-expo` (pin exact version alongside Task 12's pins).
2. `app/src/auth/tokenCache.ts`: `export { tokenCache } from '@clerk/clerk-expo/token-cache'` if the pinned version exports it; otherwise implement the documented adapter:
   ```ts
   import * as SecureStore from 'expo-secure-store';
   export const tokenCache = {
     getToken: (key: string) => SecureStore.getItemAsync(key),
     saveToken: (key: string, value: string) => SecureStore.setItemAsync(key, value),
   };
   ```
3. `app/app/_layout.tsx`:
   ```tsx
   <ClerkProvider publishableKey={ENV.CLERK_PUBLISHABLE_KEY} tokenCache={tokenCache}>
     <ClerkLoaded>
       <Slot />
     </ClerkLoaded>
   </ClerkProvider>
   ```
   Fail fast with a readable full-screen error if `ENV.CLERK_PUBLISHABLE_KEY` is empty (misconfigured `.env`), rather than a cryptic Clerk exception.
4. `(auth)/_layout.tsx`: if `useAuth().isSignedIn` → `<Redirect href="/" />` (signed-in users never see auth screens); else `<Stack />`.
5. `sign-in.tsx`: email + password fields → `useSignIn().create({ identifier, password })` → `setActive({ session })` → `router.replace('/')`. Error states rendered inline (wrong password, user not found — Clerk error `errors[0].longMessage`). Add a “Continue with Google” button using Clerk `useSSO()` with `strategy: 'oauth_google'` and redirect scheme `arogyasethu` (secondary path; email/password is the verified path).
6. `sign-up.tsx`: email + password → `useSignUp().create(...)` → email-code verification step (`prepareEmailAddressVerification` / `attemptEmailAddressVerification`) → `setActive` → `router.replace('/')`. Note on screen: new sign-ups get no `publicMetadata.role` → they land as **patient** by design (§5.2 fallback).

**Verification:**
- Dev-client build: launch → sign in as `patient@arogya.test` (Clerk demo password) → lands on `/` (portal redirect proven in Task 14).
- Kill and relaunch the app (online) → still signed in, no login screen (SecureStore cache hit).
- Wrong password → inline error, no crash.
- `npx tsc --noEmit` → 0 errors.

**Edge cases:**
- Offline first-ever launch (no cached session) → sign-in screen renders; submitting shows a network error toast, not a crash.
- SecureStore throws on some devices when the value exceeds 2 KB — Clerk session tokens fit, but wrap `saveToken` in try/catch (Clerk docs pattern) so a storage failure degrades to in-memory session instead of crashing.
- Sign-up with an email that exists in Clerk → Clerk error surfaced inline.

---

### Task 14 — RoleGate + root routing

**Files:**
- `app/src/auth/useRole.ts` (create)
- `app/src/auth/RoleGate.tsx` (create)
- `app/app/index.tsx` (modify)

**Steps:**
1. `app/src/auth/useRole.ts`:
   ```ts
   import { useUser } from '@clerk/clerk-expo';
   export type Role = 'patient' | 'doctor' | 'pharmacy' | 'admin';
   const VALID: Role[] = ['patient', 'doctor', 'pharmacy', 'admin'];
   export function useRole(): Role {
     const { user } = useUser();
     const claimed = user?.publicMetadata?.role as string | undefined;
     return (VALID.includes(claimed as Role) ? claimed : 'patient') as Role; // §5.2 fallback
   }
   ```
2. `app/src/auth/RoleGate.tsx` — guards a route group:
   ```tsx
   export function RoleGate({ allow, children }: { allow: Role; children: React.ReactNode }) {
     const { isLoaded, isSignedIn } = useAuth();
     const role = useRole();
     if (!isLoaded) return <SplashPlaceholder />;
     if (!isSignedIn) return <Redirect href="/(auth)/sign-in" />;
     if (role !== allow) return <Redirect href={PORTAL_HOME[role]} />;  // cross-portal deep link
     return <>{children}</>;
   }
   export const PORTAL_HOME: Record<Role, Href> = {
     patient: '/(patient)', doctor: '/(doctor)',
     pharmacy: '/(pharmacy)', admin: '/(admin)',
   };
   ```
3. `app/app/index.tsx` — the post-sign-in dispatcher: unauthenticated → `/(auth)/sign-in`; authenticated → `<Redirect href={PORTAL_HOME[useRole()]} />`.

**Verification:**
- Sign in as each of the 4 demo users in turn → each lands on its own portal home (patient → `(patient)/index`, doctor → `(doctor)/index`, pharmacy → `(pharmacy)/index`, admin → `(admin)/index`). This is half of the Stage-1 manual gate.
- While signed in as patient, navigate manually to `/(doctor)` (via dev menu deep link `arogyasethu:///(doctor)`) → redirected back to `/(patient)`.

**Edge cases:**
- **Missing role in `publicMetadata`** → `useRole()` returns `patient` (mirrors the server default — the two defaults MUST agree, §5.2/§5.3).
- **Unknown role string** → `patient`.
- **Role changed in Clerk while app open** → Clerk's `user` object refreshes on next `user.reload()`/session refresh; portals re-gate on next navigation; document that a cold restart guarantees the switch (matching server-side sync-on-next-request).
- `isLoaded=false` flash → splash placeholder, no redirect decision made before Clerk hydration (prevents bouncing a cached offline session to sign-in — see Task 17).

---

### Task 15 — Portal route-group skeletons (all §7 routes as placeholders)

**Files (all create):**
- `app/src/components/PlaceholderScreen.tsx`
- `app/app/(patient)/_layout.tsx`, plus screens: `index.tsx`, `triage.tsx`, `voice.tsx`, `cough.tsx`, `doctors.tsx`, `doctor/[id].tsx`, `appointments.tsx`, `records.tsx`, `prescriptions.tsx`
- `app/app/(doctor)/_layout.tsx`, plus: `index.tsx`, `appointment/[id].tsx`, `xray.tsx`, `prescribe.tsx`, `patients.tsx`
- `app/app/(pharmacy)/_layout.tsx`, plus: `index.tsx`, `inventory.tsx`
- `app/app/(admin)/_layout.tsx`, plus: `index.tsx`, `users.tsx`, `triage-log.tsx`, `models.tsx`
- `app/app/settings.tsx`
- `app/app/call/[channel].tsx`

**Steps:**
1. `PlaceholderScreen.tsx`: props `{ title: string; job: string }` → renders the title, “Coming in <job>”, and the current route path (from `usePathname()`); one shared component so later jobs replace file contents in place without touching navigation.
2. Each group `_layout.tsx` wraps a `<Stack />` in `<RoleGate allow="<role>">`. Patient group uses `<Tabs>` for `index`/`appointments`/`records` if trivial, otherwise plain Stack — placeholder-level choice, later jobs restyle.
3. Every screen file default-exports `<PlaceholderScreen title="..." job="Job N" />` — EXCEPT the four `index.tsx` portal homes, which additionally render the live `/api/auth/me/` panel from Task 16.
4. `settings.tsx` (outside groups, any signed-in role): placeholder sections for Language / AI Models (later jobs) + a REAL **Sign out** button (`useClerk().signOut()` → redirect to sign-in) — needed now to test multi-user flows.
5. `call/[channel].tsx`: placeholder that echoes the `channel` param (Agora arrives Stage 4).

**Verification:**
- `npx tsc --noEmit` → 0 errors.
- In the dev-client: sign in as patient and visit every `(patient)` route via dev deep links (`/triage`, `/voice`, `/cough`, `/doctors`, `/doctor/42`, `/appointments`, `/records`, `/prescriptions`) → each renders its placeholder with the correct title; no red screens. Spot-check one route per other portal.
- Sign out from `settings.tsx` → returns to sign-in screen; signing in as a different role lands on the other portal.

**Edge cases:**
- Dynamic params render literally on placeholders (`doctor/[id]` shows `id=42`) proving param plumbing before real screens exist.
- Unknown route (`/nonexistent`) → expo-router's default `+not-found` screen; add `app/app/+not-found.tsx` linking back to `/`.
- A signed-in pharmacy deep-linking to `/call/test` (shared route) is allowed by design — the screen itself is role-agnostic (§7 “all roles”).

---

### Task 16 — Typed Django API client + live `/api/auth/me/` in every portal home

**Files:**
- `app/src/api/types.ts` (create)
- `app/src/api/django.ts` (create)
- `app/src/api/useMe.ts` (create)
- `app/app/(patient)/index.tsx`, `app/app/(doctor)/index.tsx`, `app/app/(pharmacy)/index.tsx`, `app/app/(admin)/index.tsx` (modify — add the Me panel)

**Steps:**
1. `types.ts`:
   ```ts
   export interface Me { id: number; name: string; email: string;
                         role: 'patient'|'doctor'|'pharmacy'|'admin';
                         clerkId: string | null; initials: string; }
   export class ApiError extends Error {
     constructor(public status: number, public detail: string, public offline = false) {
       super(detail);
     }
   }
   ```
2. `django.ts` — a hook-based client so `getToken` comes from Clerk context:
   ```ts
   export function useDjangoApi() {
     const { getToken } = useAuth();
     const request = useCallback(async <T>(path: string, init: RequestInit = {}): Promise<T> => {
       let token: string | null = null;
       try { token = await getToken({ template: 'backend' }); }   // §5.2
       catch { throw new ApiError(0, 'No network — sign-in token unavailable', true); }
       if (!token) throw new ApiError(401, 'Not signed in');
       const res = await fetch(`${ENV.DJANGO_URL}${path}`, {
         ...init,
         headers: { 'Content-Type': 'application/json',
                    Authorization: `Bearer ${token}`, ...init.headers },
       }).catch(() => { throw new ApiError(0, 'Network request failed', true); });
       if (!res.ok) {
         const body = await res.json().catch(() => ({}));
         throw new ApiError(res.status, body.detail ?? `HTTP ${res.status}`);
       }
       return res.json() as Promise<T>;
     }, [getToken]);
     return { request, getMe: () => request<Me>('/api/auth/me/') };
   }
   ```
3. `useMe.ts`: small hook (`useState`/`useEffect`) exposing `{me, loading, error, retry}` around `getMe()`.
4. Each portal `index.tsx` renders a “Signed in as” card: `me.name`, `me.email`, `me.role`, `me.clerkId` — this proves **live Django data** (the Stage-1 gate wording) and that auto-provision/linking worked (clerkId non-null after first sign-in). Loading spinner, and on `ApiError.offline` an amber “Offline — cannot reach server” banner with a Retry button.

**Verification:**
- With `docker compose up` running and the app signed in as each demo user: portal home shows name/email/role matching the seed AND `clerkId` equal to that user's Clerk ID (visible in the Clerk dashboard). Django-side check: `python manage.py shell -c "from django.contrib.auth import get_user_model; print(list(get_user_model().objects.values_list('email','clerk_id')))"` shows all four demo users linked after signing in once with each.
- Stop the Django container, tap Retry → offline banner (no crash, no infinite spinner).

**Edge cases:**
- **Token fetch offline** → `ApiError(offline=true)` → banner (never a redirect to sign-in — the session is still valid).
- 401 from Django (e.g. clock badly skewed beyond leeway) → error card with the server `detail` string; a “Sign out” escape hatch on the card.
- Android cleartext HTTP: debug dev-client builds allow `http://10.0.2.2:8000`; NOTE in `app/README.md` that release builds need HTTPS or `android.usesCleartextTraffic` — Job 1 targets debug builds only.
- Clerk template tokens expire in ~60 s — `getToken()` transparently mints fresh ones per call; never cache the JWT in app code.

---

### Task 17 — Offline cached-session handling

**Files:**
- `app/src/auth/RoleGate.tsx` (modify — hydration behavior)
- `app/src/components/OfflineBanner.tsx` (create)
- Portal `index.tsx` files (modify — mount `OfflineBanner`)

**Steps:**
1. Confirm/enforce the §5.2 guarantee: with `tokenCache` set, Clerk hydrates `isSignedIn` + `user` (including `publicMetadata.role`) from SecureStore WITHOUT network. `RoleGate` must therefore key off `isLoaded` only — it must NOT wait on any network call before routing to the portal.
2. `OfflineBanner.tsx`: subscribes to `expo-network` (`Network.getNetworkStateAsync()` + `addNetworkStateListener` on the pinned SDK) → renders a slim banner “You're offline — showing cached identity; live data unavailable” whenever `isConnected === false`. Mount at the top of each portal home.
3. Ensure no code path calls `getToken()` during initial routing (only screens that fetch data call it), so airplane-mode cold start reaches the correct portal.

**Verification (manual — part of the Stage-1 gate):**
1. Sign in as `patient@arogya.test` online. Force-quit the app.
2. Enable airplane mode. Cold-start the app.
3. Expected: patient portal home renders (name may show from Clerk cache; the Me panel shows the offline banner + cached-identity message). NO sign-in screen, NO crash, NO infinite splash.
4. Disable airplane mode, tap Retry → live Me data loads.

**Edge cases:**
- **Offline app open with cached session** (the job-spec case) → portal renders from cache; verified above.
- Offline cold start with NO cached session (fresh install) → sign-in screen with network-error handling (Task 13).
- Clerk session expired while offline for a long period → Clerk keeps `isSignedIn` until it can revalidate; on reconnect, an invalid session flips to signed-out and RoleGate redirects to sign-in — acceptable, document in `app/README.md`.
- Network flapping → banner toggles via listener; no re-render loops (memoize state).

---

### Task 18 — Stage-1 integration gate (end-to-end)

**Files:** none (verification-only task; evidence goes to `docs/superpowers/plans/assets/`)

**Steps / Verification (run in order — this is §18 Stage 1's full gate):**
1. `docker compose up --build` → `db`, `web`, `gateway` all healthy; `curl http://localhost:8000/api/health/` → 200; `curl http://localhost:8001/health` → 200 placeholder JSON.
2. `docker compose exec web python manage.py test core accounts -v 2` → all pass (or run against the venv: `cd backend; .\.venv\Scripts\python.exe manage.py test core accounts -v 2`).
3. `curl -X POST http://localhost:8000/api/auth/login/` → 404 (simplejwt gone).
4. Dev-client build on device/emulator: `/dev-spike` → 4× PASS (screenshot archived).
5. Manual portal matrix: sign in as each of the 4 demo Clerk users → correct portal + live Me panel with correct role and non-null `clerkId` (screenshot each).
6. Airplane-mode cold start (Task 17 script) passes.
7. Update this plan's Done checklist (§7) with evidence links; only then is Job 1 closed and Stage 2 unblocked.

**Edge cases:** none new — this task exists to force the gate to be executed as a whole, not piecemeal.

---

## 5. Edge-case catalog (consolidated)

| # | Case | Expected behavior | Covered by task # |
|---|---|---|---|
| 1 | Expired token | 401 `{"detail": "Token expired."}` | 4, 10 |
| 2 | Wrong issuer (`iss` ≠ `CLERK_ISSUER`) | 401 `{"detail": "Invalid issuer."}` | 4, 10 |
| 3 | Unknown `kid` (key rotation) | One forced JWKS refetch; key found → request succeeds; still unknown → 401 `"Unknown signing key."` | 4, 10 |
| 4 | Missing role claim / missing `metadata` object | Role defaults to `patient` on server AND in app `useRole()` (defaults must agree) | 4, 10, 14 |
| 5 | Unknown role string in claim | Treated as missing → `patient` | 4, 10, 14 |
| 6 | Clock skew (`exp`/`nbf`/`iat` within ±30 s) | Accepted via `leeway`; beyond leeway → 401 (`"Token not yet valid."` for future `nbf`) | 4, 10 |
| 7 | Offline app open with cached session | Portal renders from SecureStore-cached Clerk session; offline banner; no sign-in redirect, no crash | 13, 17, 18 |
| 8 | User deleted in Clerk but present locally | Clerk stops minting tokens (≤ ~60 s residual validity) → requests become 401 `"Token expired."`; local row stays inert; no v3 cleanup job | 4 (documented), 10 (expired-token test is the enforcement) |
| 9 | No / malformed `Authorization` header | 401 with `WWW-Authenticate: Bearer realm="api"` | 4, 10 |
| 10 | Token signed by wrong key (bad signature) | 401 `"Invalid token."` | 4, 10 |
| 11 | JWKS endpoint unreachable | Fail closed: 401 `"Unable to fetch JWKS."` (never 500, never bypass) | 4, 10 |
| 12 | Auto-provision email collision with seeded demo user | Existing row linked: `clerk_id` attached by case-insensitive email match; no `IntegrityError` | 4, 10 |
| 13 | Role changed in Clerk mid-session | Server: synced on next request. App: re-gates on session refresh / cold start | 4, 10, 14 |
| 14 | Inactive local user (`is_active=False`) | 401 `"User inactive or deleted."` | 4, 10 |
| 15 | `CLERK_*` env unset | 401 `"Clerk not configured."`; process boots fine | 3, 4, 10 |
| 16 | simplejwt endpoints called after removal | 404 on `login/`, `register/`, `refresh/` | 5, 10 |
| 17 | `seed_demo` rerun (same day / later day) | Idempotent: counts stable same-day; later-day adds only new slot dates | 9, 10 |
| 18 | `SEED_CLERK_ID_*` unset or conflicting | Unset → NULL, email-link on first sign-in; conflicting → warning printed, seed continues | 9 |
| 19 | Legacy inventory rows with `pharmacy=NULL` | Adopted by Central Pharmacy during seed | 8, 9 |
| 20 | Deep link into another role's portal group | `RoleGate` redirects to the caller's own portal home | 14, 15 |
| 21 | Expo Go launched instead of dev-client | `/dev-spike` shows “Dev-client build required” banner; native rows FAIL loudly | 12 |
| 22 | `.env` change not reflected in app | Documented: restart Metro with `-c` (EXPO_PUBLIC inlining) | 11 |
| 23 | Physical device can't reach `10.0.2.2` | Documented: set LAN IP in `app/.env`; Django `ALLOWED_HOSTS` accepts via env | 2, 11 |
| 24 | Double-booking a slot's uniqueness | `unique_together (doctor, date, start_time)` raises `IntegrityError` (endpoint-level 409 is Stage 4) | 7 |
| 25 | New self-sign-up (no publicMetadata) | Lands as patient portal + provisioned server-side as patient | 4, 13, 14 |

---

## 6. Test plan

### Unit / integration tests (automated)

All in `backend/`, run with: `cd backend; .\.venv\Scripts\python.exe manage.py test core accounts -v 2`

**`backend/core/tests/test_clerk_auth.py`** (all hit `GET /api/auth/me/` through `APIClient` with forged RS256 tokens; `jwt.PyJWKClient.fetch_data` mocked; JWKS client singleton reset per test):

| Test name | Asserts |
|---|---|
| `test_valid_token_returns_me_with_clerk_id` | 200; body `role == "patient"`, `clerkId == "user_abc"`, camelCase keys |
| `test_expired_token_returns_401` | `exp` 5 min past → 401, detail `"Token expired."` |
| `test_expired_within_leeway_ok` | `exp` 10 s past, leeway 30 → 200 (clock skew) |
| `test_wrong_issuer_returns_401` | `iss="https://evil.example"` → 401, detail `"Invalid issuer."` |
| `test_unknown_kid_refetches_jwks_and_succeeds` | first cached JWKS lacks kid-2; second `fetch_data` returns it; token(kid-2) → 200 AND `fetch_data.call_count == 2` |
| `test_unknown_kid_still_missing_returns_401` | refetched JWKS still lacks kid → 401 `"Unknown signing key."` |
| `test_nbf_future_within_leeway_ok` | `nbf = now+10s` → 200 |
| `test_nbf_future_beyond_leeway_401` | `nbf = now+300s` → 401 `"Token not yet valid."` |
| `test_missing_role_claim_defaults_patient` | no `metadata` claim → 200, provisioned user role `patient` |
| `test_unknown_role_value_defaults_patient` | `metadata={"role":"wizard"}` → role `patient` |
| `test_auto_provision_creates_user` | unseen `sub` → `User` row created with `clerk_id`, email, name, unusable password |
| `test_email_collision_links_existing_user` | seeded user w/ same email, NULL clerk_id → same PK reused, `clerk_id` attached, no duplicate row |
| `test_role_sync_clerk_authoritative` | local role `doctor`, claim role `patient` → local role becomes `patient` after request |
| `test_no_auth_header_returns_401_with_bearer_challenge` | 401 + `WWW-Authenticate` startswith `Bearer` |
| `test_malformed_header_returns_401` | `Authorization: Bearer` (no token) → 401 |
| `test_bad_signature_returns_401` | token signed by an unrelated key with a known kid → 401 `"Invalid token."` |
| `test_inactive_user_returns_401` | provisioned user set `is_active=False` → 401 |
| `test_jwks_fetch_error_returns_401` | `fetch_data` raises `ConnectionError` → 401 `"Unable to fetch JWKS."` |
| `test_clerk_not_configured_returns_401` | `CLERK_JWKS_URL=""` → 401 `"Clerk not configured."` |
| `test_simplejwt_endpoints_removed` | POST `/api/auth/login/`, `/api/auth/register/`, `/api/auth/refresh/` → all 404 |

**`backend/accounts/tests/test_seed_demo.py`:**

| Test name | Asserts |
|---|---|
| `test_seed_creates_four_demo_accounts` | roles `{patient, doctor, pharmacy, admin}` each exist exactly once among `@arogya.test` users |
| `test_seed_idempotent` | run `call_command("seed_demo")` twice → User/Pharmacy/Doctor/InventoryItem/AvailabilitySlot counts identical between runs |
| `test_three_pharmacies_two_in_patient_city` | `Pharmacy.objects.count()==3`; `filter(city="Metropolis").count()==2` |
| `test_exactly_one_pharmacy_stocks_demo_medicine` | `InventoryItem.objects.filter(name="Amoxicillin 500mg", quantity__gt=0).count()==1` and its pharmacy is Central |
| `test_doctors_have_pincode_rating_and_14_days_of_slots` | every `Doctor` has non-empty `pincode`, `rating > 0`, and ≥ 16 slots on `date.today()` and on `today+13`; slot times span 09:00–17:00 at 30-min steps |
| `test_seed_clerk_ids_from_env` | with `SEED_CLERK_ID_PATIENT=user_x` patched into env → patient demo user's `clerk_id == "user_x"` |

App-side automated check: `cd app; npx tsc --noEmit` (type gate). No RN unit-test runner is introduced in Job 1 (first Jest targets arrive with the Stage-2 orchestrator, which is pure TS logic).

### Manual test script (click-through)

Prereqs: Task 1 done; `docker compose up --build` running; dev-client build installed on an Android device/emulator; `app/.env` filled.

1. `curl http://localhost:8001/health` → `{"status":"placeholder", ...}`. **Expected: 200.**
2. Launch app → sign-in screen appears (not Expo Go; splash → auth).
3. Sign in `patient@arogya.test` → **patient portal home**; “Signed in as” card shows `John Doe / patient@arogya.test / patient` and a `user_...` clerkId. Live data = Django reachable.
4. Open Settings → **Sign out** → back at sign-in.
5. Repeat sign-in for `doctor@arogya.test` → **doctor portal**; `pharmacy@arogya.test` → **pharmacy portal**; `admin@arogya.test` → **admin portal**. Each Me card shows the matching role. *(Stage-1 gate: “4 demo users land in correct portals with live Django data.”)*
6. As patient, deep-link to `arogyasethu:///(doctor)` → bounced back to patient home.
7. Visit `/dev-spike` → llama.rn, onnxruntime-react-native, react-native-webrtc, react-native-agora all **PASS** with pinned versions displayed.
8. Sign in as patient → force-quit → **airplane mode ON** → cold start → patient portal renders with offline banner; no crash, no sign-in screen. Airplane mode OFF → Retry → live Me card returns.
9. In Clerk dashboard, change the patient demo user's `publicMetadata.role` to `doctor` → cold-restart app → lands on doctor portal; Django shell shows the local user's role updated to `doctor` after the Me fetch. Revert the metadata afterward.
10. `curl -X POST http://localhost:8000/api/auth/login/` → 404. `curl http://localhost:8000/api/auth/me/` (no header) → 401.

---

## 7. Done checklist

- [ ] Clerk app configured: `backend` JWT template with `email`/`name`/`metadata` claims; 4 demo users with roles; keys recorded in `backend/.env` + README.
- [ ] `gateway/` placeholder service exists; `docker compose up --build` brings up `db` + `web` + `gateway`; `GET :8001/health` → 200.
- [ ] `core/authentication.py::ClerkJWTAuthentication` is the ONLY class in `DEFAULT_AUTHENTICATION_CLASSES`; JWKS cached 1 h via `PyJWKClient`; unknown-kid refetch works.
- [ ] simplejwt fully removed: settings, `INSTALLED_APPS`, urls, views, serializers, `requirements.txt`; `login/`/`register/`/`refresh/` return 404; `GET /api/auth/me/` returns `clerkId`.
- [ ] Migrations applied cleanly (fresh + existing DB): `User.clerk_id` + admin role, `Doctor.pincode`/`rating`/`user SET_NULL`, `AvailabilitySlot`, `Pharmacy`, `InventoryItem.pharmacy`; `makemigrations --check` clean.
- [ ] `seed_demo` v2 idempotent: 3 pharmacies (2 in Metropolis), exactly one stocks Amoxicillin 500mg, doctors have pincode/rating + 14 days of 30-min slots, 4 demo accounts with clerk_id linkage path.
- [ ] `manage.py test core accounts` → all ~26 tests green (the §18 Stage-1 automated gate).
- [ ] Expo app scaffolded at `app/` (dev-client, expo-router, TS, §3 `src/` tree, `EXPO_PUBLIC_*` env).
- [ ] Native-module spike: one dev-client build where llama.rn + onnxruntime-react-native + react-native-webrtc + react-native-agora all PASS on `/dev-spike`; exact versions pinned (no carets) in `app/package.json` + matrix documented in `app/README.md`; screenshot archived.
- [ ] Clerk sign-in/sign-up work with SecureStore token cache; session survives app restart.
- [ ] RoleGate routes all 4 demo users to their own portals; cross-portal deep links bounce; missing/unknown role → patient on BOTH app and server.
- [ ] All §7 route files exist as placeholders; Sign out works from `settings.tsx`.
- [ ] Every portal home shows live `GET /api/auth/me/` data with non-null `clerkId` after first sign-in (auto-provision/link proven).
- [ ] Airplane-mode cold start with cached session reaches the portal with an offline banner (no crash / no sign-in bounce).
- [ ] Manual test script (§6) executed end-to-end; evidence (screenshots) archived under `docs/superpowers/plans/assets/`.

---

## 8. Risks & rollback notes

| Risk | Impact | Mitigation / rollback |
|---|---|---|
| **Web SPA login breaks** the moment simplejwt endpoints are deleted | Existing demo web flow dead until Stage 7 | Intentional per D1/D2. Tag the pre-Job-1 commit (`git tag pre-clerk`) so the web demo can be run from that tag if needed. Do NOT keep simplejwt “temporarily” — dual auth systems violate D2. |
| Native-module version matrix has no solution on the newest Expo SDK | Stage 1 blocked; Stages 3–5 depend on the pins | Spike is front-loaded (Task 12) exactly so this surfaces in days, not weeks. Fallback ladder: (1) walk individual modules back a version; (2) drop to the previous Expo SDK; (3) worst case, escalate — llama.rn is the most likely offender and offline LLM is an enhancement (§19), so a documented “3-of-4 + llama.rn pending” state may be accepted by the user ONLY as an explicit re-plan, not silently. |
| PyJWT `PyJWKClient` behavior differs across versions (refetch-on-missing-kid) | Unknown-kid rotation silently broken | Pinned `PyJWT[crypto]==2.10.1`; `test_unknown_kid_refetches_jwks_and_succeeds` asserts `fetch_count == 2`, so any regression fails CI, not production. |
| Clerk dev-instance issuer/JWKS URL confusion (dev vs prod instances) | All tokens 401 | Task 1 verification validates a real token against the recorded issuer before any code depends on it. |
| Auto-provision creates junk users if the app ever sends non-`backend`-template tokens | User table pollution | The default Clerk session token lacks the `metadata` claim → provisioned as patient (safe); `django.ts` always requests `template: 'backend'`; code-review rule recorded here. |
| Migration on an existing seeded DB (NULL pharmacy FK, role choices change) | Deploy-time migration failure | All new fields nullable/defaulted; `seed_demo` repairs NULL pharmacy rows; both fresh-DB and existing-DB migrate paths are explicit verification steps (Tasks 6–8). |
| Removing `SessionAuthentication` locks the DRF browsable API | Dev convenience loss | Accepted (§5.3 “only class”). Django admin (`/admin/`) is unaffected. Swagger UI still renders; “Try it out” needs a pasted Bearer token. |
| `10.0.2.2` networking assumptions leak into docs/tests | Physical-device demos fail | `ALLOWED_HOSTS` env-driven; `app/.env` documents the LAN-IP override (edge cases 22–23). |

**Rollback:** all Django changes live in one PR: revert = `git revert` + `python manage.py migrate accounts/clinical/pharmacy <previous-migration>` (all Job-1 migrations are additive except the role-choices alter and `Doctor.user` on_delete — both reversible with no data loss). The `app/` directory is brand new — rollback is deleting the directory. Compose rollback is removing the `gateway` service block.

---

## 9. Open questions (PRD gaps found — resolved with stated assumptions, flagged for the PRD owner)

1. **`clinical.Doctor.user` already exists** in the repo with `on_delete=CASCADE`; PRD §11.1 says “ADD … on_delete=SET_NULL”. Plan treats this as an ALTER to `SET_NULL` (PRD wins). Confirm CASCADE wasn't intentional.
2. **Clerk default JWT template claims do not include `email`/`name`**, but §5.3 auto-provision needs them (`defaults={email, name, role}`). Plan adds custom claims `email`/`name` to the `backend` template (Task 1) with server-side fallbacks (`<sub>@clerk.local`, local-part name). Confirm.
3. **§5.3's `get_or_create(clerk_id=sub, defaults={email,...})` would `IntegrityError`** against the unique-email seeded demo users. Plan adds a case-insensitive email-match linking fallback before creation (Task 4, tested). Confirm this linking is desired for arbitrary (non-demo) users too — it means whoever controls a Clerk account with a matching email inherits the local row; acceptable for demo data, worth a second look before production.
4. **Demo patient city**: PRD §11.3 says “2 pharmacies same city as demo patient”, but the seeded demo patient's location is `"New York, NY"` while all doctors are in `Metropolis`/`Central City`/etc. Plan moves the demo patient to `Metropolis` so pharmacy AND doctor city-matching demo in one city. Confirm the canonical demo city.
5. **`Pharmacy.user` on_delete** unspecified in §11.1 — plan uses `SET_NULL` (consistent with the PRD's `Doctor.user` choice).
6. **Unknown (non-empty, invalid) role claim values** — PRD only defines the fallback for a *missing* role. Plan defaults unknown values to `patient` on both server and app.
7. **Exact native-module versions** cannot be pre-specified — the PRD itself (§7, §19) makes the Stage-1 spike the pinning authority. The plan makes the passing build + pinned `package.json` the deliverable rather than naming versions that may not co-exist.
8. **“User deleted in Clerk but present locally”** has no PRD-specified cleanup. Plan documents the row as inert (tokens stop within ~60 s); no reaper job in v3. Confirm no admin-facing “orphaned users” view is expected before Stage 6.
9. **`AvailabilitySlot` in Job 1**: §11.1 presents one migration set, but stages split it. Seed v2 (§11.3, Stage 1) requires slots, so the model lands here while its endpoints land in Stage 4. Flagged so Job 4's plan doesn't re-create it.
10. **Local demo passwords** become API-irrelevant under Clerk. Plan keeps them only for `/admin/` convenience and documents that. Confirm they shouldn't be dropped entirely.
