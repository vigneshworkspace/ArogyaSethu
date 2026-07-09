# Arogya Sethu v3 — Detailed Technical PRD

**Date:** 2026-07-07
**Status:** Approved design, pending implementation plan
**Supersedes:** Conceptual PRD v1.0 (WHAT/WHY). This document is the complete HOW.
**Audience:** Any implementer (human or AI) should be able to build the system from this document alone, without asking clarifying questions.

---

## 0. One-liner

An **Expo React Native Android app** (primary frontend; the existing React web SPA is kept as an online-only secondary, §22) where a patient describes symptoms by **chat (works offline, AI on-device)** or **voice (online, FastRTC)**, a **three-layer triage brain** assigns one of four color-coded urgency levels (RED / YELLOW / GREEN / BLUE), and the app **finds and books the right available doctor nearby** — with **on-device X-ray screening** and **on-device cough analysis** as clinical tools, a **FastAPI AI Gateway** for voice and LLM proxying, and the **existing Django backend** as the single source of truth for all shared data.

---

## 1. Decisions already made (do not re-litigate)

| # | Decision | Choice |
|---|----------|--------|
| D1 | Product surfaces | TWO frontends. Primary: new Expo React Native app, Android-first — full feature set including offline triage and on-device models. Secondary: the EXISTING React web SPA is kept as an online-only frontend, wired to the same backends opportunistically (Stage 8, stretch) — it never blocks the mobile roadmap and feature parity is NOT required. |
| D2 | Auth | Clerk is the ONLY auth system. `@clerk/clerk-expo` in the app; both backends verify Clerk JWTs via JWKS. `djangorestframework-simplejwt` is removed. |
| D3 | Backend split | Django (existing, kept) = data + RBAC + booking + pharmacy + Agora tokens. New FastAPI "AI Gateway" = FastRTC voice + Gemini proxy. |
| D4 | Voice | FastRTC on the gateway, online-only. NOT on-device. Offline users get text triage. |
| D5 | Privacy rule | X-ray images, cough audio, and symptom feature vectors are processed ON-DEVICE ONLY and never uploaded. No server endpoint may accept them. |
| D6 | LLM (triage Layer 3) | Hybrid: online → Gemini via gateway proxy (API key never in the app); offline → fine-tuned MedGemma 4B GGUF via llama.rn, loaded only after user consent. |
| D7 | ML/DL artifacts | User delivers later: decision-tree ONNX, Swin X-ray ONNX, HeAR cough ONNX + head, MedGemma GGUF. Until then every slot runs a clearly-labeled stub. Adapter contracts in §9 are FROZEN. |
| D8 | Doctor "nearby" | City + pincode matching (no lat/lng in v3). |
| D9 | Doctor video calls | Keep Agora (RN SDK). Finish real token minting in Django. |
| D10 | STT/TTS for voice | FastRTC defaults — Moonshine (STT), Kokoro (TTS) — behind adapter interfaces for later multilingual swap. |
| D11 | Build vs reuse | Prefer an existing library/OSS component whenever its integration cost is below build cost; never import a platform to avoid a small feature (e.g. no Odoo/ERPNext for the POS §23). Every job plan must flag tasks where an existing package replaces custom code. |

---

## 2. Goals and non-goals

### Goals

1. Full main journey on a phone: symptom → triage → urgency color → doctor match → book or video call.
2. Offline text triage (airplane-mode demo) with the full brain on-device.
3. Health-data privacy by architecture (D5).
4. Every model slot pluggable: artifact drops in with zero code change (§9).
5. Vignette-based evaluation with agreement, under-triage rate, and consistency numbers.

### Non-goals (v3)

- iOS build. Web/mobile feature parity (web is online-only, no offline LLM, wired as stretch). Medical certification. Final diagnosis. SMS channel. Hospital EHR integration. Lat/lng geo. Multilingual voice (adapters exist; engines are future work). Assistant-requested cough capture mid-conversation (standalone tool only in v3).

---

## 3. Repository layout (monorepo)

```
arogya-sethu/
├── app/                      # NEW — Expo React Native app (the product)
│   ├── app/                  # expo-router file-based routes (see §7)
│   ├── src/
│   │   ├── api/              # typed clients for Django + Gateway
│   │   ├── auth/             # Clerk wrappers, role gate
│   │   ├── triage/           # orchestrator, L1 rules, feature state (TS)
│   │   ├── models/           # on-device model manager + adapters (§9)
│   │   ├── voice/            # WebRTC client for gateway /voice
│   │   ├── video/            # Agora call screens
│   │   ├── sync/             # offline outbox (§14)
│   │   ├── components/       # shared UI
│   │   └── i18n/             # translations (port from web repo data/translations.ts)
│   ├── assets/rules/redflags.v1.yaml
│   ├── app.json  eas.json  package.json
├── backend/                  # EXISTING Django — modified per §11
├── gateway/                  # NEW — FastAPI AI Gateway (§12)
│   ├── main.py               # FastAPI app + FastRTC mount
│   ├── auth.py               # Clerk JWKS verification dependency
│   ├── triage/               # server orchestrator (mirrors app/src/triage logic)
│   │   ├── orchestrator.py  redflags.py  tree_model.py  llm.py  prompts.py
│   ├── voice/handler.py      # FastRTC ReplyOnPause handler
│   ├── rules/redflags.v1.yaml  # same file as app copy (sync by script)
│   ├── requirements.txt  Dockerfile
├── eval/                     # NEW — vignette harness (§16)
├── models-registry/          # artifact manifests + (gitignored) artifact files
├── docs/
├── docker-compose.yml        # db + backend + gateway
└── (existing React web SPA stays at repo root — kept as the secondary,
     online-only frontend; upgraded per §22, never blocking mobile stages)
```

---

## 4. System architecture

