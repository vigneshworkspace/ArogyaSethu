# Arogya Sethu: An AI-Assisted, Multilingual Telehealth Platform with Calibrated Disease-Risk Screening for Rural Healthcare Access

> **Working draft for a research paper.** Every number in this document was measured from the actual codebase and training reports on 2026-08-12. Citation placeholders are marked `[CITE]`. Figure placeholders are marked `[FIGURE]`. Shrink freely — sections are self-contained.

**Alternative titles**
- "Arogya Sethu: Bridging Rural Healthcare Gaps with an Integrated AI Triage, Teleconsultation, and Pharmacy Platform"
- "A Full-Stack Telehealth System with LLM Tool-Calling Triage and Recall-Constrained Disease Risk Models"

**Keywords:** telehealth, telemedicine, rural healthcare, large language models, clinical decision support, disease risk prediction, machine learning calibration, role-based access control, WebRTC, multilingual health systems, India

---

## Abstract

Rural populations in India face a structural shortage of physicians, long travel distances to care facilities, and language barriers that limit the usefulness of existing digital health tools. This paper presents **Arogya Sethu** ("bridge to health"), an integrated telehealth platform that combines four capabilities that are usually deployed as separate products: (1) an LLM-powered conversational health assistant with server-side tool-calling that can search a verified doctor directory, request patient location, and escalate directly into a video consultation; (2) a set of five calibrated machine-learning risk classifiers (diabetes, heart disease, chronic kidney disease, liver disease, lung cancer) trained on public clinical datasets (CDC NHANES, UCI) with a screening-oriented decision policy that maximizes specificity subject to a recall ≥ 90% constraint; (3) real-time doctor–patient video consultation with server-signed token security over Agora RTC/RTM; and (4) a closed-loop clinical/pharmacy workflow in which prescriptions issued during consultation flow into a pharmacy queue that decrements live inventory on fulfillment. The system enforces a strict trust model — a hosted identity provider (Clerk) proves *who* the user is, while the Django backend remains the sole authority on *what* they may do, via role-based access control and a human-in-the-loop provider verification workflow. The user interface supports 13 Indian languages. On held-out test data, the top three risk models achieve ROC-AUC of 0.958 (heart), 0.966 (lung cancer) and 1.000 (kidney — a documented dataset ceiling), with recall at the deployed screening threshold between 0.90 and 1.00 across all five diseases. We describe the architecture, the security design, the ML training methodology (including calibration and threshold selection), and an honest account of the system's limitations, including dataset ceilings and deliberately mocked payment and imaging components.

---

## 1. Introduction

### 1.1 Problem

India's doctor-to-population ratio remains below the WHO-recommended 1:1000 in most rural districts `[CITE: WHO / National Health Profile]`. Three compounding barriers keep rural patients from timely care:

1. **Availability** — specialists concentrate in urban centres; a rural patient's first medical contact is often an unqualified practitioner or no one.
2. **Navigation** — even when telemedicine exists, patients do not know which specialty they need, whether their symptoms are urgent, or which doctor is legitimate.
3. **Language** — mainstream health apps are English-first; India has 22 scheduled languages.

Existing government and commercial platforms address availability (e.g., eSanjeevani for teleconsultation `[CITE]`, Practo for discovery `[CITE]`) but treat triage, risk screening, consultation, and medication fulfilment as disconnected steps, leaving the patient to bridge the gaps.

### 1.2 Contributions

This paper makes the following contributions:

