# Clerk Auth Swap — Addendum to provider-verification design

**Date:** 2026-07-21
**Branch:** `stable`
**Depends on:** `2026-07-21-provider-verification-design.md` (verification feature already built + verified on simplejwt).
**Goal:** Replace simplejwt with **Clerk as the identity provider**, keeping the entire provider-verification feature (profiles, statuses, admin queue, gating) intact. Web SPA is Vite + React (`@clerk/react` v6, already installed). Django backend verifies Clerk JWTs via JWKS.

**STATUS (2026-07-25): IMPLEMENTED.** `ClerkJWTAuthentication` (`backend/core/authentication.py`), `set-role`/`set_role` command, `<ClerkProvider>`+`AuthContext`+`App.tsx` gating all match this spec.

## Core principle
**Clerk owns identity/authentication only. Django remains the source of truth for `role` and `verificationStatus`.** This reuses the existing verification system unchanged — only the auth identity layer swaps. No Clerk JWT templates and no Clerk publicMetadata configuration are required.

## Clerk instance (already linked)
- App: `app_3GoE1wsTKgoHpmkxCMZjmpCd3aZ` ("My Application"), dev instance.
- Publishable key: in `.env.local` as `VITE_CLERK_PUBLISHABLE_KEY` (client-safe).
- Issuer: `https://sweeping-minnow-55.clerk.accounts.dev`
- JWKS: `https://sweeping-minnow-55.clerk.accounts.dev/.well-known/jwks.json` (verified reachable).
- Secret key (`sk_`) is NOT required for this design (JWKS is public; role lives in Django).

---

## Backend (Django)

### Deps (already installed)
`cryptography` 49, `PyJWT[crypto]` 2.13 in `backend/.venv`.

### `accounts.User`
- Add `clerk_id = models.CharField(max_length=255, unique=True, null=True, blank=True, db_index=True)`. Migration required.
- `UserSerializer`: add read-only `clerk_id` (→ `clerkId`). Keep existing fields incl. computed `verification_status`.