```
┌──────────────────────────────────────────────────────┐
│ Expo RN app (Android, dev-client — NOT Expo Go)      │
│                                                      │
│  Clerk Expo SDK ── session cached (secure store)     │
│                                                      │
│  ON-DEVICE (never uploaded):                         │
│   • L1 red-flag rules (pure TS + YAML)               │
│   • L2 decision tree (onnxruntime-react-native)      │
│   • Swin X-ray classifier (onnxruntime-react-native) │
│   • HeAR cough encoder+head (onnxruntime-react-native)│
│   • MedGemma 4B GGUF via llama.rn (offline L3 only)  │
│                                                      │
│  react-native-webrtc ──────────► Gateway /voice      │
│  Agora RN SDK ─────────────────► Agora cloud (video) │
│  fetch + Clerk JWT ────────────► Django & Gateway    │
└──────────────────────────────────────────────────────┘
            │                              │
            ▼                              ▼
┌───────────────────────┐   ┌──────────────────────────────┐
│ Django Core API :8000 │◄──┤ FastAPI AI Gateway :8001     │
│ (single source of     │   │  POST /v1/chat/stream (SSE)  │
│  truth; Postgres)     │   │   └─ orchestrator + Gemini   │
│ accounts/clinical/    │   │  /voice (FastRTC WebRTC)     │
│ pharmacy/booking/     │   │   └─ Moonshine→orch→Kokoro   │
│ triage-sessions/admin │   │  GET /health (model status)  │
│ Agora token minting   │   │  Server copies: L1 + L2      │
└───────────────────────┘   └──────────────────────────────┘
     Both verify Clerk JWTs via Clerk JWKS (cached).
     Gateway → Django calls forward the USER'S JWT (RBAC preserved).
     Gateway is stateless: no DB, no file storage.
```

---

## 5. Authentication (Clerk) — exact implementation

### 5.1 Clerk dashboard setup (manual, one-time)

1. Create Clerk application "Arogya Sethu". Enable email+password and Google sign-in.
2. Create a JWT template named `backend`. Add custom claims so provisioning has what it needs and long voice sessions don't outlive the token:
   - `"metadata": "{{user.public_metadata}}"` (carries `role`)
   - `"email": "{{user.primary_email_address}}"`, `"name": "{{user.full_name}}"`
   - **Token lifetime: 3600 s** (default ~60 s is shorter than a 900 s voice session; see §10.1).
3. Create 4 demo users; set `publicMetadata` on each: `{"role": "patient"}`, `{"role": "doctor"}`, `{"role": "pharmacy"}`, `{"role": "admin"}`. **Record each demo user's Clerk user id (`user_...`)** — `seed_demo` writes these into the local rows' `clerk_id` (§11.3) so demo login links deterministically by id, NOT by email.
4. Record: Publishable key (app), Secret key (backends, for role-admin API), JWKS URL `https://<clerk-domain>/.well-known/jwks.json`, Issuer.

### 5.2 App side

- Wrap root layout in `<ClerkProvider publishableKey=... tokenCache={SecureStore-based cache}>`.
- Sign-in / sign-up screens use Clerk Expo components.
- Every API call: `const token = await getToken({ template: 'backend' })` → header `Authorization: Bearer <token>`.
- Role read from `user.publicMetadata.role` (fallback `patient`). Role decides which portal route group loads (§7).
- Offline: Clerk caches the session; `user` object is available without network after first login. API calls are online-only anyway; offline mode needs only identity + role, both cached.

### 5.3 Django side

- New app-level auth class `core/authentication.py::ClerkJWTAuthentication`:
  1. Read Bearer token.
  2. Fetch JWKS from `CLERK_JWKS_URL` (cache 1 h in memory; refetch on unknown `kid`).
  3. Verify RS256 signature, `iss == CLERK_ISSUER`, `exp`, `nbf` (use `PyJWT[crypto]`).
  4. Extract `sub` (clerk user id) and `metadata.role`.
  5. `User.objects.get_or_create(clerk_id=sub, defaults={email, name, role})`; if role claim ≠ stored role, update stored role (Clerk is authoritative). **Link by `clerk_id` ONLY — never auto-match an existing row by email** (email-based linking is an account-takeover vector: anyone registering a Clerk account with a seeded email would inherit that row). Demo rows are pre-linked in `seed_demo` via the recorded Clerk ids (§11.3); every other authenticated user gets a fresh row.
- Set as the only class in `REST_FRAMEWORK.DEFAULT_AUTHENTICATION_CLASSES`. Delete simplejwt from settings, urls, and requirements. Delete login/register/refresh endpoints; keep `GET /api/auth/me/`.
- New deps: `PyJWT[crypto]==2.*`, `cryptography`. Removed: `djangorestframework-simplejwt`.

### 5.4 Gateway side

- `auth.py::verify_clerk_jwt` FastAPI dependency — same verification steps; returns `{clerk_id, role, raw_token}`. `raw_token` is forwarded on any Django call the gateway makes on the user's behalf.

### 5.5 Role management

- Admin portal calls Django `POST /api/admin/users/{id}/role/ {"role": "doctor"}`; Django (checking caller role == admin) calls Clerk Backend API (`CLERK_SECRET_KEY`) to update `publicMetadata.role`, then mirrors locally.

---

## 6. The four urgency levels (canonical definitions)

| Level | Meaning | Patient-facing text (English source string; i18n via app/src/i18n) |
|-------|---------|--------------------------------------------------------------------|
| RED | Emergency | "This may be an emergency. Seek immediate medical care or call for help now." |
| YELLOW | Urgent | "You should see a doctor today or as soon as possible." |
| GREEN | Routine | "You should see a doctor in the next few days." |
| BLUE | Self-care | "This looks safe to manage at home for now. See a doctor if it gets worse." |

Ordering for safety comparisons: `RED > YELLOW > GREEN > BLUE`. "Never downgrade" means: once a layer sets level L, no later layer may output a level < L.

---

## 7. Expo app — screens and navigation (expo-router)

Route groups by role; a `RoleGate` component reads Clerk role and redirects to the right group after sign-in.