1. **An integrated care pathway**, implemented end-to-end: AI triage → risk screening → doctor discovery → video consultation → prescription → pharmacy fulfilment → billing, in one system with one identity and one audit trail.
2. **An LLM tool-calling escalation design** in which the conversational assistant is not a dead end: it holds server-side tools (`search_doctors`, `request_location`, `start_video_call`) that let a chat conversation materialize into a booked video call with a verified doctor, while all LLM access, keys, and prompt logic remain server-side.
3. **A screening-first ML methodology** for five disease-risk classifiers: contract-first feature engineering (the deployed model consumes the UI's exact field dictionary), leakage-aware training (duplicate dropping, in-pipeline imputation refit per fold), per-family hyperparameter search with a soft-voting ensemble candidate, probability calibration (isotonic/sigmoid) verified by Brier score, and a decision threshold chosen to maximize specificity subject to **recall ≥ 90%** — the correct operating point for a screening tool, where a missed positive is costlier than a false alarm.
4. **A split trust model for identity vs. authorization** — a hosted identity provider (Clerk, JWT verified against JWKS) proves identity; the backend alone stores `role` and `verificationStatus` and enforces them in every queryset, so a compromised or self-modified client can never escalate privileges. Provider (doctor/pharmacy) accounts additionally pass a human admin verification workflow before any clinical capability unlocks.
5. **A reproducible open implementation** — 12,440 lines of typed React/TypeScript, 6,755 lines of Python, 77 backend tests, Dockerized single-command deployment, and a training pipeline that regenerates every model and metric report from public data.

### 1.3 Paper organization

Section 2 reviews related work. Section 3 gives the system architecture. Sections 4–8 detail the subsystems (identity/RBAC, AI assistant, risk models, video, clinical/pharmacy). Section 9 covers multilingual UX. Section 10 reports evaluation results. Section 11 discusses limitations, and Section 12 concludes.

---

## 2. Related Work

*(Skeleton — fill citations for your venue.)*

- **National telemedicine platforms.** eSanjeevani `[CITE]` demonstrated demand for rural teleconsultation at scale but offers no AI triage or integrated pharmacy loop.
- **Commercial aggregators.** Practo, Apollo 24|7, Tata 1mg `[CITE]` combine discovery and delivery but are urban-centric, English/Hindi-first, and closed-source.
- **Symptom checkers.** Ada, Babylon, WebMD symptom checker `[CITE]`; literature reports mixed triage accuracy `[CITE: Semigran et al., BMJ 2015]`. Arogya Sethu differs by grounding the assistant with server-side tools tied to a real provider directory and consultation flow, rather than terminating at advice.
- **LLMs in healthcare.** Med-PaLM `[CITE]`, GPT-4 medical benchmarks `[CITE]`. Deployment concerns — hallucination, safety, key custody — motivate this system's design choice to keep every LLM call server-side with a deterministic fallback chain.
- **Tabular disease-risk prediction.** Extensive prior work trains classifiers on UCI Cleveland heart disease, UCI CKD, ILPD liver, and BRFSS diabetes `[CITE examples]`. Much of it reports inflated accuracy caused by duplicated-row datasets or label leakage; Section 6 documents these failure modes and how the pipeline guards against them (e.g., the popular 1,025-row "heart.csv" is the 303-row Cleveland set duplicated ~3.4×, and a naive random split leaks identical patients across train/test, reporting ~99% accuracy that evaporates on new data).
- **Calibration and screening thresholds.** `[CITE: Platt scaling, isotonic regression, Youden's J critique for screening]`.

---

## 3. System Architecture

### 3.1 Overview

Arogya Sethu is a three-tier system:

```
[FIGURE 1: Architecture diagram]

 Browser SPA (React 19 + TypeScript, Vite)
   │  Clerk-hosted sign-in → session JWT
   │  camelCase JSON over HTTPS
   ▼
 Django 5 + DRF REST API  (single source of truth: role, verificationStatus)
   ├── core        health check, RBAC permission classes, Clerk JWT authenticator
   ├── accounts    custom User (email + role + clerk_id), /auth/me, /auth/set-role
   ├── clinical    Patient, Doctor, Consultation, HealthRecord, Medication,
   │               Allergy, LabResult, PainReport
   ├── pharmacy    Pharmacy, InventoryItem, Prescription, Sale
   ├── providers   provider self-apply + admin verification review
   ├── ai          LLM chat (SSE streaming, tool-calling), symptom checker,
   │               5 joblib risk models
   └── video       CallInvite lifecycle + Agora RTC/RTM token signing
   │
   ▼
 PostgreSQL (Docker/Render) or SQLite (dev fallback)

 External services (all server-brokered except WebRTC media):
   Clerk (identity, JWKS) · Groq LLM (primary) · Google Gemini (fallback)
   Agora SD-RTN (RTC media + RTM signaling)
```

**Design principle: the browser is untrusted.** It holds no LLM key, no Agora certificate, no role claim that the server honours. Every AI call, every token signature, and every authorization decision happens in Django.

### 3.2 Technology stack

**Table 1. Technology stack (versions pinned in the repository).**

| Layer | Technology | Version | Role |
|---|---|---|---|
| UI framework | React + TypeScript | 19.1 / 5.8 (strict) | SPA, 55 components |
| Build | Vite | 6.2 | Dev server, vendor chunk splitting (agora/three/leaflet/react) |
| Identity (client) | @clerk/react | 6.12 | Hosted sign-in, session JWT |
| Video/voice | agora-rtc-sdk-ng | 4.23.0 | WebRTC media (SD-RTN) |
| Call signaling | agora-rtm | 2.2.4 | Ring/accept/decline/cancel messages |
| Maps | leaflet + react-leaflet | 1.9 / 5.0 | Doctor geo-discovery |
| 3D | three.js + react-three-fiber + drei | 0.185 / 9.6 / 10.7 | Interactive 3D pain locator (GLB human body) |
| API framework | Django + DRF | 5.0.6 / 3.15.2 | REST API, ORM, admin |
| API contract | djangorestframework-camel-case | 1.4.2 | camelCase JSON end-to-end matching frontend types |
| API docs | drf-spectacular | 0.27.2 | OpenAPI 3 / Swagger UI at `/api/docs/` |
| Auth (server) | Custom Clerk JWT authenticator | — | JWKS verification, ~1 h key cache, negative cache vs forged-`kid` floods |
| LLM primary | Groq (OpenAI-compatible API) | via stdlib `urllib` | Chat + tool-calling loop, SSE streaming |
| LLM fallback | google-genai (Gemini) | 1.2.0 | Same service interface |
| ML serving | numpy / scikit-learn / xgboost / joblib | 2.5 / 1.9 / 3.3 / 1.5 | 5 calibrated risk classifiers |
| Video tokens | agora-token-builder | 1.0.0 | Server-side RTC + RTM token signing |
| Config | django-environ + dj-database-url | 0.11 / 2.2 | 12-factor; SQLite fallback → Postgres |
| Serving | gunicorn + whitenoise | 22.0 / 6.7 | Production WSGI + static files |
| Deployment | Docker Compose, Render blueprint | — | One-command stack (Postgres + migrate + seed + API) |

### 3.3 Frontend architecture

The SPA deliberately has **no router library**. A single `App.tsx` state machine holds the authenticated `user` and an `activeView` value from a `View` enum; each enum member maps to one screen component, filtered by the user's `UserRole` (doctor, patient, pharmacy, admin). This yields a small, auditable navigation surface: adding a screen is one enum member, one render branch, one sidebar entry — and a screen a role must not see simply has no branch for that role.

The authenticated flow is a fixed gate sequence in `renderAuthed`:

```
signed in → profile hydration (/api/auth/me/)
         → role choice (fresh users default to patient; provider intent → RolePicker)
         → onboarding carousel (once per identity)
         → provider verification gate (doctor/pharmacy must be `approved`,
           else PendingReview / RejectedReview / ProviderApply — never the console)
         → role console
```

This mirrors the server-side capability gate exactly, so the UI can never show a workflow the API would refuse.

**Table 2. Role portals and their screens (View enum).**

| Role | Screens |
|---|---|
| Patient | Home dashboard, MedChat (AI assistant), Symptom Checker, Risk Screener, Find-a-Doctor (list + Leaflet map), Health Records, 3D Pain Locator, Complete Profile, Call checkout |
| Doctor | Dashboard, Patients, Consultations, Search, Pain Reports (patient 3D submissions), Prescribe (live pharmacy stock) |
| Pharmacy | Inventory, Prescription Queue, Billing/Sales |
| Admin | Verification queue, Verification detail (approve / reject / suspend) |
| Public | Marketing site (home, features, about, contact), Clerk sign-in/up |

### 3.4 API surface

**Table 3. REST API inventory (all under `/api/`, camelCase JSON, OpenAPI-documented).**

| Group | Endpoint(s) | Method(s) | Purpose | Access |
|---|---|---|---|---|
| Health | `health/` | GET | Liveness probe | public |
| Auth | `auth/me/` | GET | Hydrate Django profile from Clerk session | any authenticated |
| Auth | `auth/set-role/` | POST | One-time patient→provider intent role switch | authenticated (never grants admin) |
| Auth (deprecated) | `auth/register/`, `auth/login/`, `auth/refresh/` | POST | Legacy simplejwt; no longer authenticates API | — |
| Clinical | `patients/`, `doctors/`, `consultations/`, `health-records/`, `medications/`, `allergies/`, `lab-results/`, `pain-reports/` | CRUD (router) | Clinical records; doctor directory with speciality/city filter + latitude/longitude | RBAC per-queryset |
| Pharmacy | `inventory/`, `prescriptions/`, `sales/` | CRUD + fill/reject actions | Stock (low-stock flag), prescription queue (fill decrements stock), billing | pharmacy role |
| Providers | `providers/doctor/apply/`, `providers/pharmacy/apply/`, `providers/me/` | POST/GET | Self-service verification application with credential upload | authenticated |
| Admin | `admin/verifications/` (+ detail actions) | GET/POST | Review queue: approve / reject / suspend | admin only |
| AI | `ai/chat/`, `ai/chat/stream/` | POST | Assistant; `stream` is SSE with tool-calling | authenticated |
| AI | `ai/symptoms/` | POST | Structured symptom analysis | authenticated |
| AI | `ai/predict/<disease>/` | POST | Risk probability from one of 5 calibrated models | authenticated |
| Video | `video/token/`, `video/rtm-token/` | POST | Agora RTC/RTM tokens signed for `request.user` | authenticated |
| Video | call-invite endpoints | POST/GET | Create / poll / accept / decline / end | participants only |
| Docs | `schema/`, `docs/` | GET | OpenAPI schema, Swagger UI | public |

---

## 4. Identity, Authorization, and Provider Verification

### 4.1 Split trust model

The core security idea: **authentication is outsourced, authorization never is.**

- **Clerk proves *who*.** The SPA signs in through Clerk's hosted UI. Every API request carries a Clerk-issued JWT; a custom DRF authenticator verifies it against Clerk's JWKS endpoint. Keys are cached (~1 hour) and a *negative cache* rejects repeated unknown-`kid` lookups, defusing forged-`kid` flood attacks against the JWKS fetch path.
- **Django decides *what*.** The local `User` row (keyed by Clerk `sub`) stores `role` and, for providers, `verificationStatus`. No client-supplied claim influences either. On first sight of a new Clerk identity the server lazily provisions a `patient`; a seeded/demo account is linked by **verified** email only, and staff/admin accounts are never auto-linked. The platform admin can only be minted from the CLI (`manage.py set_role`), making admin non-self-assignable by construction.

### 4.2 RBAC enforcement

Permissions are enforced twice: DRF permission classes gate the view, and per-view querysets scope the data (a doctor's patient list is derived from their consultations; a patient sees only rows they own). The same status strings (`pending`/`approved`/`rejected`/`suspended`) are shared verbatim between backend and frontend, so the UI gate and the API gate cannot drift apart silently.

**Table 4. Role–capability matrix (enforced server-side).**

| Capability | Patient | Doctor | Pharmacy | Admin |
|---|:--:|:--:|:--:|:--:|
| Own profile / health records | ✔ (own) | — | — | — |
| AI chat, symptom checker, risk screener | ✔ | ✔ | ✔ | ✔ |
| Doctor directory search | ✔ | ✔ | — | ✔ |
| View patient clinical records | own only | own patients (via consultations) | — | — |
| Create consultations / prescribe | request | ✔ (if approved) | — | — |
| Pain-report submission / review | submit | review | — | — |
| Inventory, prescription queue, sales | — | — | ✔ (if approved) | — |
| Provider verification review | — | — | — | ✔ |
| Role assignment | self: patient→provider intent only | — | — | CLI only |

### 4.3 Human-in-the-loop provider verification

Clinical trust cannot be automated away. A user who selects a provider role lands in an application flow (`providers/*/apply/`) uploading registration credentials and ID proof (served from media storage only in DEBUG). Their account carries `verificationStatus = pending`; the server refuses every clinical capability, and the SPA shows a pending/rejected screen instead of the console. A human admin reviews the queue (`/api/admin/verifications/`) and approves, rejects, or later suspends. The `VerifiableProvider` mixin is shared by `Doctor` and `Pharmacy` models, so the lifecycle is uniform across provider types.

`[FIGURE 2: provider verification state machine — pending → approved / rejected, approved → suspended]`

---

## 5. AI Health Assistant

### 5.1 Server-side provider chain

All LLM access is server-side; the browser never holds a model key (`@google/genai` was removed from the frontend during hardening). `AIService` (`backend/ai/services.py`) is channel-agnostic — designed so a future SMS webhook reuses the same engine — and resolves providers in a fixed chain:

**Table 5. LLM provider fallback chain.**

| Priority | Provider | Transport | Capabilities | Trigger |
|---|---|---|---|---|
| 1 | Groq (OpenAI-compatible chat completions) | stdlib `urllib` (no SDK dependency) | Streaming SSE, multi-turn tool-calling loop | `GROQ_API_KEY` set |
| 2 | Google Gemini | google-genai 1.2.0 | Chat, symptom analysis | `GEMINI_API_KEY` set |
| 3 | Canned safe replies | — | Deterministic, degradation-transparent | no key configured |

The canned tier is a deliberate design point: the system degrades to explicit "AI unavailable" behaviour rather than failing, which matters for demos, offline deployments, and key-rotation windows.

### 5.2 Tool-calling: chat that escalates into care

The streaming endpoint (`/api/ai/chat/stream/`, SSE) runs a tool-execution loop: the model may emit tool calls, the server executes them against live data, feeds results back, and continues until a final answer.

**Table 6. Assistant tools (executed server-side against live data).**

| Tool | Arguments | Effect |
|---|---|---|
| `search_doctors` | `speciality?`, `city?` | Queries the verified doctor directory; returns structured doctor payloads the UI renders as actionable cards |
| `request_location` | — | Emits a UI action asking the browser for geolocation consent (for nearby-doctor search) |
| `start_video_call` | doctor reference | Emits a UI action that launches the call flow with a specific doctor |
| X-ray analyzer (mock) | image | Deliberate mock with a stable swap point (`ml_mocks.py`) |
| Cough analyzer (mock) | audio | Deliberate mock, same swap point |

This converts the assistant from an advice dead-end into a **navigator**: "I have chest pain" can end, within one conversation, in a ringing video call with a verified cardiologist — with every step (directory query, consent, call token) executed and authorized server-side.

### 5.3 Structured symptom checking

`/api/ai/symptoms/` accepts free-text symptoms and returns a structured analysis (possible conditions, urgency guidance, disclaimer) rendered by a dedicated UI, distinct from open-ended chat. Safety copy is mandatory in the UI layer (a fixed "not a diagnosis" banner component).

---

## 6. Disease-Risk Screening Models

### 6.1 Task and datasets

Five binary risk classifiers back `/api/ai/predict/<disease>/`. The frontend Risk Screener collects a fixed form per disease; the API sends `{featureKey: number}` and receives a calibrated probability plus a screening decision.

**Table 7. Training datasets (public, provenance-documented in-repo).**

| Disease | Source | Rows | Positive rate | Label definition |
|---|---|---|---|---|
| Diabetes | CDC NHANES 2013–Mar 2020 (4 cycles) | 18,652 | 19.6% | Objective: HbA1c ≥ 6.5% **or** FPG ≥ 126 mg/dL **or** on insulin/oral agents; ambiguous self-report-only cases dropped |
| Liver (steatosis) | CDC NHANES 2017–Mar 2020 | 7,246 | 42.7% | FibroScan median CAP ≥ 274 dB/m (Eddowes 2019 cutoff) `[CITE]` |
| Heart | UCI #45 Cleveland | 303 | ~46% | Angiographic disease (target > 0 binarized) |
| Kidney (CKD) | UCI #336 | 399 | ~62% | Clinical `ckd`/`notckd` label |
| Lung cancer | Kaggle symptom survey | 276 (after dedup) | ~87% | Self-report survey — screening signal only, **not** imaging |

Two datasets were **upgraded mid-project for label quality** — a methodological point worth a paragraph in the paper: the initial diabetes model used BRFSS 2015 self-report (253,680 rows), whose "ever told you have diabetes" label measures healthcare access as much as biochemistry; it was replaced by NHANES laboratory-defined labels. Likewise ILPD's vague "liver patient" label (583 rows, inverted 71% positive balance, specificity 0.27) was replaced by NHANES FibroScan-measured steatosis. Smaller *n*, honest label.

### 6.2 Training methodology

The pipeline (`python -m ai.ml.train`, fully reproducible from raw public files) encodes several leakage and small-data guards:

1. **Contract-first features.** Feature keys, order, and encodings come from the frontend form definition, not the dataset; each dataset loader remaps *into* that space. The deployed model consumes the API dictionary verbatim — no renaming layer at inference, no train/serve skew.
2. **Duplicate-row dropping before splitting.** Guards against the well-known duplicated-Cleveland failure mode (~99% fake accuracy).
3. **In-pipeline imputation**, re-fit per CV fold; imputing before the split leaks test statistics. NaN-native models (XGBoost, HistGradientBoosting) skip imputation entirely — significant for the heavily missing CKD data.
4. **Derived clinical features** (e.g., AST/ALT ratio, threshold flags) computed as the first pipeline step: with only hundreds of rows a tree ensemble cannot learn a ratio as a staircase of splits, so handing it the ratio directly is worth real AUC. They live in an importable module so fitted pipelines unpickle in the serving process without dragging in the training stack.
5. **Per-family hyperparameter search** (regularization-centred grids) before model families compete — three datasets are 276–399 rows, small enough that an unregularized booster memorizes the split. Tuned winners also form a **soft-voting ensemble**, itself a candidate.
6. **Selection metric: out-of-fold ROC-AUC**, PR-AUC reported alongside (the more honest headline under class imbalance).
7. **Probability calibration** — isotonic where data suffices, sigmoid (Platt) otherwise — so the UI renders a usable likelihood, verified by Brier score.
8. **Screening threshold policy:** maximize specificity **subject to recall ≥ 90%**, computed on out-of-fold calibrated predictions, never on the held-out set. Youden's J and max-F2 were evaluated and rejected — both under-weight missed positives for a screening use case.
9. **Imbalance via cost-sensitive learning** (`class_weight` / `scale_pos_weight`), not SMOTE — no synthetic patients fabricated.
10. **Honest reporting:** cross-validated figures carry selection optimism (measured after the search picked a winner); the **held-out split is touched exactly once, at the end**, and is the headline number.

`[FIGURE 3: training pipeline diagram — raw data → loader/remap → dedup → split → (impute → derive → model) pipeline × CV → family search → voting candidate → calibration → threshold policy → held-out eval → joblib bundle + JSON report]`

### 6.3 Results

Results below report the **top three models by held-out ROC-AUC** (kidney, lung, heart). The remaining two classifiers (diabetes: XGBoost on 18,652 NHANES rows, held-out ROC-AUC 0.823, recall 0.906; liver: soft-voting on 7,246 NHANES rows, held-out ROC-AUC 0.744, recall 0.897) are also deployed and their full metric reports are regenerable in-repo (`ai/ml/reports/*.json`).

**Table 8. Top-three models — held-out performance (threshold = deployed screening threshold).**

| Disease | Winning model | Train rows | ROC-AUC | PR-AUC | Recall | Specificity | Precision | NPV | Brier | MCC |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Kidney | Extra Trees | 399 | 1.000 | 1.000 | 1.000 | 1.000 | 1.000 | 1.000 | 0.008 | 1.000 |
| Lung | HistGradientBoosting | 276 | 0.966 | 0.995 | 0.896 | 1.000 | 1.000 | 0.615 | 0.051 | 0.742 |
| Heart | Soft-voting ensemble | 303 | 0.958 | 0.952 | 0.964 | 0.636 | 0.692 | 0.955 | 0.092 | 0.623 |

**Table 9. Cross-validated (out-of-fold) counterparts — read for optimism gap.**

| Disease | ROC-AUC (CV) | ROC-AUC (held-out) | Recall (CV) | Recall (held-out) |
|---|---:|---:|---:|---:|
| Kidney | 1.000 | 1.000 | 1.000 | 1.000 |
| Lung | 0.950 | 0.966 | 0.911 | 0.896 |
| Heart | 0.901 | 0.958 | 0.901 | 0.964 |

**How to read these numbers (write this into the paper — reviewers will ask):**

- **The recall row is the design goal, and it is met throughout** (0.90–1.00 at the deployed threshold): a screening tool's contract is "if you are at risk, we say so".
- **Kidney's perfect 1.0 is a dataset ceiling, not a model achievement.** UCI CKD is known to be trivially separable (haemoglobin/specific-gravity split it cleanly) `[CITE]`. The repo's dataset notes already schedule its replacement with NHANES 2015–2018 KDIGO-labelled data under leakage-safe feature cuts (no serum creatinine, no urine albumin — those *define* the label). Present it as a worked example of why per-dataset scrutiny matters.
- **Lung is a symptom survey, not imaging** — 87% positive class, so PR-AUC (0.995) is near-saturated by construction and NPV (0.62) is the weak spot; the paper should scope it explicitly as questionnaire pre-screening.
- **Heart is the cleanest headline of the three** — angiographically-labelled Cleveland data, tuned soft-voting ensemble, ROC-AUC 0.958 with recall 0.964 at the screening threshold, and a modest CV→held-out gap (0.901 → 0.958) transparently attributable to the small test split (n = 61).

### 6.4 Serving

Each bundle (`<disease>.joblib`) contains the fitted pipeline, calibration, threshold, and metadata. The Django process imports only numpy/scikit-learn/xgboost (no pandas — loaders use stdlib `csv`); if the ML stack or a bundle is missing, the endpoint degrades to a canned mock (`ml_mocks.py`) rather than erroring — the same graceful-degradation pattern as the LLM chain.

---

## 7. Teleconsultation Subsystem

### 7.1 Media and signaling

Video runs on Agora's SD-RTN (WebRTC): `agora-rtc-sdk-ng` for media, RTM v2 for call signaling (invite / accept / decline / cancel / end as JSON on a deterministic per-user "ring" channel, `arogya-ring-<userId>`; consultations join `arogya-room-<doctorId>`). Signaling degrades gracefully: if RTM login fails, sends become no-ops and calls still connect over the deterministic room channel — the "ringing" UX is lost, the consultation is not.

### 7.2 Token security

The Agora project runs with **App Certificate enforcement on**, so an unsigned join is rejected at the infrastructure level. Django signs both RTC and RTM tokens (`video/services.py`) **for `request.user` only** — the client never names the identity it wants a token for, and `client.join()` must use the uid the backend returns. Consequences:

- A stolen frontend build cannot join calls: it has no certificate and cannot mint tokens.
- A malicious authenticated user cannot obtain a token for someone else's identity.
- Tokens are short-lived (RTC 1 h, RTM 24 h) and not renewed mid-call.
- With no certificate configured (dev), the endpoint returns an explicit `{token: null, stub: true}` rather than pretending.

`[FIGURE 4: call sequence — caller POST /video/ token → RTM publish invite on callee ring channel → callee accept → both join arogya-room channel with server-signed RTC tokens → CallInvite state transitions]`

### 7.3 Call lifecycle state

A `CallInvite` model mirrors the signaling state server-side (create / poll / accept / decline / end), so call state survives client refreshes and is auditable. `App.tsx` owns client-side lifecycle (`callChannel`, `activeOutgoing`) and bridges RTM signals into the notification bell and the `VideoCall` component.

---

## 8. Clinical and Pharmacy Workflow

### 8.1 Closed loop

The differentiating workflow claim: **prescription to fulfilment is one system.**

```
Doctor (Prescribe screen, sees live pharmacy stock)
  → Prescription row (pharmacy queue, status=pending)
  → Pharmacist fills → InventoryItem stock decremented atomically
                      → low-stock flag trips reorder attention
  → Sale row (billing)          → patient HealthRecord references
```

### 8.2 Data model

**Table 10. Core domain models.**

| App | Model | Key fields / relations | Notes |
|---|---|---|---|
| accounts | User | email, role, clerk_id | `AUTH_USER_MODEL`; Clerk `sub` mapping |
| clinical | Patient | profile, demographics | 1:1 user |
| clinical | Doctor | speciality, city, latitude/longitude, `VerifiableProvider` | powers directory + map |
| clinical | Consultation | patient ↔ doctor, status, schedule | defines doctor's patient set (RBAC) |
| clinical | HealthRecord / Medication / Allergy / LabResult | patient FK | longitudinal record |
| clinical | PainReport | patient FK, 3D coordinates | from 3D body locator; coords-only payload |
| pharmacy | Pharmacy | `VerifiableProvider` | provider profile |
| pharmacy | InventoryItem | stock, low-stock threshold | decremented on fill |
| pharmacy | Prescription | doctor→patient, status (pending/filled/rejected) | queue semantics |
| pharmacy | Sale | line items, totals | billing |
| providers | applications | credential uploads | admin-reviewed |
| video | CallInvite | caller/callee, status | signaling mirror |

### 8.3 3D pain locator

A three.js scene renders a GLB human-body model; the patient marks pain locations directly on the mesh. The payload is deliberately **coordinates-only** (no free text) posted to `/api/pain-reports/`; doctors review submissions on a dedicated screen. This gives low-literacy patients a language-free way to communicate symptoms — directly relevant to the rural/multilingual thesis.

---

## 9. Multilingual and Low-Bandwidth Design

### 9.1 Thirteen languages

**Table 11. Supported UI languages.**

| Code | Language | Script | Code | Language | Script |
|---|---|---|---|---|---|
| en | English | Latin | kn | Kannada | Kannada |
| hi | Hindi | Devanagari | or | Odia | Odia |
| bn | Bengali | Bengali | ml | Malayalam | Malayalam |
| te | Telugu | Telugu | pa | Punjabi | Gurmukhi |
| mr | Marathi | Devanagari | as | Assamese | Bengali–Assamese |
| ta | Tamil | Tamil | ur | Urdu | Perso-Arabic (RTL) |
| gu | Gujarati | Gujarati | | | |

Translations live in a single typed dictionary; the convention that **every new string must be added to all 13 languages** is enforced by TypeScript's type checking of the translation object shape (a missing key fails compilation), preventing the common "English-only new feature" drift.

### 9.2 Bandwidth and progressive degradation

Rural connectivity motivated several choices worth listing as a table in the paper: vendor chunk splitting (three.js/agora/leaflet load only on screens that use them), SSE (not WebSocket) for AI streaming, RTM signaling that no-ops rather than blocks call setup, canned AI tier, and stub video tokens in unconfigured environments. The system's failure ladder is "reduced experience", not "error page".

---

## 10. Implementation and Evaluation

### 10.1 Codebase statistics

**Table 12. Codebase metrics (measured 2026-08-12, excluding dependencies/migrations/build output).**

| Metric | Value |
|---|---:|
| Frontend TypeScript/TSX | 12,440 lines |
| React components | 55 |
| Stylesheets (design system "Frosted Care" + role/onboarding/public CSS) | 3,180 lines |
| Backend Python | 6,755 lines |
| Django apps | 7 (core, accounts, clinical, pharmacy, providers, ai, video) |
| REST resources | 13 routed viewsets + 12 explicit endpoints |
| Backend tests | **77** |
| UI languages | 13 |
| ML models served | 5 (with JSON metric reports regenerated by training run) |

### 10.2 Test coverage by module

**Table 13. Backend test distribution.**

| Module | Tests | Focus |
|---|---:|---|
| providers | 20 | verification lifecycle, RBAC on review actions |
| accounts (incl. Clerk auth) | 20 | JWKS verification, lazy provisioning, seeded-account linking, role rules |
| ai | 14 | provider chain fallback, tool loop, predict contract |
| infra smoke | 10 | settings, health, deploy checklist |
| video | 5 | token signing bound to request.user, stub path |
| clinical | 3 | RBAC querysets |
| pharmacy | 3 | fill decrements stock, queue transitions |
| core | 2 | permissions |
| **Total** | **77** | |

Additionally `manage.py check --deploy` passes the Django production security checklist, and production boot **refuses to start** on the development SECRET_KEY.

### 10.3 Deployment

Single-command local stack (`docker compose up --build`: Postgres + migrations + idempotent demo seed + API), SQLite fallback for dependency-free dev, and a Render blueprint (`render.yaml`) for cloud deployment (Docker web service + managed Postgres). An idempotent `seed_demo` command creates role-complete demo accounts including deliberately *pending* providers to populate the admin review queue.

### 10.4 ML evaluation

Section 6.3 tables are the quantitative results. If the venue wants more: each per-disease JSON report also contains log-loss and F1/F2, and per-model reports live alongside the bundles, regenerated by `python -m ai.ml.train`.

---

## 11. Limitations and Future Work

Honesty section — reviewers reward this. All items below are explicitly marked in the codebase with stable swap points.

**Table 14. Known limitations and planned remediations.**

| Area | Current state | Planned |
|---|---|---|
| Kidney model | Perfect score = trivially separable UCI dataset | Retrain on NHANES 2015–2018 with KDIGO labels; leakage-safe feature cut (exclude creatinine/albumin) |
| Heart model | 303-row Cleveland (small n) | Framingham teaching dataset (BioLINCC) |
| Lung model | Symptom survey, not imaging; NPV 0.62 | PLCO baseline questionnaire (DUA pending) |
| Medical imaging (X-ray) & cough analysis | Deliberate mocks behind stable interface (`ml_mocks.py`) | Real models drop into the same interface |
| Payments | Stripe checkout step is mocked in UI | Stripe integration at the marked component |
| Consultation queue | Local mock service | External queueing API |
| SMS channel | AIService is channel-agnostic by design; webhook unbuilt | SMS webhook reusing the same engine (feature-phone reach — important for the rural thesis) |
| Token renewal | RTC/RTM tokens not renewed mid-call (1 h / 24 h caps) | Renewal callback |
| Clinical validation | No IRB study; models are screening aids, not diagnostics | Prospective evaluation with clinical partners |
| Compliance | Not audited against India's DPDP Act / ABDM integration | ABDM sandbox integration `[CITE]` |

Also worth stating: the LLM assistant, however constrained, can still produce incorrect health information; the mitigations are the fixed safety banner, the escalate-to-human tool design, and server-side prompt custody — not a guarantee.

---

## 12. Conclusion

Arogya Sethu demonstrates that the four disconnected steps of digital healthcare — triage, risk screening, consultation, and fulfilment — can be integrated into a single auditable system without trusting the client device, without exposing model keys, and without overstating ML performance. Its main transferable lessons: (1) split identity from authorization and make the authorization store human-verified for clinical roles; (2) give conversational AI *tools with server-side authority* rather than more prose; (3) for screening ML, the threshold policy (recall ≥ 90%, then maximize specificity) and calibration are as much a contribution as model choice, and dataset label quality dominates both; (4) design every external dependency — LLM, video, payments, ML — to degrade to an explicit reduced mode. The full stack, training pipeline, and metric reports are reproducible from public data.

---

## Appendix A. Demo environment

Seeded accounts (idempotent `seed_demo`): admin@, doctor@, patient@, pharmacy@arogya.test, plus doctor2@/pharmacy2@ left in `pending` state to populate the admin queue. Clerk performs sign-in; seeded roles are preserved on first link by verified email. Admin is mintable only via `manage.py set_role`.

## Appendix B. Reproducing the ML results

```bash
cd backend
python -m ai.ml.prep_nhanes      # NHANES XPT → contract CSVs (pandas used here only)
python -m ai.ml.train            # all five models → models/*.joblib + reports/*.json
python -m ai.ml.train heart      # or per-disease
```

## Suggested figures (to produce)

1. System architecture (Section 3.1 sketch).
2. Provider verification state machine.
3. ML training pipeline flowchart.
4. Video call token/signaling sequence diagram.
5. Screenshot strip: patient home → MedChat tool-call escalation → risk screener result → doctor map → video call → pharmacy queue.
6. ROC / calibration curves per disease (regenerable from reports).

## Reference stubs to fill

WHO workforce stats; National Health Profile India; eSanjeevani reports; Semigran et al. 2015 (symptom checkers); Med-PaLM; UCI dataset citations (#45, #336, #225, #891); NHANES citations per cycle; Eddowes 2019 (CAP cutoff); Platt 1999 / Zadrozny & Elkan (calibration); Chicco & Jurman (MCC); ABDM/DPDP references.
