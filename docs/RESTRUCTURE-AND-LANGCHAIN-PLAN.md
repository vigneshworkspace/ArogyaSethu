# Monorepo restructure + LangChain agent — plan

**Date:** 2026-08-02
**Status:** approved scope, blocked on workflow `wxtsbscvt` finishing
**Supersedes:** PRD §3 (repository layout) only. Every other PRD section stands.

---

## 0. Why this document exists

Two things are being done at once and they interact:

1. The web SPA and the Expo app live in **two divergent working trees of the same
   git repo** (`stable` and `flow-stitch`). They must become one tree with an
   obvious folder structure.
2. The chatbot is implemented **twice**, differently, in two languages. It becomes
   one LangChain/LangGraph agent service that both frontends call.

Doing (2) without (1) means writing the agent into a tree that is about to move.
Doing (1) without (2) means moving two chatbots instead of deleting one.

---

## 1. Current state — measured, not assumed

| | `stable` tree (primary workspace) | `flow-stitch` tree (`~/Desktop/arogya-fs`) |
|---|---|---|
| Frontend | Vite React SPA **at repo root** | Expo RN under `app/` |
| Django apps | accounts, ai, clinical, config, core, pharmacy, **providers**, video | accounts, **adminportal**, ai, clinical, config, core, pharmacy, video |
| Gateway | absent | `gateway/` (FastAPI) |
| Uncommitted | ~60 files | 167 files |

**Neither Django tree is a superset of the other.** This is a real merge:

*Only on `stable`:* `providers` app · `PainReport` · `VerifiableProvider` /
`VerificationStatus` · `ai/tools.py` (Gemini function-calling) ·
`ChatStreamView` SSE · `PredictView` · `tests/factories.py` · `pytest.ini` ·
`conftest.py` · `.coveragerc`

*Only on `flow-stitch`:* `adminportal` app · `Appointment` ·
`AvailabilitySlot` · `TriageSession` · `XrayScreening` · `UrgencyLevel` ·
`PaymentMode` · `SlotStatus` · Clerk JWT auth · real Agora token minting

*Both, divergent:* `clinical/migrations/0003_*` and `0004_*` are **different
migrations with the same numbers**. They cannot be interleaved.

---

## 2. Target structure

```
arogya-sethu/
├── apps/
│   ├── web/                  # Vite React SPA          (was: repo root)
│   └── mobile/               # Expo React Native       (was: app/)
├── services/
│   ├── api/                  # Django 5 + DRF          (was: backend/)
│   └── gateway/              # FastAPI + LangChain     (was: gateway/)
├── packages/
│   └── shared/               # cross-runtime contracts (was: shared/)
│       ├── rules/redflags.v1.yaml        # single source; synced, not copied
│       ├── vectors/triage-vectors.v1.json
│       └── types/                        # urgency levels, wire shapes
├── eval/                     # vignette harness
├── infra/                    # docker-compose.yml, render.yaml, Dockerfiles
├── docs/
└── models-registry/          # artifact manifests (artifacts gitignored)
```

**Why `apps/` + `services/`:** the split that matters is *who deploys it*.
`apps/` are client bundles, `services/` are long-running processes with their own
Dockerfile and env. `packages/shared` is neither — it is compiled/copied into both.

**Deliberately NOT introducing** an npm workspace, Turborepo, Nx, or a Python
monorepo tool. Two JS apps with disjoint dependency trees and two Python services
with disjoint venvs do not need a build orchestrator; they need directories.
Add one only when a genuinely shared JS package appears.

---

## 3. Move plan

Ordering matters — path references break silently otherwise.

1. **`git mv` tracked files** (preserves history; do NOT copy-then-delete).
   Untracked files move with the OS.
2. **Web SPA out of the root.** Highest-churn step: `App.tsx`, `index.tsx`,
   `index.html`, `components/`, `services/`, `data/`, `styles/`, `types.ts`,
   `vite.config.ts`, `tsconfig.json`, `package.json`, `public/` → `apps/web/`.
   Root keeps only: `README.md`, `.gitignore`, `docs/`, `infra/`, `CLAUDE.md`.