```
app/
├── (auth)/sign-in.tsx  sign-up.tsx
├── (patient)/
│   ├── index.tsx            # Patient home: big "Check my symptoms" (chat) +
│   │                        #   mic button (voice, disabled offline w/ hint),
│   │                        #   cough check card, upcoming appointments
│   ├── triage.tsx           # Chat triage UI (§8): message list, input,
│   │                        #   urgency result card, "Find a doctor" CTA
│   ├── voice.tsx            # Voice triage: connection state, live transcript,
│   │                        #   speaking indicator, interrupt by talking, end btn
│   ├── cough.tsx            # Record 5–10 s (expo-av), waveform, analyze btn,
│   │                        #   result card + disclaimer, "attach to my triage"
│   ├── doctors.tsx          # Match list (pre-filtered by specialtyHint if
│   │                        #   arriving from triage): card = name, speciality,
│   │                        #   hospital, city, rating, next free slot
│   ├── doctor/[id].tsx      # Profile + slot picker + "Book" + "Video call now"
│   ├── appointments.tsx     # Upcoming/past; join-call button when in window
│   ├── records.tsx          # Health records, past triage sessions, cough results
│   └── prescriptions.tsx    # Own prescriptions + status
├── (doctor)/
│   ├── index.tsx            # Today's appointments w/ triage summaries + urgency
│   ├── appointment/[id].tsx # Patient detail: triage transcript, records,
│   │                        #   cough result; actions: video call, prescribe
│   ├── xray.tsx             # Pick/shoot image → on-device Swin → result card
│   │                        #   (label + probability bars + disclaimer) →
│   │                        #   optional "save result to patient record"
│   ├── prescribe.tsx        # Medicine picker → stock check list (per pharmacy,
│   │                        #   qty) → select in-stock pharmacy → send
│   └── patients.tsx         # My patients (via consultations)
├── (pharmacy)/
│   ├── index.tsx            # Queue: pending prescriptions → fill / reject
│   └── inventory.tsx        # CRUD items, low-stock badge/filter
├── (admin)/
│   ├── index.tsx            # Stats: triage levels pie, red-flag count,
│   │                        #   bookings, fill rate
│   ├── users.tsx            # List + role assignment
│   ├── triage-log.tsx       # Sessions table: level, layer used, stub?, date
│   └── models.tsx           # Model status board (§9.4 states + versions)
├── settings.tsx             # Language picker, model downloads screen, sign out
└── call/[channel].tsx       # Agora video call screen (all roles)
```

Key app dependencies (pin exact versions during Stage 1 spike):
`expo` (SDK ≥ 52, dev-client build), `expo-router`, `@clerk/clerk-expo`, `expo-secure-store`, `onnxruntime-react-native`, `llama.rn`, `react-native-webrtc`, `react-native-agora`, `expo-av`, `react-native-audio-api` (decode recorded audio → 16 kHz mono PCM for HeAR; expo-av cannot record raw PCM on Android), `react-native-sse` (SSE client for gateway chat/result stream), `expo-image-picker`, `expo-file-system`, `expo-sqlite`, `expo-network`, `expo-device` (RAM gate §9.3), `js-yaml`.

---

## 8. Triage brain — exact behavior

One orchestrator implemented twice with identical logic and shared test vectors: TypeScript (`app/src/triage/`, used by chat) and Python (`gateway/triage/`, used by voice and eval). The YAML rules file and the ONNX tree artifact are byte-identical across both.

### 8.1 Conversation state

```ts
interface TriageState {
  sessionId: string;            // uuid v4, client-generated
  messages: {role: 'patient'|'assistant', text: string}[];
  features: Record<string, string|number|boolean>; // accumulated answers,
                                // keys defined by the tree artifact's manifest
  questionsAsked: number;       // hard cap 5
  levelFloor: 'RED'|'YELLOW'|'GREEN'|'BLUE'|null;  // highest level any layer set
  status: 'active'|'concluded';
}
```

### 8.2 Turn algorithm (every patient utterance)

```
1. L1 scan (redflags.v1.yaml) on the raw utterance text.
   HIT → conclude immediately:
     result = {level: RED, layerUsed: 'L1', redFlagHit: <rule id>}
     → emergency UI. STOP. (L2/L3 never run.)
2. Feature extraction: map utterance onto known feature keys.
   - Chat mode: cheap keyword/regex mapping for features the tree declares
     (manifest lists synonyms per feature); anything unmapped is left to L3.
   - Numeric answers to direct questions parsed directly.
3. L2 tree (if artifact loaded, else skip to 4):
   out = tree.predict(features)
   - out.followUpFeature != null AND questionsAsked < 5:
       ask that question (manifest provides question text per feature),
       questionsAsked++, WAIT for next utterance.
   - out.level != null AND out.confidence >= 0.8:
       conclude {level: max(out.level, levelFloor), layerUsed: 'L2'}.
   - else fall through to L3.
4. L3 LLM (hybrid — online Gemini via gateway, offline local MedGemma):
   Send system prompt (§8.4) + full message history + current features.
   Parse strict JSON. If followUpQuestion present AND questionsAsked < 5:
       ask it, questionsAsked++, WAIT.
   Else conclude {level: max(json.level, levelFloor), layerUsed: 'L3'}.
   JSON parse failure → one retry with "Return ONLY valid JSON."; second
   failure → conclude {level: max(YELLOW, levelFloor), layerUsed: 'fallback'}.
5. Whenever any layer proposes a level, levelFloor = max(levelFloor, level).
```

Question limit: after 5 assistant questions, the next pass MUST conclude (L3 is told "You must conclude now" in the user turn). Uncertain conclusion defaults to the more urgent candidate.

### 8.3 Red-flag rules file (`redflags.v1.yaml`) — format + starter content

```yaml
version: 1
rules:
  - id: chest-pain-radiating
    any: ["chest pain", "chest pressure", "chest tightness"]
    with_any: ["arm", "jaw", "shoulder", "crushing", "spreading"]
  - id: breathing-difficulty
    any: ["can't breathe", "cannot breathe", "trouble breathing",
          "difficulty breathing", "gasping", "shortness of breath at rest"]
  - id: stroke-signs
    any: ["face drooping", "slurred speech", "arm weakness",
          "sudden numbness", "sudden confusion", "worst headache of my life"]
  - id: severe-bleeding
    any: ["bleeding won't stop", "heavy bleeding", "coughing blood",
          "vomiting blood"]
  - id: unresponsive
    any: ["unconscious", "unresponsive", "fainted and not waking"]
  - id: suicidal
    any: ["want to die", "kill myself", "suicidal", "end my life"]
  - id: anaphylaxis
    any: ["throat closing", "tongue swelling", "severe allergic"]
  - id: seizure-now
    any: ["seizure", "convulsing", "fitting now"]
```

