# Provider Onboarding & Admin Verification — Design (frozen contract)

**Date:** 2026-07-21
**Branch:** `stable` (web SPA at repo root + Django `backend/`, simplejwt auth)
**Scope:** Gap 1 of 3 (verification). Errors/offline + chatbot edge cases + Expo screens are SEPARATE later specs.

**STATUS (2026-07-25): IMPLEMENTED.** Verification domain (models, routes, admin queue, gating) shipped as specced — see `backend/core/models.py`, `backend/providers/`, `backend/core/permissions.py`. §3.2/§3.3 (simplejwt-based auth screens/AuthContext) were superseded by `2026-07-21-clerk-auth-swap-addendum.md` before landing — that addendum is the auth-layer source of truth; this doc's verification contract survived unchanged.
**Goal:** Real, runnable, demoable full-stack doctor/pharmacy onboarding with admin manual-review approval. No Clerk, no external KYC. Build on the current simplejwt stack.

This document is the **frozen contract** shared by the backend implementer and the web implementer. Both must match it exactly (field names, routes, status strings) so the two halves integrate without negotiation.

---

## 0. Problem being solved

Today anyone can become a "doctor" instantly (mock login, or `POST /api/auth/register/` with `role=doctor`). No credential capture, no review, no gating — an unverified self-claimed doctor could take patients, and patients could see unapproved doctors. Same hole for pharmacies. There is no `admin` role and no approval workflow. This spec closes that.

---

## 1. Verification status model

`VerificationStatus` (string values, used identically on backend and frontend):

- `unsubmitted` — account exists (role doctor/pharmacy) but no credentials submitted yet. **Frontend-only / derived**; never stored (absence of a profile ⇒ unsubmitted).
- `pending` — credentials submitted, awaiting admin review.
- `approved` — admin approved; provider is live.
- `rejected` — admin rejected; `reviewNote` holds the reason; provider may resubmit (→ `pending`).
- `suspended` — admin revoked a previously-approved provider; treated as not-approved for gating.

Only `approved` grants provider capabilities and visibility to patients.

---

## 2. Backend (Django, `backend/`)

### 2.1 `accounts`
- `UserRole` TextChoices: add `ADMIN = "admin", "Admin"`.
- `RegisterSerializer`: reject `role == "admin"` (400 `{"role": ["Admin accounts cannot self-register."]}`). `patient` registers active. `doctor`/`pharmacy` register the user; the provider profile is created later via the apply endpoint.
- `UserSerializer`: add a **read-only computed** field `verification_status` (camelCases to `verificationStatus`):
  - role `patient` or `admin` → `null`.
  - role `doctor` → linked `Doctor.verification_status`, or `"unsubmitted"` if no linked `Doctor` (or no credentials submitted).
  - role `pharmacy` → linked `Pharmacy.verification_status`, or `"unsubmitted"`.
  This field appears in `GET /api/auth/me/` and in the `user` object of the login response.

### 2.2 `core` — shared verification mixin
`backend/core/models.py` (new): abstract model + status enum reused by Doctor and Pharmacy.

```python
class VerificationStatus(models.TextChoices):
    PENDING = "pending", "Pending"
    APPROVED = "approved", "Approved"
    REJECTED = "rejected", "Rejected"
    SUSPENDED = "suspended", "Suspended"

class VerifiableProvider(models.Model):
    verification_status = models.CharField(max_length=20, choices=VerificationStatus.choices,
                                           default=VerificationStatus.PENDING)
    credential_number = models.CharField(max_length=100, blank=True)   # reg no / license no
    credential_doc = models.FileField(upload_to="credentials/", null=True, blank=True)
    id_proof_doc = models.FileField(upload_to="id_proofs/", null=True, blank=True)
    submitted_at = models.DateTimeField(null=True, blank=True)
    reviewed_at = models.DateTimeField(null=True, blank=True)
    reviewed_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL,
                                    null=True, blank=True, related_name="+")
    review_note = models.TextField(blank=True)   # rejection reason / suspension note
    class Meta:
        abstract = True
```

`core/permissions.py`: add
- `IsAdmin` — `request.user.role == "admin"`.
- `IsApprovedDoctor` — role `doctor` AND `doctor_profile.verification_status == "approved"`.
- `IsApprovedPharmacy` — role `pharmacy` AND `pharmacy_profile.verification_status == "approved"`.
(Keep existing `IsDoctor`/`IsPatient`/`IsPharmacy`.)

### 2.3 `clinical.Doctor`
- Inherit `VerifiableProvider`. Add `qualification = CharField(max_length=200, blank=True)`, `registration_council = CharField(max_length=120, blank=True)`.
- **Seeded directory doctors (no linked user)** must default to `approved` in `seed_demo` so they keep showing. New applicants are `pending`.
- `DoctorViewSet`: patient-facing `list` filters `verification_status="approved"`. Doctors/admins can see all (admins need it; a doctor listing their own is fine). Implement via `get_queryset` branching on `request.user.role`.

