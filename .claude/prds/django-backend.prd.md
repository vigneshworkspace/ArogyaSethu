# Arogya Sethu — Django Backend (Rural Telehealth)

## Problem
Rural India has too few doctors, and patients often travel far or skip care entirely. Arogya Sethu aims to connect rural patients to doctors and pharmacies remotely — but today it's a polished React UI with **no real backend**: login just picks a role with no account, every list (patients, doctors, consultations, inventory, prescriptions) is hardcoded mock data that resets on refresh, nothing is private to a user, and the Gemini AI + Agora video keys sit exposed in the browser. Without a backend the product can't authenticate real people, save anything, isolate one patient's records from another's, serve AI guidance, or grow toward the low-connectivity / low-literacy access channels (SMS, offline) the mission depends on.

## Evidence
- Codebase inspection: `data/mockData.ts` hardcodes all patients, doctors, consultations, and 30 inventory items; `App.tsx` `handleLogin` accepts any role with no credential check; no API client or backend calls exist.
- Prior session analysis (2026-06-06): "absence of real database, missing persistence, mock-only prescription queue" identified as the launch blocker.
- Owner vision (this session): rural-India telehealth for low-connectivity, low-literacy users; AI reachable over SMS for feature phones; offline-tolerant; open-source/low-cost stack; CHW-assisted adoption.
- Rural-access need (preference for in-person care, doctor scarcity, intermittent connectivity): **Assumption — needs validation via a CHW pilot + field user research.**

## Users
- **Primary**: Rural patient with limited connectivity and possibly low digital literacy — needs to reach a doctor and basic health guidance without traveling, ideally even from a feature phone (SMS, future phase).
- **Doctor**: Reviews patients and consultations, takes remote video calls — sees only their own patients.
- **Pharmacy**: Manages drug inventory and fills the prescription queue.
- **Community Health Worker (CHW)**: Assists/onboards patients during pilots (role + tooling deferred to a later phase, but kept in mind).
- **Demo audience**: SIH judges / portfolio reviewers needing to see it work end-to-end from a fresh clone.
- **Not for**: Real clinical/production use, emergencies, or as a diagnostic authority. Demo/portfolio build — no real PHI, no HIPAA/DISHA compliance in scope. AI gives guidance, not diagnosis.

## Hypothesis
We believe a **complete Django REST backend (auth, per-user data, channel-agnostic multilingual AI, video) with a one-command Docker setup, architected so SMS and offline access can be added without rework** will **turn the static mock UI into a credibly working, secure, rural-ready telehealth product** for **rural patients, doctors, and pharmacies — and for the owner demoing it**.
We'll know we're right when **a reviewer opens a live public URL, logs in with a demo account, completes a doctor–patient video consult, every React screen loads live data with zero mock imports, one user cannot read another's records, AI answers in the patient's language through a reusable engine, and every endpoint is browsable in auto-generated docs.**

## Success Metrics
| Metric | Target | How measured |
|---|---|---|
| Mock data removed | 0 imports of `data/mockData.ts` remain in shipped screens | Code search after frontend cutover |
| One-command run | `docker compose up` → working app + DB, no manual steps | Fresh-clone run on a clean machine |
| Demo login works | 3 seeded accounts (doctor, patient, pharmacy) log in immediately | Manual login per role |
| Role isolation | A patient requesting another patient's record is denied (403) | Manual/API cross-user test |
| Multilingual AI | AI answers correctly in EN / HI / ES via one reusable engine | Manual test per language |
| API coverage | 100% of endpoints in auto-generated docs, success on happy path | Swagger/OpenAPI UI + Postman |
| Secrets hidden | Gemini & Agora keys never reach the browser | Inspect network payloads / bundle |
| Live & clickable | Public URL opens, demo login works, no install needed | Open the deployed link on another machine |
| Headline flow works live | Doctor–patient video consult connects on the deployed app | Two browsers, demo doctor + patient, video connects |

## Scope
**MVP** — Online-first Django REST backend giving the existing React app full feature parity, built so the rural-access channels can extend it later:
- **Accounts & auth** — signup + login; roles Doctor / Patient / Pharmacy; seeded demo accounts (one per role, known passwords) for instant demos.
- **Role-based access control** — data private per user: patient sees only their own records/consultations; doctor sees only their patients; pharmacy sees the queue/inventory.
- **Clinical data persistence** — Patients, Doctors (Free/Busy/Unavailable status + speciality/city search), Consultations (planned/in-progress/completed, complaint, notes), and **Health Records** (visit history + Medications + Allergies — new entities the current `types.ts` lacks; the Health Records screen needs them to go live).
- **Pharmacy persistence** — Inventory (stock, brand, price, low-stock threshold) and Prescription Queue.
- **Channel-agnostic multilingual AI engine** — MedChat + Symptom Checker answered server-side via Gemini, key hidden, responses in the patient's language (EN/HI/ES). Exposed as a reusable service the in-app endpoints call now and a future **SMS webhook** can call unchanged. Responses include a "this is guidance, not a diagnosis — consult a doctor" safeguard.
- **Video enablement** — backend issues secure Agora tokens; persists call invitations with create / poll-incoming / accept-decline endpoints (replaces the in-browser mock).
- **Frontend cutover** — React wired to the backend; all mock-data screens load live data.
- **API docs** — auto-generated, browsable OpenAPI/Swagger documentation.
- **One-command run** — Docker Compose brings up backend + PostgreSQL, runs migrations, seeds demo data.
- **Live deployment** — backend + frontend hosted on a free tier behind a public URL a reviewer can open with no install; secrets held server-side in the host's env.
- **Portfolio polish** — README with architecture diagram, screenshots/GIF of the headline flow, and the "try it" demo accounts; the live link front-and-center.