### `core/authentication.py` (new) — `ClerkJWTAuthentication(BaseAuthentication)`
- Parse `Authorization: Bearer <jwt>`; no header → return `None` (let AllowAny views through; don't hard-fail).
- Module-level JWKS cache: fetch `settings.CLERK_JWKS_URL`, cache keys by `kid` with ~1h TTL; on unknown `kid`, refetch once. Use `requests` (or urllib) + `jwt.algorithms.RSAAlgorithm.from_jwk`.
- Verify: `jwt.decode(token, public_key, algorithms=["RS256"], issuer=settings.CLERK_ISSUER, options={"verify_aud": False})` (PyJWT enforces `exp`/`nbf`; add small leeway=10s). On any error raise `AuthenticationFailed`.
- Identity: `sub` = Clerk user id. Optional claims: `email`, `name`/`first_name`+`last_name` if present in the token.
- `get_or_create` Django `User` by `clerk_id=sub`. If created: `role="patient"` (default), fill `email`/`name` from claims when available (email may be blank — that's fine). If an existing User has the same email and no `clerk_id`, link it (set `clerk_id`) to preserve seeded accounts/roles. Return `(user, validated_token)`.

### `settings.py`
- `CLERK_ISSUER = env("CLERK_ISSUER", default="https://sweeping-minnow-55.clerk.accounts.dev")`
- `CLERK_JWKS_URL = env("CLERK_JWKS_URL", default=CLERK_ISSUER + "/.well-known/jwks.json")`
- `REST_FRAMEWORK["DEFAULT_AUTHENTICATION_CLASSES"] = ("core.authentication.ClerkJWTAuthentication", "rest_framework.authentication.SessionAuthentication")`. Remove the simplejwt entry from defaults. (Leave simplejwt installed + its `/api/auth/login|register|refresh` endpoints in place but unused/deprecated — harmless fallback; do not wire the SPA to them.)

### Endpoints (`accounts`)
- `GET /api/auth/me/` — unchanged, now runs under Clerk auth; response gains `clerkId`. Returns `{id, name, email, role, initials, verificationStatus, clerkId}`.
- `POST /api/auth/set-role/` — `[IsAuthenticated]`, body `{role}` ∈ `patient|doctor|pharmacy` (reject `admin` → 400). Allowed only while the caller has NOT yet committed to a provider role: permit if `user.role == "patient"` and the user has no doctor/pharmacy profile. Sets `user.role`. Returns updated user. (Lets a fresh Clerk sign-up declare doctor/pharmacy → then the existing provider-apply flow runs. Cannot self-select admin; cannot flip after applying.)
- Management command `accounts/management/commands/set_role.py`: `set_role <email-or-clerk_id> <role>` — admin bootstrap (only way to mint an admin). Idempotent.

### `seed_demo`
- Keep pending applicant DB rows (doctor2/pharmacy2 profiles) — they render in the admin queue regardless of auth. Note in docstring: seeded password accounts are no longer used for SPA login (Clerk now); real login is via Clerk sign-in, admin minted via `set_role`.

### Tests
- Adapt/extend: mock JWKS + a signed test RS256 token (generate an ephemeral keypair in the test, monkeypatch the cache) to prove: valid token provisions a User; new user defaults to patient; `set-role` sets doctor and is rejected for admin/after-apply; existing verification/admin/gating tests still pass under the new auth (use force_authenticate where they already do). Keep the suite green: `python manage.py test`.

---

## Frontend (Vite + React, `@clerk/react` v6)

### `index.tsx`
- Wrap `<App/>` in `<ClerkProvider publishableKey={import.meta.env.VITE_CLERK_PUBLISHABLE_KEY} afterSignOutUrl="/">`. Provider goes around the app root (inside the React tree, not around `<html>`).

### `services/api.ts`
- Keep `apiFetch`, but obtain the bearer token from Clerk: expose `setTokenGetter(fn: () => Promise<string|null>)`; `apiFetch` awaits it for the `Authorization` header. A small `<ApiTokenBridge/>` component (mounted under ClerkProvider) calls `const { getToken } = useAuth()` and `setTokenGetter(() => getToken())` on mount. No JWT template arg needed — plain `getToken()`.
- Remove the simplejwt refresh/login/localStorage-token logic (Clerk manages the session). On 401, surface an auth error (Clerk will re-prompt).

### Auth UI (replace custom forms with Clerk)
- `components/Login.tsx` / `components/auth/Signup.tsx`: render Clerk `<SignIn/>` / `<SignUp/>` (keep the command-deck page shell/branding around them). Delete the old hardcoded/email-password mock and the simplejwt `AuthContext` token logic (the file may remain as a thin wrapper or be removed — its `useAuth()` role/state responsibilities move to Clerk + `/api/auth/me/`).
- Topbar (or shell): add Clerk `<UserButton/>` for account/sign-out.

### `App.tsx` gating (updated flow)
1. `<SignedOut>` → public site + routes to Clerk `<SignIn/>`/`<SignUp/>`.
2. `<SignedIn>` → fetch `GET /api/auth/me/` (via apiFetch) to load `{role, verificationStatus, clerkId}`.
3. **Role-choice gate** (new): if the user is freshly provisioned and hasn't chosen a provider role — signalled by `role === "patient"` AND a new local "needsRoleChoice" flag (set right after a Clerk sign-UP; a returning patient must NOT be re-prompted) — show a **RolePicker** screen (patient / doctor / pharmacy) → `POST /api/auth/set-role/` → refetch me. Keep it skippable to patient.
4. **Verification gate** (unchanged from base spec §3.6): doctor/pharmacy not `approved` → ProviderApply/Pending/Rejected; admin → admin verification portal; approved → role console.
- Keep `UserRole.Admin`, `View.AdminVerifications/AdminVerificationDetail`, Sidebar admin entries, `FindDoctor` → real `GET /api/doctors/`.

### `types.ts`
- `User.clerkId?: string`.

### Verify
`npx tsc --noEmit` exit 0; `npm run build` exit 0. (Use `--legacy-peer-deps` for any install — pre-existing agora peer conflict.)

---

## Out of scope
Same as base spec. Also: Clerk Organizations, production Clerk instance/deploy, migrating existing seeded password users to Clerk identities (they link lazily by email on first Clerk sign-in if emails match), removing the dead simplejwt endpoints.

## Non-negotiables
- `CLERK_SECRET_KEY` (if ever added) never reaches the browser bundle. Publishable key only on the client.
- Backend verifies every token via JWKS + issuer; no trusting client-sent role. Role/verification enforced server-side (unchanged permissions).
- Admin cannot be self-selected (`set-role` rejects it); admin only via `set_role` mgmt command.
- Don't break the verification feature: all existing gating/admin/queue behavior and tests remain green.