3. **Path references to fix** (each one gets verified by an actual build):
   - `apps/web/vite.config.ts` — `manualChunks`, root, `publicDir`
   - `apps/web/tsconfig.json` — `paths`, `include`
   - `apps/mobile/tsconfig.json` + `metro.config.js` — `@/*` alias, `assetExts`,
     the `src/web-stubs/native-noop.js` resolver path
   - `services/api/config/settings.py` — `BASE_DIR`, `STATIC_ROOT`, `MEDIA_ROOT`
   - `infra/docker-compose.yml` — every build context and volume
   - `infra/render.yaml` — `dockerfilePath`, `dockerContext`
   - `apps/mobile/scripts/sync-rules.mjs` — now syncs **from**
     `packages/shared/rules/` **to** both consumers, and CI fails on drift
   - `services/gateway/rules/` — becomes a sync target, not a source
   - `.github/workflows/*` if present
4. **Verify each move by building**, not by reading:
   `apps/web`: `npm run build` · `apps/mobile`: `npx tsc --noEmit` +
   `npx expo export --platform web` · `services/api`: `manage.py check` +
   `manage.py test` · `services/gateway`: `pytest` + uvicorn boot ·
   root: `docker compose config`

---

## 4. Django union merge

Target `services/api` is the **union** of both trees.

| App | Source | Notes |
|---|---|---|
| `accounts` | flow-stitch + stable's `set_role` | Clerk `clerk_id`, role, admin CLI-only |
| `core` | union | Clerk auth **and** `VerifiableProvider` / `VerificationStatus` |
| `clinical` | union | + `PainReport`, `Appointment`, `AvailabilitySlot`, `TriageSession`, `XrayScreening` |
| `pharmacy` | union | + `Sale`, `SaleItem`, `Pharmacy` as `VerifiableProvider` |
| `providers` | stable | provider apply + admin verification review |
| `adminportal` | flow-stitch | stats, users, triage log, model status board |
| `ai` | union | `risk.py`, `services.py`, `tools.py`, SSE — then **thinned**, see §5 |
| `video` | flow-stitch | real Agora token minting (not the stub) |

### Migrations

`clinical/0003_*` and `0004_*` exist on both branches with different content.
Interleaving them is not possible.

**Decision: squash to a fresh initial migration set per app.** This is a
portfolio project whose only data is produced by `seed_demo`; there is no
production database whose history must be preserved, and a hand-reconciled
migration graph would be a permanent source of confusion for a reviewer reading
the repo. Cost: **the dev database must be dropped and reseeded.** That is the
whole cost, and it is paid once.

Verification is `makemigrations --check --dry-run` reporting nothing missing,
then a full `manage.py test`, then `seed_demo` on an empty database.

---

## 5. LangChain agent service

### 5.1 Where it lives, and what dies

One agent, in `services/gateway/agent/`. Both frontends call it.

Deleted as part of this: the browser→Gemini path is already gone; Django's
`ai/services.py::_generate_with_tools` and `ai/tools.py` stop being the chatbot
and are reduced to what only Django can do (`risk.py`, the symptom checker).
`POST /api/ai/chat/stream/` becomes a thin deprecation proxy to the gateway so
the web SPA does not hard-break mid-migration, and is removed after.

```
services/gateway/
├── agent/
│   ├── graph.py      # LangGraph state machine: the assistant loop
│   ├── tools.py      # @tool defs — every one forwards the caller's JWT
│   ├── llm.py        # provider factory: Gemini | local MedGemma | stub
│   ├── prompts.py
│   └── guards.py     # output guardrails (§5.4)
└── triage/           # UNCHANGED deterministic orchestrator
```

### 5.2 The safety line — non-negotiable

**The LangChain agent does not assign urgency levels.**

L1 red-flag scanning runs on every utterance **before** the agent is invoked,
deterministically, with no model in the loop and no network. The level floor
(`RED > YELLOW > GREEN > BLUE`, may only rise) stays in
`triage/orchestrator.py`. The agent may *call* triage as a tool and may *report*
its result; it may never author the level, and no tool returns a level the
orchestrator did not produce.

This is the one property of the product a clinician would actually check. An
agent framework whose whole purpose is to let an LLM decide what happens next is
exactly the thing that erodes it by accident, so it is stated here as a
constraint rather than left to be inferred.

### 5.3 Tools

Every tool calls Django with **the caller's own Clerk JWT**, so the agent can
never read or write more than the user can. No service-account token, ever.