### 2.4 `pharmacy.Pharmacy` (new model)
```python
class Pharmacy(VerifiableProvider):
    user = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.CASCADE,
                                related_name="pharmacy_profile", null=True, blank=True)
    name = models.CharField(max_length=200)
    address = models.CharField(max_length=255, blank=True)
    city = models.CharField(max_length=120, blank=True)
    pincode = models.CharField(max_length=12, blank=True)
    phone = models.CharField(max_length=30, blank=True)
```
(InventoryItem/Prescription → Pharmacy FK is OUT of scope for this spec — note only.)

### 2.5 New endpoints

**Provider self-service** — new app-agnostic module `backend/providers/` OR add to existing apps; simplest is a new `providers` Django app (views only, no models) mounted at `/api/providers/`. Either is acceptable; routes are frozen regardless:

- `POST /api/providers/doctor/apply/` — perms `[IsAuthenticated, IsDoctor]`, multipart. Body: `speciality, hospitalName, city, qualification, registrationCouncil, credentialNumber, credentialDoc(file), idProofDoc(file)`. Creates or updates the caller's linked `Doctor` (via `user=request.user`), sets `verification_status="pending"`, `submitted_at=now()`, clears `review_note`. Returns the doctor profile (incl. doc URLs). Resubmission after rejection uses the same endpoint.
- `POST /api/providers/pharmacy/apply/` — perms `[IsAuthenticated, IsPharmacy]`, multipart. Body: `name, address, city, pincode, phone, credentialNumber, credentialDoc(file), idProofDoc(file)`. Same lifecycle against `Pharmacy`.
- `GET /api/providers/me/` — perms `[IsAuthenticated]`. Returns `{kind: "doctor"|"pharmacy"|null, verificationStatus, reviewNote, submittedAt, ...profileFields, credentialDocUrl, idProofDocUrl}`. If the provider has never applied → `{kind, verificationStatus: "unsubmitted"}`.

**Admin** — perms `[IsAuthenticated, IsAdmin]`, mounted at `/api/admin/`:

- `GET /api/admin/verifications/?status=<s>&kind=<doctor|pharmacy>` — merged list across Doctor+Pharmacy applicants (only rows with a linked user / submitted credentials). Each item: `{id, kind, userName, userEmail, credentialNumber, verificationStatus, submittedAt}`. `status`/`kind` optional filters. Sort by `submitted_at` desc. (Pagination via existing PageNumberPagination is fine — frontend reads `results`.)
- `GET /api/admin/verifications/<kind>/<id>/` — full detail: all profile fields + `credentialDocUrl`, `idProofDocUrl`, `reviewNote`, `reviewedAt`, `reviewedBy`.
- `POST /api/admin/verifications/<kind>/<id>/approve/` — sets `approved`, `reviewed_at=now()`, `reviewed_by=request.user`.
- `POST /api/admin/verifications/<kind>/<id>/reject/` — body `{reason}` (required, non-blank → 400 otherwise). Sets `rejected`, `review_note=reason`, review meta.
- `POST /api/admin/verifications/<kind>/<id>/suspend/` — body `{reason}` (optional). Sets `suspended`, review meta.

`<kind>` ∈ `doctor|pharmacy`; `<id>` is that table's PK.

### 2.6 Settings / urls
- `settings.py`: `MEDIA_URL = "media/"`, `MEDIA_ROOT = BASE_DIR / "media"`.
- `config/urls.py`: `if settings.DEBUG: urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)`. Doc URLs in responses must be absolute (`request.build_absolute_uri(file.url)`).
- Register the `providers` and admin routes; add the new app to `LOCAL_APPS` if a new app is created.
- Optional (nice-to-have, add if quick): DRF throttle on `RegisterView` + apply endpoints (`AnonRateThrottle`/`ScopedRateThrottle`). Non-blocking.

### 2.7 `seed_demo` v2 (idempotent)
- Add `admin@arogya.test` / `Demo@1234`, role `admin`, `is_staff=True`, `is_superuser=True` (so `/admin/` works too).
- Set all seeded directory doctors → `verification_status="approved"`.
- Add `doctor2@arogya.test` (role doctor) WITH a linked `Doctor` profile in `pending` (credential_number set, submitted_at set; docs optional/blank).
- Add `pharmacy2@arogya.test` (role pharmacy) WITH a linked `Pharmacy` in `pending`.
- Result: admin queue shows ≥2 pending items on a fresh seed. Document new creds in the command docstring + backend/README.

### 2.8 Tests (backend, `python manage.py test`)
Add tests covering: admin-role register rejected; doctor apply → pending; `/me/` reflects status transitions; admin approve/reject(reason required)/suspend; `IsApprovedDoctor` blocks a pending doctor and allows an approved one; patient `DoctorViewSet.list` hides non-approved doctors; non-admin hitting `/api/admin/verifications/` → 403.

---

## 3. Web SPA (React 19 + Vite, repo root)

### 3.1 Types (`types.ts`)
- `UserRole` enum: add `Admin = "admin"`.
- `User`: add `verificationStatus?: 'unsubmitted'|'pending'|'approved'|'rejected'|'suspended'|null`.
- Add `VerificationItem`, `ProviderApplication` (doctor/pharmacy shapes), matching §2.5 responses (camelCase).