**Headline demo (polish first):** a doctor–patient **video consult** — log in as the demo patient, call the demo doctor, video connects on the deployed app. The build order prioritizes the auth → video slice so this ships and deploys early.

**Out of scope (MVP) — see Roadmap**
- SMS AI channel — designed-for now, built next phase.
- Offline-first IndexedDB + sync — online-first MVP; sync is a later phase.
- WebRTC migration — keeping Agora for the MVP (no frontend rewrite).
- CHW role + pilot tooling, real clinical use / HIPAA / DISHA compliance, payments/booking, native mobile, password-reset emails. (Free-tier deploy IS in scope; a paid/production-grade hosting setup is not.)
- The separate `project-bolt-sb1-puwfdyy6/` Supabase tree — out of scope; this targets the root Arogya Sethu app only.

## Delivery Milestones
<!-- Business outcomes, not engineering tasks. /plan turns each into a plan. -->
<!-- Status: pending | in-progress | complete -->

Demo-first order — the auth→video slice ships the headline early, then deploys; CRUD/AI fill in behind it.

| # | Milestone | Outcome | Status | Plan |
|---|---|---|---|---|
| 1 | Skeleton + run + deploy pipeline | `docker compose up` starts Django + PostgreSQL, serves an API, auto docs reachable; a live public URL is up (empty API) | in-progress | `.claude/plans/django-backend.plan.md` |
| 2 | Accounts, auth & roles | Signup + login; 3 seeded demo accounts; authenticated, role-aware requests | pending | — |
| 3 | **Headline: video consult slice** | Agora token + REST call-invite (create/poll/accept); demo patient calls demo doctor, video connects — deployed live | pending | — |
| 4 | Clinical data + RBAC | Patients, doctors (search/status), consultations, **Health Records (visits + medications + allergies)** persist; users see only what they may | pending | — |
| 5 | Pharmacy data | Inventory + prescription queue persist and update | pending | — |
| 6 | Multilingual AI engine | MedChat + Symptom Checker via a reusable, language-aware engine; Gemini key hidden; SMS-ready | pending | — |
| 7 | Frontend cutover | React reads/writes live backend; zero mock-data imports remain | pending | — |
| 8 | Portfolio polish | README + architecture diagram + headline-flow GIF + demo accounts; live link finalized | pending | — |

## Roadmap (post-MVP — mission phases, designed-for now)
<!-- Not MVP. Listed so the MVP architecture leaves room for them. -->
- **Phase 2 — SMS AI channel**: an SMS gateway webhook wraps the Milestone-5 AI engine so feature-phone users text symptoms and get replies in local language. *No internet/smartphone needed.*
- **Phase 3 — Offline-first sync**: IndexedDB write-queue on the frontend + backend change-log / conflict-resolution endpoints for intermittent rural connectivity.
- **Phase 4 — WebRTC migration**: replace Agora with peer-to-peer WebRTC + Django signaling to remove per-minute cost.
- **Phase 5 — CHW role + pilot tooling**: assisted onboarding, training-friendly flows, adoption tracking.

## Open Questions
- [ ] Auth token mechanism (JWT vs session vs DRF token) — defer to `/plan`; requirement is "secure auth for a Vite SPA, reusable by a future SMS channel".
- [ ] SMS gateway choice for Phase 2 (e.g. India-friendly provider vs Twilio) — defer; MVP only needs the AI engine to be channel-agnostic.
- [ ] Does a Doctor login map 1:1 to the searchable `Doctor` directory entry, or are login-identity and bookable-doctor separate concepts?
- [ ] Seed volume — reuse existing 6 patients / 8 doctors / 30 meds, or generate a larger realistic rural dataset?
- [ ] Deploy target later (cloud host for a live pilot) or is local Docker the final portfolio target?

## Risks
| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| Low adoption — preference for in-person care | High | High | CHW-led pilot for trust + training; design for low literacy (multilingual, simple flows) |
| Data sync integrity on intermittent networks (future phase) | High | High | Online-first MVP defers it; Phase 3 builds robust change-log/conflict sync |
| Sustainable funding to pay doctors/pharmacists | Medium | High | Pursue grants + government/NGO partnerships (business-model track, outside backend build) |
| AI gives unsafe/over-confident medical advice | Medium | High | "Guidance not diagnosis" disclaimer in every AI response; steer to a real doctor; no prescribing |
| Agora per-minute cost conflicts with low-cost rural goal | Medium | Medium | Accepted for MVP; Phase 4 WebRTC migration removes it |
| "Full parity" scope is large for a fast MVP | High | Medium | Milestones independently shippable; AI/video can trail core CRUD without blocking a working demo |
| Data-model drift between TS `types.ts` and Django models | Medium | Medium | Treat `types.ts` as the contract; mirror field names; verify at cutover |
| Docker-first slows iteration on Windows | Medium | Low | `manage.py` commands (migrate, seed, runserver) also work in a plain venv for the inner loop |

---
*Status: DRAFT — requirements only. Implementation planning pending via /plan.*