| Tool | Django endpoint | Notes |
|---|---|---|
| `search_doctors` | `GET /api/doctors/match/` | speciality + city + pincode ranking |
| `check_doctor_availability` | `GET /api/doctors/{id}/slots/` | the availability check |
| `book_appointment` | `POST /api/appointments/` | 409 → re-offer another slot, never retry blind |
| `list_my_appointments` | `GET /api/appointments/` | |
| `cancel_appointment` | `PATCH /api/appointments/{id}/` | |
| `check_pharmacy_stock` | `GET /api/pharmacies/stock/` | |
| `list_my_prescriptions` | `GET /api/prescriptions/` | |
| `get_my_health_records` | `GET /api/health-records/` | |
| `assess_risk` | `POST /api/predict/{disease}/` | carries `stub` through to the UI |
| `triage_urgency` | *(in-process)* | wraps the deterministic orchestrator |
| `request_location` | *(client action)* | returns a UI directive, no server call |
| `start_video_call` | *(client action)* | returns a UI directive |

Tool-round cap of 4, mirroring the existing Django implementation. Every tool
result is schema-validated before it re-enters the model context.

### 5.4 Guardrails

- Never diagnose. Never name a drug or a dosage.
- The "guidance, not a diagnosis" disclaimer is appended by code, not by prompt —
  a prompt-level disclaimer is one jailbreak away from absent.
- On `RED`, **no booking CTA** is emitted, by code. Emergency guidance only.
- `usedStub` propagates from every tool through to the response so the existing
  DEMO MODE badge keeps working. A stub must never be presentable as a result.

### 5.5 Degradation ladder

`Gemini (key present)` → `local MedGemma via llama.rn` (mobile, offline, consented)
→ `canned cautious YELLOW stub`. **Never an error.** The journey completes on a
laptop with zero API keys; it is simply, visibly, labelled as a stub.

### 5.6 Wire contract

`POST /v1/chat/stream` (SSE) keeps its existing events so the finished mobile
client needs no change:

```
event: token   {"text": "..."}          # incremental assistant text
event: tool    {"name": "...", "status": "running|done"}   # NEW, additive
event: result  {...TriageResult...} | {"followUpQuestion": "..."}
```

`event: tool` is additive — an unknown event name is ignored by the existing
client parser, so old and new clients both work during the migration.

---

## 6. Execution order

Each step is verified by a command before the next begins.

| # | Step | State |
|---|---|---|
| 1 | Branch `restructure/monorepo` off `stable` | ✅ done |
| 2 | Web SPA root → `apps/web/`, verified by a real build | ✅ done |
| 3 | `backend/` → `services/api/` | ⛔ blocked, see below |
| 4 | `infra/` (docker-compose, render.yaml) | ⛔ blocked on 3 (relative build contexts) |
| 5 | Mobile + gateway + eval in from `arogya-fs` | ⛔ blocked on workflow `wxtsbscvt` |
| 6 | Django union merge; migrations squashed; tests + `seed_demo` green | after 5 |
| 7 | LangChain agent in the gateway; tools tested against live Django | after 6 |
| 8 | Rewire both frontends to the gateway; Django chat becomes a proxy shim | after 7 |
| 9 | Full-stack browser smoke: triage → search → availability → booking | after 8 |

**Why step 3 is blocked and not merely pending:** the running workflow's
`backend:pain-report` agent was pointed at *this* tree's `backend/` as its
reference implementation for `PainReport`. Moving the directory out from under a
live reader breaks it — and on Windows the open handles make the rename fail
outright anyway (`fatal: renaming 'backend/accounts' failed: Permission denied`).
A partial move was made and fully reverted. Step 3 resumes when the workflow ends.

### Done in step 2, worth recording

`git mv` throughout, so every file moved with rename detection intact
(`R`/`RM` in `git status`) rather than as delete+add.

`vite.config.ts` and `tsconfig.json` needed **no changes** — every path in them
was already `__dirname`- or `./`-relative.

One pre-existing bug surfaced: `agora-rtm@2.2.4` peer-pins
`agora-rtc-sdk-ng` to exactly `4.23.0`, while `package.json` floated `^4.24.0`.
Both `npm install` and `npm ci` failed with `ERESOLVE`, meaning this tree had
only ever installed under `--legacy-peer-deps`. Pinned RTC to `4.23.0` (the app
uses only core APIs — `createClient`, `createMicrophoneAudioTrack`,
`createCameraVideoTrack`, `setLogLevel`, `disableLogUpload` — all present in
4.23), so a clean `npm install` now works with no flag. Bump both together.

Verified: `npx tsc --noEmit` exit 0; `npm run build` → 2420 modules, all
manual chunks (agora / three / leaflet / react / vendor) intact.

## 7. What this cannot fix

Needs the user, in every scenario: Clerk publishable key + a JWT template named
`backend` · Gemini API key · the ML artifacts (tree ONNX, Swin, HeAR, MedGemma
GGUF) · a real vignette dataset · an Android device or emulator for Agora video.