Matching: lowercase substring match of each phrase against the utterance; a rule fires if any `any` phrase matches AND (if `with_any` present) any of those also matches. The file is versioned; app and gateway bundle the same file; a sync script (`npm run sync-rules`) copies it from `app/assets/rules/` to `gateway/rules/` and CI fails if they differ. Hindi/regional phrase variants are added to the same file as the i18n effort matures (utterances arrive in the user's language).

### 8.4 L3 system prompt (verbatim; same for Gemini and MedGemma)

```
You are a medical triage assistant for Arogya Sethu. Your ONLY job is to
assign an urgency level to the patient's situation. You never diagnose and
never prescribe.

Levels (choose exactly one):
RED    = life-threatening emergency, immediate care
YELLOW = urgent, doctor today
GREEN  = routine, doctor within a few days
BLUE   = self-care at home for now

Safety rules (absolute):
1. When uncertain between two levels, ALWAYS choose the more urgent one.
2. NEVER output a level lower than {level_floor}.
3. You may ask at most ONE follow-up question per turn, and only if it
   materially changes the level. {questions_remaining} questions remain.
   If 0 remain, you MUST conclude.
4. Do not provide diagnosis, medication names, or dosages.

Known structured findings so far: {features_json}

Respond with ONLY this JSON, no other text:
{"level": "RED|YELLOW|GREEN|BLUE",
 "rationale": "<one plain-language sentence>",
 "followUpQuestion": "<string or null>",
 "specialtyHint": "<one of: General Physician, Cardiologist, Neurologist,
   Pediatrician, Dermatologist, Orthopedic, Gastroenterologist, Pulmonologist,
   ENT, Gynecologist or null>"}
```

### 8.5 Terminal result

```ts
interface TriageResult {
  sessionId: string;
  level: 'RED'|'YELLOW'|'GREEN'|'BLUE';
  rationale: string;
  specialtyHint: string | null;
  layerUsed: 'L1'|'L2'|'L3'|'fallback';
  redFlagHit: string | null;      // rule id
  usedStub: boolean;              // any stub involved
  llmMode: 'gemini'|'medgemma-local'|'none';
  transcript: {role, text}[];
  coughResultId?: string;         // if patient attached a cough check
  createdAt: string;              // ISO
}
```

UI: full-width color card (level color background, level word, rationale, advice text from §6). RED → emergency screen: advice + tel: link to emergency number (config `EMERGENCY_NUMBER`, default 112) + "I am safe now" dismiss. NO booking CTA on RED. YELLOW/GREEN → "Find a doctor" button carrying `specialtyHint`. BLUE → self-care note + "book anyway" link.

Persistence: online → `POST /api/triage-sessions/` immediately; offline → outbox (§14).

---

## 9. On-device models — manager and frozen contracts

### 9.1 Artifact manifest (one JSON per artifact, hosted alongside it)

```json
{
  "slot": "triage-tree | xray-swin | cough-hear | llm-medgemma",
  "name": "triage-tree",
  "version": "1.0.0",
  "files": [{"url": ".../triage_tree_v1.onnx", "sha256": "...", "bytes": 480000}],
  "minRamMb": 0,
  "input": { /* slot-specific, see below */ },
  "labels": { /* slot-specific */ },
  "questionText": { /* triage-tree only: featureKey -> question string */ },
  "synonyms": { /* triage-tree only: featureKey -> [phrases] for extraction */ }
}
```

Registry index: `GET {MODELS_BASE_URL}/index.json` → list of latest manifests. Hosted as static files (Django `/static/models/` in dev; any object storage in prod).

### 9.2 Frozen adapter contracts

**L2 triage tree** — `predict(features: Record<string, value>) → {levelProbs: {RED,YELLOW,GREEN,BLUE}, followUpFeature: string|null}`. Adapter derives `level = argmax`, `confidence = max prob`. Input vector construction order and encodings come from `manifest.input.featureOrder` + `manifest.input.encodings`. Runtime: onnxruntime (RN + Python).

**X-ray (Swin)** — `predict(imageUri) → {label: string, probabilities: Record<condition, number>, modelVersion, stub: false}`. Preprocess per manifest: resize to `input.size` (default 224×224), RGB, normalize with `input.mean/std`. Runtime: onnxruntime-react-native. On-device only.

**Cough (HeAR)** — `predict(audioUri) → {riskIndicators: Record<condition, number>, modelVersion, stub: false}`. Preprocess: decode to 16 kHz mono PCM, split into 2 s windows per manifest, encoder per window → mean-pool embeddings → head ONNX → sigmoid scores. On-device only.

**Offline LLM (MedGemma)** — GGUF Q4_K_M loaded via llama.rn; `chat(systemPrompt, messages) → string` with GBNF grammar constraining output to the §8.4 JSON schema. Context 2048, temperature 0.2, max output 256 tokens.

**Stub behavior (all slots):** stub returns schema-valid output with `"stub": true` plus fixed placeholder values (tree: confidence 0 → always falls through to L3; xray: `label: "stub-normal"`, flat probabilities; cough: flat 0.1 indicators; LLM: canned cautious YELLOW JSON). Every stub-derived UI card shows a "DEMO MODE — model not installed" badge. A stub can never be visually mistaken for a real result.

### 9.3 Model manager (app/src/models/manager.ts)

- States per slot: `not-downloaded → downloading(pct) → downloaded → loaded`, plus `stub` (no artifact published) and `unsupported` (device below `minRamMb`, checked via expo-device total memory).
- Download: only on user tap in Settings → "AI Models" screen; show size + min-RAM before confirming; Wi-Fi recommended warning above 100 MB; sha256 verified after download (mismatch → delete + error toast). Files under `FileSystem.documentDirectory + 'models/'`.
- The tree artifact (<1 MB) is auto-downloaded silently on first app launch when online (exception to the consent rule; it is not sensitive and tiny).
- Loading: lazy, on first use of the owning feature. MedGemma additionally requires the per-session consent prompt: shown when the user opens chat triage while offline and the artifact is downloaded — "No internet. Load offline AI (~2.6 GB RAM needed)? Your data stays on this phone." Decline → L1+L2-only mode (tree can still conclude; if it can't, app says "connect to internet for full analysis" and still applies levelFloor from L1/L2).
- Unload: LLM released when leaving triage; ONNX sessions kept (small).

### 9.4 Model status

`GET /health` on gateway reports server slots; the app Settings and admin `models.tsx` show device + server slots: `slot, state, version, stub?`.

---

## 10. Voice triage — FastRTC (gateway, online-only)

### 10.1 Gateway implementation

```python
# gateway/voice/handler.py (shape)
from fastrtc import Stream, ReplyOnPause, AdditionalOutputs, get_stt_model, get_tts_model
stt = get_stt_model()                   # moonshine
tts = get_tts_model(model="kokoro")
sessions: dict[str, Orchestrator] = {}  # webrtc_id -> per-connection state

def respond(audio, webrtc_id):
    orch = sessions.setdefault(webrtc_id, Orchestrator(mode="voice"))
    text = stt.stt(audio)
    yield AdditionalOutputs({"type": "transcript", "role": "patient", "text": text})
    reply = orch.turn(text)             # §8.2 algorithm, L3 = Gemini
    yield AdditionalOutputs({"type": "transcript", "role": "assistant", "text": reply.text})
    if reply.concluded:
        yield AdditionalOutputs({"type": "result", "result": reply.result_json})
    for chunk in tts.stream_tts_sync(reply.text):
        yield chunk

stream = Stream(
    handler=ReplyOnPause(respond, can_interrupt=True,
                         startup_fn=greet),   # greet(): TTS "Hi, tell me what's wrong."
    modality="audio", mode="send-receive",
    concurrency_limit=10, time_limit=900,
)
stream.mount(fastapi_app)               # exposes /voice signaling endpoints
```

- Auth: the app passes the Clerk JWT when negotiating the WebRTC offer (FastRTC mount exposes an HTTP offer endpoint — attach the same `verify_clerk_jwt` dependency).
- **Persistence is client-authoritative** (best practice — avoids the expired-forwarded-token problem): the gateway sends the concluded `TriageResult` to the app via `AdditionalOutputs`, and the APP persists it with `POST /api/triage-sessions/` using its own always-fresh Clerk token. The gateway MAY also best-effort persist with the forwarded JWT, but is not relied upon (the token can expire during a 900 s session). The §11.2 idempotent upsert by `sessionUuid` dedupes if both write.

### 10.2 App client (`app/src/voice/`)

- `react-native-webrtc`: getUserMedia(audio) → RTCPeerConnection → POST offer to `GATEWAY_URL/voice` per FastRTC signaling → play remote audio track; data channel messages (AdditionalOutputs) update transcript list and, on `type:"result"`, render the same urgency card as chat.
- Connection states surfaced: connecting / listening / assistant-speaking / concluded / error. Error or ICE failure → toast + offer text triage.
- Voice button disabled when `expo-network` reports offline, with hint "Voice needs internet — use chat instead."

---

## 11. Django backend — exact changes

### 11.1 Model changes (new migration set)

```python
# accounts.User: ADD
clerk_id = CharField(max_length=64, unique=True, null=True)
ROLE_CHOICES += [("admin", "Admin")]

# clinical.Doctor: ADD (NOTE: repo already has `user` FK with on_delete=CASCADE —
#   ALTER it to SET_NULL: losing a User row must NOT delete the doctor's clinical history)
pincode = CharField(max_length=10, blank=True)
rating = DecimalField(max_digits=2, decimal_places=1, default=4.0)
user = OneToOneField(User, null=True, blank=True, on_delete=SET_NULL)

# NEW clinical.AvailabilitySlot
doctor FK, date DateField, start_time TimeField, end_time TimeField,
status CharField choices free|booked (default free)
unique_together = (doctor, date, start_time)

# NEW clinical.Appointment
patient_user FK(User), doctor FK, slot OneToOne(AvailabilitySlot, null=True),
triage_session FK(TriageSession, null=True),
kind CharField choices scheduled|instant_video,
status CharField choices booked|completed|cancelled, created_at

# NEW clinical.TriageSession
user FK(User), session_uuid UUIDField(unique=True),   # idempotency key for sync
level CharField(4 choices), rationale TextField,
specialty_hint CharField(blank=True), layer_used CharField,
red_flag_hit CharField(blank=True), used_stub BooleanField,
llm_mode CharField, transcript JSONField,
cough_result JSONField(null=True), created_at

# NEW clinical.XrayScreening
doctor FK, patient FK(clinical.Patient, null=True),
label CharField, probabilities JSONField, model_version CharField, created_at
# NOTE: no image field — images never leave the device (D5).

# NEW pharmacy.Pharmacy   (OWNED BY JOB 1 — seed_demo needs it in Stage 1;
#   Job 7 consumes it. on_delete for user = SET_NULL, matching Doctor.user.)
name, city, pincode, user OneToOneField(User, null=True, on_delete=SET_NULL)

# pharmacy.InventoryItem: ADD pharmacy FK(Pharmacy), gst_percent DecimalField(4,2, default=12.00)
# pharmacy.Prescription: ADD pharmacy FK(Pharmacy), prescribed_by FK(User, null=True)

# NEW pharmacy.Sale  (POS billing, §23)
pharmacy FK(Pharmacy), bill_number CharField(unique=True),  # INV-{pharmacy_id}-{seq:05d}
prescription FK(Prescription, null=True), created_by FK(User),
customer_name CharField(blank=True), customer_phone CharField(blank=True),
payment_mode CharField choices cash|upi|card (default cash),
subtotal Decimal, tax_total Decimal, discount Decimal(default 0),
grand_total Decimal, created_at

# NEW pharmacy.SaleItem
sale FK(Sale), inventory_item FK(InventoryItem, on_delete=PROTECT),
item_name CharField,        # snapshot — bill survives item rename/delete
qty PositiveIntegerField, unit_price Decimal, gst_percent Decimal,
line_total Decimal          # qty*unit_price*(1+gst/100), server-computed
```

### 11.2 Endpoints (all under `/api/`, camelCase JSON preserved, Clerk auth)

| Method + path | Who | Behavior |
|---|---|---|
| `GET auth/me/` | any | Current user {id, name, email, role, clerkId} |
| `GET doctors/match/?speciality=&city=&pincode=` | patient | Doctors filtered by speciality (exact) and city (iexact); rank: has free future slot (soonest first) → rating desc. Response items include `nextFreeSlot`. |
| `GET doctors/{id}/slots/?from=&to=` | patient | Free slots in range |
| `POST appointments/` | patient | Body `{doctorId, slotId?, kind, triageSessionUuid?}`. Slot booking wrapped in `select_for_update`; already-booked → 409 `{"detail": "slot already booked"}`. `instant_video` needs no slot. |
| `GET appointments/` | patient/doctor | Own appointments (role-scoped queryset) |
| `POST video/token/` | patient/doctor | Body `{channel}` → real Agora RTC token via `agora-token-builder` (`RtcTokenBuilder.buildTokenWithUid`, uid 0, 1 h expiry). Requires appointment membership in that channel. Missing AGORA env vars → 503 `{"detail": "video not configured"}` (no more silent stub). |
| `POST triage-sessions/` | patient (or gateway w/ forwarded JWT) | Upsert by `sessionUuid` (idempotent for offline sync retries) |
| `GET triage-sessions/` | patient own; doctor: linked to own appointments; admin: all | |
| `GET pharmacies/stock/?medicine=&city=` | doctor | `[{pharmacyId, pharmacyName, city, quantity}]` where quantity > 0, name icontains |
| `POST prescriptions/` | doctor | Body includes `pharmacyId`; server re-checks stock > 0 for every item, else 400 `{"detail": "pharmacy out of stock", "items": [...]}` |
| existing prescriptions queue/fill/reject, inventory CRUD | pharmacy | Inventory queryset scoped to own pharmacy |
| `POST sales/` | pharmacy | Create bill (§23): one transaction — `select_for_update` on items, validate stock ≥ qty per line (else 400 with per-line errors), decrement stock, compute totals server-side, allocate bill number. Returns full bill JSON. |
| `GET sales/?date=` , `GET sales/{id}/` | pharmacy | Own sales list (daily totals) + single bill for reprint |
| `GET admin/stats/` | admin | `{triageLevels: {...counts}, redFlagCount, layerUsage, bookings: {total,booked,completed,cancelled}, fillRate}` (fillRate = filled/total prescriptions, 3 dp, null when none) |
| `GET admin/users/` | admin | User list for the admin `users.tsx` role-assignment screen |
| `POST admin/users/{id}/role/` | admin | §5.5 |
| `POST xray-screenings/` | doctor | Save X-ray result METADATA only (label, probabilities, modelVersion, patientId) — never the image (D5). Feeds `clinical.XrayScreening`. |
| `GET health/` | public | existing |

Deleted: `POST auth/login/`, `POST auth/register/`, `POST auth/refresh/` (Clerk owns auth).

### 11.3 seed_demo updates

**Canonical demo city = `Metropolis`** (pincode `100001`). The demo patient, all 3 pharmacies, and at least 3 doctors share it so match + stock demos work in one city (fix the existing seed's `"New York"` patient location). 3 pharmacies with overlapping inventory where exactly one stocks the demo medicine; doctors get pincode + rating + 2 weeks of slots (9:00–17:00, 30-min). Demo users are linked by `clerk_id` — `seed_demo` sets each demo row's `clerk_id` to the recorded Clerk demo user id (§5.1 step 3), documented in the README. No email-based linking (§5.3).

---

## 12. AI Gateway — service spec

- Python 3.11+, FastAPI, uvicorn. Dependencies: `fastapi`, `uvicorn[standard]`, `fastrtc[vad,stt,tts]`, `onnxruntime`, `google-genai`, `PyJWT[crypto]`, `httpx`, `pyyaml`, `sse-starlette` (SSE responses for `/v1/chat/stream` — avoids hand-rolled streaming).
- Endpoints: `POST /v1/chat/stream` (SSE; request `{sessionId, messages:[{role,text}], features?}` → streams `event: token` chunks for the assistant text and a final `event: result` with either `{followUpQuestion}` or the concluded `TriageResult`); `/voice` (§10); `GET /health` → `{status, slots: {gemini: ok|missing-key, stt: ok, tts: ok, tree: loaded|stub, redflags: v1}}`.
- Orchestrator: same algorithm as §8.2 (Python). Gemini call: `google-genai` client, model `GEMINI_MODEL` (default `gemini-2.0-flash`), `response_mime_type="application/json"` + `response_schema` enforcing §8.4 JSON. `GEMINI_API_KEY` only ever lives here.
- Statelessness: chat state travels in the request (client resends history); voice state is per-WebRTC-connection memory, dropped on disconnect.

---

## 13. Environment variables

**App (`app/.env`, EAS secrets in builds):** `EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY`, `EXPO_PUBLIC_DJANGO_URL` (default `http://10.0.2.2:8000` for emulator), `EXPO_PUBLIC_GATEWAY_URL` (default `http://10.0.2.2:8001`), `EXPO_PUBLIC_MODELS_BASE_URL`, `EXPO_PUBLIC_AGORA_APP_ID`, `EXPO_PUBLIC_EMERGENCY_NUMBER` (default `112`).

**Django (additions):** `CLERK_JWKS_URL`, `CLERK_ISSUER`, `CLERK_SECRET_KEY`, `AGORA_APP_ID`, `AGORA_APP_CERTIFICATE` (both now REQUIRED for video endpoints; absent → 503, never stub). Removed: simplejwt lifetimes.

**Gateway:** `CLERK_JWKS_URL`, `CLERK_ISSUER`, `GEMINI_API_KEY`, `GEMINI_MODEL`, `DJANGO_URL`, `TREE_MODEL_PATH` (optional; unset → stub).

**docker-compose:** existing `db` + `web` (Django) + new `gateway` service (build `./gateway`, port 8001, env above, depends_on web).

---

## 14. Offline sync (app/src/sync/)

- SQLite table `outbox(id, endpoint, payloadJson, createdAt, attempts)`.
- Enqueued when offline: triage sessions (with `sessionUuid` idempotency key), cough results (as part of the triage session payload).
- Flush: on `expo-network` connectivity change + on app foreground. POST each row; 2xx or 409-duplicate → delete row; other errors → keep, exponential backoff, max 10 attempts then surface in Settings ("unsynced records: N, retry").
- Read caches: doctor match results and own records cached in SQLite with `fetchedAt`; offline reads show a "Offline — data from <time>" banner. Booking/prescribing/stock are online-only actions (buttons disabled offline).

---

## 15. i18n

Port `data/translations.ts` (13 languages) from the web repo into `app/src/i18n/`. All new strings (urgency texts §6, triage UI, consent prompts, disclaimers) added to ALL language objects — English fallback if a key is missing. Language picker in Settings persists to secure store. L1 red-flag phrases live in the rules YAML (not i18n files) so safety phrases version with the guard, not the UI.

## 16. Evaluation — vignette harness (`eval/`)

- `run_eval.py --dataset vignettes.csv --runs 3 --target http://localhost:8001`.
- Dataset CSV schema: `id, vignette_text, expected_level` (user supplies dataset; loader maps 3/5-level schemes to the 4-color scheme via an explicit mapping file committed next to the dataset).
- Each vignette is fed as the opening patient utterance to `/v1/chat/stream`; scripted follow-up policy: answer follow-up questions with "no" / dataset-provided answers when present; take the concluded level.
- Report (`docs/eval/REPORT.md` + CSV): agreement %, **under-triage rate** (expected > got; primary safety metric), over-triage rate, exact confusion matrix, consistency (per-vignette modal-answer agreement across runs), split by layerUsed. Run before AND after MedGemma fine-tune swap; both reports kept.

## 17. Safety requirements (hard, testable)

1. L1 runs before any model on every utterance; an L1 RED cannot be overridden — no code path may lower it.
2. Level floor: no layer output may reduce an established level (enforced in orchestrator, unit-tested).
3. Every AI surface (triage card, X-ray card, cough card) renders a persistent "guidance, not diagnosis — consult a doctor" disclaimer string.
4. Stub results always show the DEMO MODE badge; `usedStub` is persisted on TriageSession.
5. No server endpoint accepts image or audio payloads from patients/doctors (D5); code review + absence tests.
6. RED UI shows emergency guidance only; booking CTA absent.
7. Prescriptions are server-side stock-validated (§11.2), not just client-side.

## 18. Build stages, each with test gate

| Stage | Build | Test gate (must pass before next stage) |
|---|---|---|
| 1 | Expo dev-client scaffold; Clerk sign-in; RoleGate + 4 portal skeletons; Django Clerk auth class; simplejwt removal; seed_demo v2; docker compose w/ gateway placeholder | Manual: 4 demo users land in correct portals with live Django data. Django tests: ClerkJWTAuthentication (valid/expired/bad-iss/unknown-kid), auto-provisioning, role update |
| 2 | TS orchestrator + L1 YAML + feature extraction; gateway `/v1/chat/stream` with Gemini; urgency cards; TriageSession persistence; RED emergency screen | Unit (shared vectors, both TS & Py): every §8.3 rule fires; levelFloor never lowered; 5-question cap; JSON-failure fallback = YELLOW. Manual: PRD walkthrough (fever+sore throat → GREEN; crushing chest pain → instant RED) |
| 3 | FastRTC `/voice` + RN WebRTC client + transcript UI | Manual: full spoken conversation → correct card; interrupt works; offline → voice disabled w/ hint. Gateway test: orchestrator parity vectors pass in voice path |
| 4 | Slots, match, booking, Agora RN + real token minting | Django tests: match ranking, double-book 409, stock-gated prescribe 400, RBAC scoping per role. Manual: triage → match → book → doctor sees triage summary → video call connects |
| 5 | Model manager + ONNX adapters + llama.rn integration; X-ray, cough, tree, offline-LLM slots with stubs; consent + download flows; offline outbox | Unit: manifest parsing, sha256 reject, RAM gate, stub badge rendering, outbox idempotent retry. Manual: airplane-mode text triage concludes (L1/L2 or consented local LLM); artifacts (when delivered) drop in with zero code change |
| 6 | Eval harness; admin portal; polish | Eval report generated on user's dataset; admin board shows real stats + model states |
| 7 | Pharmacy POS billing on web (§23): Sale/SaleItem backend + billing screen + print | Django tests: stock decrement transaction, oversell 400, race-safe concurrent sales, totals math (GST/discount), bill-number uniqueness. Manual: search → cart → save → printed bill; stock visibly reduced; reprint works |
| 8 (stretch) | Web SPA wiring (§22) | Web demo: Clerk sign-in → live Django data → chat triage via gateway |

Time-crunch rule: stages 1–4 protected (main journey). Stage 8 web wiring, stage 6 admin, and stage 5 tools trim first — in that order. The eval harness is protected within stage 6; billing (stage 7) is committed scope, not stretch.

## 19. Risks

| Risk | Mitigation |
|---|---|
| MedGemma too heavy for test phones | Offline LLM is enhancement, not spine — L1+L2 still conclude offline; demo on one ≥6 GB device; RAM gate refuses gracefully |
| Fine-tune degrades safety | Pre/post eval gate (§16); L1/L2 caps damage; prompt invariants |
| Expo native-module friction (llama.rn / onnxruntime / webrtc / agora versions) | Stage 1 includes a spike proving all four load in one dev-client build; pin versions then |
| FastRTC auth/signaling integration unknowns | Stage 3 starts with FastRTC's stock echo example mounted + Clerk-gated, then swaps handler |
| Model artifacts late | Frozen contracts + labeled stubs; app demos end-to-end from stage 2 |
| Vignette dataset availability | Loader takes any CSV with the §16 schema + mapping file; user owns dataset choice |

## 20. Future work

iOS; multilingual STT/TTS engines behind existing adapters; MedSigLIP second X-ray opinion; assistant-requested cough capture in-conversation; L2 tree coverage expansion; post-appointment follow-ups; SMS channel; lat/lng distance ranking.

## 21. Acceptance criteria (v3 complete when all true)

1. Patient signs in with Clerk on Android, completes text triage in airplane mode, gets a correct on-device color card.
2. Same journey by voice online: speak → assistant speaks back → urgency card.
3. Every §8.3 red-flag phrase yields instant RED in both modes; no path lowers an established level.
4. YELLOW/GREEN triage → ranked doctor list (city + speciality) with real availability → booked slot visible to the doctor WITH triage summary → Agora video call connects using a real minted token.
5. X-ray and cough tools run fully on-device with disclaimers; repo contains no endpoint accepting patient images/audio.
6. Prescriptions only reach pharmacies with server-verified stock; pharmacy fills from queue.
7. Eval report with agreement, under-triage, consistency exists in `docs/eval/`.
8. Admin manages roles and sees stats + model status board.
9. All stubbed slots visibly badge DEMO MODE; delivered artifacts replace stubs with zero code change.
10. Pharmacy creates a printed GST bill on the web POS; stock decrements atomically; oversell is rejected; reprint works (§23).

(Stage 8 web wiring is a stretch goal and is NOT part of these acceptance criteria.)

---

## 22. Web frontend (existing React SPA) — kept, online-only, stretch scope

The existing Vite/React SPA at the repo root remains the secondary frontend. It shares the same backends and Clerk application; it is upgraded opportunistically in Stage 8 and never blocks mobile stages.

**In scope for the web SPA (Stage 8, in priority order):**
1. Replace mock login (`components/Login.tsx`) with `@clerk/clerk-react` (`ClerkProvider`, sign-in components); role from `publicMetadata.role` drives the existing enum-based view switching.
2. Point existing data screens (FindDoctor, HealthRecords, Inventory, PrescriptionQueue, dashboards) at Django endpoints (§11.2) with the Clerk JWT — replacing `data/mockData.ts` usage.
3. Rewire `MedChat.tsx` to the gateway `POST /v1/chat/stream` SSE contract (§12) so web chat triage uses the same orchestrator + urgency cards.
4. Voice triage in the browser: plain browser WebRTC against the same FastRTC `/voice` mount (FastRTC is browser-native; simpler than the RN client).
5. Doctor video calls already work via the Agora Web SDK — switch token acquisition to the real `POST /api/video/token/`.

**Explicitly NOT on web:** offline mode, on-device MedGemma, model manager/downloads. X-ray and cough tools MAY be added later via `onnxruntime-web` (WASM, same ONNX artifacts, preserving D5 — data stays in the browser); this is future work beyond Stage 8.

**Rules:** the web SPA must not gain any endpoint or flow that violates D5, and no mobile feature may be delayed for web parity.

---

## 23. Pharmacy POS billing (web, Stage 7 — committed scope)

A point-of-sale billing screen in the WEB pharmacy portal (counter work = desktop surface). Selling decrements stock automatically; revenue is tracked automatically; bills print.

### 23.1 Reuse decisions (D11 applied)

- Core (2 models + 1 endpoint + 1 screen) is custom — it IS the integration; ERP-grade OSS (Odoo POS, ERPNext, django-ledger, nexopos) rejected: integration cost far exceeds ~300 lines of build.
- `react-to-print` for printing the bill component (handles iframe printing, page breaks, print-only rendering).
- DRF `SearchFilter` (already globally configured) for inventory typeahead; frontend is a debounced input, no search lib.
- Python `Decimal` for all money math, server-authoritative. No money/tax library (single currency, flat GST %).

### 23.2 Data model

`Sale` + `SaleItem` per §11.1. Price, GST %, and item name are SNAPSHOTTED onto SaleItem at sale time — bills are immutable historical records; later price/name changes or item deletion (FK PROTECT) never corrupt old bills.

Totals (server-computed, client preview only):
```
line_total   = qty × unit_price × (1 + gst_percent/100)
subtotal     = Σ qty × unit_price
tax_total    = Σ qty × unit_price × gst_percent/100
grand_total  = max(subtotal + tax_total − discount, 0)
```
Prices are GST-exclusive; the bill prints the split (subtotal / GST / discount / grand total). Rounding: per line, 2 places, ROUND_HALF_UP.

Bill number: allocated inside the sale transaction — `INV-{pharmacy_id}-{seq:05d}` where seq = count of that pharmacy's sales + 1 (safe under the same lock).

### 23.3 Sale creation flow (`POST /api/sales/`)

Request: `{items: [{inventoryItemId, qty}], customerName?, customerPhone?, paymentMode, discount?, prescriptionId?}`.
Inside ONE `transaction.atomic()`:
1. `select_for_update()` all referenced inventory rows (ordered by id — deadlock-safe).
2. Validate every line: item belongs to caller's pharmacy; qty ≥ 1; stock ≥ qty. Any failure → 400 `{"detail": "insufficient stock", "lines": [{inventoryItemId, available}]}` — nothing decremented.
3. Decrement stock (`F('quantity') - qty`), snapshot fields to SaleItems, compute totals, allocate bill number, link + mark prescription filled if `prescriptionId` present.
4. Return complete bill JSON (used directly for printing).

Validation: discount ≥ 0 and ≤ subtotal+tax (else 400); customerPhone optional but if present must match `^\d{10}$`; empty items array → 400.

### 23.4 Web UI (new `Billing` view in pharmacy portal)

- Keyboard-first: search input autofocused; debounced (200 ms) inventory search (in-stock only); Enter adds top result; barcode-style fast entry loop back to search.
- Cart table: name, qty (editable, clamped 1..stock), unit price, GST %, line total, remove. Live totals panel: subtotal / GST / discount input / payment mode select / customer name+phone inputs / grand total.
- "Save & Print": POST → on 201 render `<Bill/>` component (pharmacy name, bill number, date, lines, totals split, "prices exclusive of GST" footnote) → `react-to-print`. On 400 show per-line stock errors inline.
- Sales history view: today's list + revenue total; any row reprints via `GET /api/sales/{id}/`.
- Prescription queue "Fill" button → navigates to Billing with cart pre-loaded from prescription items → same flow → prescription auto-marked filled.
- Pharmacy dashboard cards: today's bill count + revenue (from `GET /api/sales/?date=today`).

### 23.5 Edge cases (must be handled + tested)

Oversell blocked atomically (nothing partially decremented); two concurrent sales of the last unit → exactly one succeeds, other gets per-line 400; qty edited above stock in UI → clamped + warned; discount > total → 400; item deleted after being billed → old bills intact (PROTECT + snapshots); reprint identical after inventory changes; sale while prescription already filled → 409; non-pharmacy role → 403; bill number collision under concurrency → impossible by construction (allocated under lock), uniqueness DB-enforced as backstop.