### 3.2 API client + auth
- `services/api.ts` (new): base `= (import.meta as any).env?.VITE_API_URL ?? 'http://localhost:8000/api'`. `apiFetch(path, {method, body, auth})` wrapper: attaches `Authorization: Bearer <access>`, JSON by default, supports `FormData` (skip JSON content-type) for file uploads. On 401 with a stored refresh token, try `POST /auth/refresh/` once, retry; else clear session. Server already emits/consumes camelCase.
- `components/auth/AuthContext.tsx` (new): `{user, loading, login(email,pw), register(payload), logout, refreshMe()}`. Access+refresh tokens in `localStorage`. On mount, if token present → `GET /auth/me/` to hydrate `user`. Expose via `useAuth()`.

### 3.3 Auth screens (`components/auth/`)
- Rewrite `components/Login.tsx`: real email+password form → `login()`. Remove hardcoded mock branch. Keep the existing command-deck visual style/classes. Keep a demo hint listing seeded creds (`admin@arogya.test` / `doctor@arogya.test` / … `Demo@1234`). Add "Create account" → Signup.
- `Signup.tsx`: role picker (patient / doctor / pharmacy — NOT admin). Collect name/email/password → `register()`. patient → auto-login → CompleteProfile (optional/skippable). doctor/pharmacy → auto-login → ProviderApply.
- `ProviderApply.tsx`: doctor form (speciality, hospitalName, city, qualification, registrationCouncil, credentialNumber, credentialDoc file, idProofDoc file) or pharmacy form (name, address, city, pincode, phone, credentialNumber(license), credentialDoc, idProofDoc). Submits multipart to the matching apply endpoint → PendingReview. Reused for resubmission from RejectedReview.
- `PendingReview.tsx`: "Your application is under review" + submitted summary. Sign-out button.
- `RejectedReview.tsx`: shows `reviewNote` reason + "Resubmit" → ProviderApply (prefilled).

### 3.4 Patient gate
- `components/patient/CompleteProfile.tsx`: age/gender/location/phone. Skippable (a "Skip for now" link). Persists via a patient-profile endpoint — reuse `PatientViewSet` with a `me` action `GET/PUT /api/patients/me/` (add it backend-side if absent; keep minimal). If time-constrained, CompleteProfile may store locally and is non-blocking — it must never hard-block the patient from their dashboard.

### 3.5 Admin portal (`components/admin/`)
- `VerificationQueue.tsx`: status filter tabs (Pending / Approved / Rejected / Suspended / All) + kind filter; table of items from `GET /api/admin/verifications/`. Row → detail.
- `VerificationDetail.tsx`: full application, renders `credentialDocUrl`/`idProofDocUrl` (image inline or link for PDFs). Buttons: Approve, Reject (requires reason in a prompt/textarea), Suspend. Calls the §2.5 action endpoints, then refetches.
- (Optional) `AdminDashboard.tsx`: simple counts (pending/approved) — nice-to-have, skip if it costs time.

### 3.6 `App.tsx` wiring + gating
- Wrap app in `AuthProvider`. Replace the `user` state source with `useAuth()`.
- `UserRole` enum + `View` enum: add `Admin`, and views `AdminVerifications`, `AdminVerificationDetail`. `dashboardFor(admin)` → `AdminVerifications`.
- **Gate**: after auth hydration, if `user.role` is doctor|pharmacy and `verificationStatus !== 'approved'`, render (instead of the role console): `unsubmitted`→ProviderApply, `pending`→PendingReview, `rejected`→RejectedReview, `suspended`→PendingReview(with suspended copy). Approved → normal console.
- Sidebar: admin entries (Verifications). Keep existing role sidebars.
- `components/patient/FindDoctor.tsx`: wire to real `GET /api/doctors/` (approved-only server-side) instead of mock — this proves the approved-visibility gate end-to-end. Other mock data screens stay on mocks (OUT of scope; that's the separate web-wiring job).

### 3.7 Verification (web)
`npx tsc --noEmit` clean for touched files; `npm run build` succeeds. (No test tooling on the frontend.)

---

## 4. Out of scope (explicit — next specs)
Error/offline/technical-error screens & global connectivity layer; chatbot edge cases (AI-down fallback, guardrails, no-doctor-available); Expo mobile screens; notifications; InventoryItem/Prescription→Pharmacy FK; wiring the remaining mock data screens to Django; controlled-substance / license-expiry logic; audit log & consent.

## 5. Non-negotiables
- camelCase JSON on the wire (global renderer already does this — name model fields snake_case).
- Verification status lives on the provider profile, surfaced through `/me/`; never stored on `auth.User`.
- `approved` is the ONLY status that grants provider capability or patient-visibility. Gating enforced server-side (permissions + querysets), not just hidden in the UI.
- Admin cannot self-register. First admin via `seed_demo`.
- Don't break the seeded demo: seeded directory doctors default `approved`; seeded demo login accounts keep working.
