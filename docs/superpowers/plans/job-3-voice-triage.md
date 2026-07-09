# Job 3 — Voice Triage: FastRTC gateway `/voice` + RN WebRTC client

**PRD:** `docs/superpowers/specs/2026-07-07-arogya-sethu-v3-prd.md` (single source of truth — §10 all, §12, §13, §18 Stage 3, D4, D10; supporting: §6, §8, §17, §19 FastRTC risk row)
**Stage:** 3 of the PRD build ladder (§18). Stage-3 test gate reproduced in §6/§7 of this plan.
**Repo root:** `c:/Users/vicky/Desktop/portfolio projects/arogya-sethu---ai-health-assistant` (all paths below are repo-relative).
**Status:** Ready to implement once Job 2 lands.

---

## 1. Objective & scope

### Delivers

1. **Gateway `/voice` — FastRTC voice triage** (PRD §10.1, D4: online-only):
   - `Stream(handler=ReplyOnPause(respond, can_interrupt=True, startup_fn=greet), modality="audio", mode="send-receive", concurrency_limit=10, time_limit=900)` mounted on the existing FastAPI app (`gateway/main.py`).
   - `greet()` speaks "Hi, tell me what's wrong." on connect; `respond()` runs STT → Job 2's Python `Orchestrator` (§8.2, L3 = Gemini) → TTS, with barge-in (`can_interrupt=True`).
   - **Moonshine STT + Kokoro TTS behind `STTAdapter` / `TTSAdapter` interfaces** (D10 — engines swappable for multilingual later with zero handler change).
   - **Per-connection session dict keyed by `webrtc_id`** holding one `Orchestrator(mode="voice")` + the caller's auth context, with cleanup on disconnect/TTL (gateway stays DB-less and file-less per §12 — state is process memory only).
   - **Clerk JWT verification on the WebRTC offer endpoint** (§10.1 auth note), plus ownership check on the outputs stream.
   - **`AdditionalOutputs` protocol messages** to the app: `{"type": "transcript", "role": "patient"|"assistant", "text": ...}` and `{"type": "result", "result": <TriageResult §8.5>}`.
   - **On conclusion the gateway persists the `TriageResult` to Django** (`POST /api/triage-sessions/`, forwarding the user's JWT — RBAC preserved per §4).
2. **RN voice client** (`app/src/voice/`, PRD §10.2):
   - `react-native-webrtc`: `getUserMedia({audio})` → `RTCPeerConnection` → offer/answer against the FastRTC signaling endpoint → remote audio playback (speakerphone via InCallManager) → data-channel + outputs-stream message handling feeding one protocol parser.
   - `app/app/(patient)/voice.tsx` (fills the Job 1 route skeleton): UI states **connecting / listening / assistant-speaking / concluded / error**, live transcript, speaking indicator, interrupt-by-talking, End button, concluded → the SAME `UrgencyCard`/`EmergencyScreen` as chat (Job 2).
   - **Offline-disabled mic button** on patient home and the voice screen (`expo-network`), hint: "Voice needs internet — use chat instead."
3. **Stage-3 gate evidence**: orchestrator **parity vectors pass in the voice path** (pytest drives `respond()` with a scripted STT), plus the manual gate: full spoken conversation → correct card; interrupt works; offline → voice disabled with hint.
4. **Start-from-echo-example task ordering** (§19 risk row): T1 mounts FastRTC's stock echo example Clerk-gated FIRST, pins the `fastrtc` version, and records the integration facts (exact signaling routes, `AdditionalOutputs` delivery mechanism, context API) that every later task builds on.

### Explicitly OUT of scope (other jobs / future work)

- Any change to the triage algorithm, rules YAML, prompts, or parity-vector file — Job 3 **consumes** `gateway/triage/Orchestrator` as-is (Job 2). A behavior bug found here is fixed in Job 2's package with a new vector first.
- Chat triage, `POST /v1/chat/stream`, TriageSession model/endpoint (Job 2 — already landed).
- Doctor matching/booking CTA target screens (Job 4) — concluded YELLOW/GREEN cards navigate to the same `(patient)/doctors` route param contract Job 2 established.
- Multilingual STT/TTS engines (§2 non-goal; D10 adapters exist, engines are future work). Moonshine is English-only — non-English speech degrades to garbage transcripts that flow to L3 like any unmapped text; acceptable for v3.
- On-device voice (D4 explicitly rejects it), voice on web SPA (§22 item 4, Stage 7/8 stretch).
- Assistant-requested cough capture mid-conversation (§2 non-goal).
- Offline outbox for voice results — voice is online-only by definition; the app-side belt-and-braces re-post (T9) uses a plain POST, not the Job 5 outbox.
- Agora anything — voice triage is FastRTC; Agora remains video-call-only (D9, Job 4). The web `services/signaling.ts` / `components/VideoCall.tsx` patterns were reviewed for context and are NOT reused here (different transport, different product surface).

---

## 2. Dependencies

### Jobs that must land first

| Upstream | What Job 3 uses from it | Blocking? |
|---|---|---|
| Job 1 (Stage 1) | Expo dev-client with `react-native-webrtc` pinned + config plugin (Android `RECORD_AUDIO`/gradle handled); expo-router `(patient)/voice.tsx` skeleton + home mic button placeholder; Clerk `getToken({template:'backend'})`; gateway service in docker-compose; `EXPO_PUBLIC_GATEWAY_URL` env plumbing | Yes |
| Job 2 (Stage 2) | `gateway/triage/Orchestrator` (`turn(text) → {concluded, text, result_json}`), `gateway/auth.py::verify_clerk_jwt`, `gateway/config.py`, `gateway/main.py` + `/health`, `gateway/rules/redflags.v1.yaml`, `shared/triage-vectors/parity.v1.json` + pytest vector loader/`MockL3` in `gateway/tests/conftest.py`, Django `POST /api/triage-sessions/` idempotent upsert, app-side `UrgencyCard`/`EmergencyScreen`/`Disclaimer` components, `app/src/api/djangoTriage.ts::persistTriageSession`, `react-native-sse` dependency, i18n key pattern | Yes |
| Job 4 (Stage 4) | Nothing | No |

### PRD contracts this job CONSUMES

- §10.1 handler shape, `Stream(...)` constructor args, greet text, and the gateway-persists-on-conclusion rule.
- §8.2 turn algorithm + §8.5 `TriageResult` — via Job 2's `Orchestrator`; voice never re-implements triage logic.
- §11.2 `POST /api/triage-sessions/` upsert semantics (2xx both times on retry; gateway posts with the user's forwarded JWT so `request.user` is the patient).
- §12 statelessness rule: "voice state is per-WebRTC-connection memory, dropped on disconnect" — no DB, no files in the gateway.
- §13 env vars (`EXPO_PUBLIC_GATEWAY_URL`, gateway `CLERK_*`, `DJANGO_URL`, `GEMINI_*`).
- §5.4 `verify_clerk_jwt` returning `{clerk_id, role, raw_token}` — `raw_token` is exactly what gets forwarded to Django.

### PRD contracts this job PRODUCES (frozen for later jobs)

- The `/voice` wire protocol (offer route, outputs stream, `{type: transcript|result}` messages) — consumed by the web SPA's browser-WebRTC voice in Stage 7/8 (§22 item 4). The web client must be buildable from this plan's protocol section alone.
- `gateway/voice/adapters.py::STTAdapter/TTSAdapter` — the future multilingual engine swap (§20) implements these, nothing else.
- `GET /health` `slots.stt`/`slots.tts` now report real engine state (§9.4 model status board in Job 6 reads this).

---

## 3. Reuse map (PRD D11)

Rows marked **[pkg]** are tasks where an existing package replaces custom code.

| Need | Existing library / OSS used instead of custom code | Task # | Notes |
|---|---|---|---|
| **[pkg]** WebRTC signaling server, VAD/pause detection, barge-in, audio framing, TTS streaming loop | `fastrtc[vad,stt,tts]` (`Stream`, `ReplyOnPause`, `AdditionalOutputs`) | T1, T5 | This is the whole point of D4/D10 — zero custom WebRTC/VAD server code. |
| **[pkg]** STT engine | `fastrtc` default Moonshine via `get_stt_model()` | T2 | Wrapped in `STTAdapter`, not called directly from the handler. |
| **[pkg]** TTS engine | `fastrtc` default Kokoro via `get_tts_model(model="kokoro")` | T2 | Wrapped in `TTSAdapter`. |
| **[pkg]** Clerk JWT verification | Job 2's `gateway/auth.py` (`PyJWT[crypto]` + JWKS cache) | T3 | Reused verbatim; no second verifier. |
| **[pkg]** Triage brain | Job 2's `gateway/triage/Orchestrator` | T5 | Voice handler is ~60 lines of glue; the brain is imported. |
| **[pkg]** HTTP client for Django forwarding | `httpx` (already a gateway dep, §12) | T6 | No requests/urllib3 addition. |
| **[pkg]** Native WebRTC in RN | `react-native-webrtc` (pinned in Job 1's spike) | T8 | No custom native module. |
| **[pkg]** Speaker/earpiece audio routing on Android | `react-native-incall-manager` (NEW dep) | T8 | Replaces custom `AudioManager` native code for speakerphone + proximity handling. |
| **[pkg]** SSE client for the outputs stream | `react-native-sse` (already added by Job 2 T13) | T8 | Same lib as chat streaming; no second SSE parser. |
| **[pkg]** Connectivity detection | `expo-network` (§7 dep list) | T10 | Same source of truth as Job 2's offline persistence logic. |
| **[pkg]** UUIDs (`webrtc_id`, session ids) | `expo-crypto` `Crypto.randomUUID()` (app) / stdlib `uuid.uuid4()` (gateway) | T4, T8 | |
| Voice UI state machine | Hand-written reducer (~80 lines) | T9 | Deliberate build: XState et al. are heavier than the 6-state machine they'd model. |
| Protocol message validation (app) | Hand-written ~30-line type guards | T8 | Two message shapes; zod would be a new dep for nothing. |
| Session registry + TTL reaper (gateway) | Hand-written dict + asyncio task (~70 lines) | T4 | No Redis/cachetools — §12 mandates process-memory state; a TTL dict is trivial. |
| Mock STT/TTS for tests | Hand-written fakes (scripted strings / silent numpy chunks) | T11 | Keeps CI free of model downloads. |

Rejected imports (D11 "never import a platform"): no LiveKit/Pipecat/Vocode voice-agent frameworks — FastRTC is the decided stack (D4) and already covers VAD/interrupt/TTS-loop; no `aiortc` direct usage (fastrtc wraps it); no Redis for 10 concurrent sessions of in-memory state.

---

## 4. Task breakdown

> Ordering is load-bearing: T1 (echo spike) MUST complete before T2–T7 are implemented, per PRD §19 ("Stage 3 starts with FastRTC's stock echo example mounted + Clerk-gated, then swaps handler"). T1's findings file resolves the integration unknowns the later tasks reference.
> Conventions: gateway Python mirrors Job 2 style (typed, module docstrings); app TS follows repo CLAUDE.md conventions. Windows shell commands are PowerShell from the repo root; gateway venv assumed at `gateway/.venv` or docker.

---

### T1 — FastRTC echo-example spike, version pin, integration-facts record (§19 risk row)

**Files**
- Modify `gateway/requirements.txt` (pin exact `fastrtc[vad,stt,tts]==<version>` — it is listed unpinned since Job 2)
- Create `gateway/voice/__init__.py`
- Create `gateway/voice/echo_spike.py` (temporary — deleted in T5)
- Modify `gateway/main.py` (mount echo stream behind env flag `VOICE_SPIKE=1`)
- Create `docs/superpowers/notes/job-3-fastrtc-findings.md` (the spike record — an input to T2–T8, not a report)

**Steps**
1. Install `fastrtc[vad,stt,tts]` at the latest stable version into the gateway env; record the exact version and pin it in `requirements.txt`. First import downloads Moonshine/Kokoro weights — note the cache path (`~/.cache/huggingface` et al.) for the Dockerfile layer note in T12.
2. `echo_spike.py`: FastRTC's stock echo — `def echo(audio): yield audio` wrapped in `Stream(handler=ReplyOnPause(echo), modality="audio", mode="send-receive")`. Mount on the FastAPI app with the `/voice` prefix: `stream.mount(app, path="/voice")` (guarded by `VOICE_SPIKE=1` so Job 2's deployed gateway is untouched until T5).
3. Verify locally with FastRTC's built-in test UI (`stream.ui.launch()` from a scratch script, or the mounted routes + the fastrtc docs' HTML test page): speak into the browser mic → hear your echo.
4. **Record in `job-3-fastrtc-findings.md` (every item below is REQUIRED — later tasks cite them):**
   a. The exact route table added by `stream.mount(app, path="/voice")` (run `for r in app.routes: print(r.path)`; expected: `POST /voice/webrtc/offer` for signaling — confirm actual paths).
   b. How the handler learns the connection id: confirm `fastrtc.get_current_context().webrtc_id` (or the pinned version's equivalent) works inside `ReplyOnPause` handlers. The PRD §10.1 pseudocode's `respond(audio, webrtc_id)` parameter is shape, not literal API.
   c. How `AdditionalOutputs` reach a non-Gradio client in the pinned version: (i) natively over the WebRTC data channel, or (ii) server-side only via `stream.output_stream(webrtc_id)` (the documented pattern is bridging that to an SSE endpoint). This decides T7's implementation branch.
   d. The data-channel message vocabulary the client will observe (`{"type":"log","data":"pause_detected"|"started_talking"|"response_starting"}`, `error`, etc.) — T9's state machine maps these.
   e. Whether `ReplyOnPause` in the pinned version supports `can_interrupt=True` and `startup_fn=` kwargs exactly as PRD §10.1 writes them (rename/adapt if the API differs, and record the mapping).
   f. Whether the client must create the data channel (fastrtc's own JS client creates one named `"text"`) and whether ICE is non-trickle (offer POSTed after gathering completes).
   g. Whether `Stream` exposes a per-connection disconnect/cleanup hook (T4 wires eviction to it if yes; TTL-only if no).
5. Add Clerk gating to the spike mount (first cut of T3's mechanism) to prove auth composes with the mounted routes before any real handler exists.

**Verification**
- `python -c "import fastrtc; print(fastrtc.__version__)"` → prints the pinned version.
- Manual: browser test page → speak → hear echo within ~1 s after pausing.
- `docs/superpowers/notes/job-3-fastrtc-findings.md` answers all seven items (a–g) with code-level evidence (route dump pasted, API names confirmed).
- `curl -s -o NUL -w "%{http_code}" -X POST http://localhost:8001/voice/webrtc/offer` (no auth) → `401`.

**Edge cases**
- Model weights not yet downloaded on a fresh machine → first `get_stt_model()`/`get_tts_model()` call blocks minutes; spike documents expected download sizes so T12's Dockerfile pre-bakes them.
- Pinned fastrtc API diverges from PRD §10.1 pseudocode → the findings file records the mapping; the PRD's *behavior* (greet, interrupt, protocol messages) is the contract, not its pseudocode identifiers.

---

### T2 — STT/TTS adapter interfaces + Moonshine/Kokoro implementations (D10)

**Files**
- Create `gateway/voice/adapters.py`
- Modify `gateway/config.py` (add `STT_ENGINE` default `moonshine`, `TTS_ENGINE` default `kokoro`)
- Modify `gateway/main.py` (`GET /health` `slots.stt`/`slots.tts` now report real state)
- Create `gateway/tests/test_voice_adapters.py`

**Steps**
1. Interfaces (Python `Protocol`, frozen for the §20 multilingual swap):
   ```python
   class STTAdapter(Protocol):
       name: str
       def transcribe(self, audio: tuple[int, np.ndarray]) -> str: ...
   class TTSAdapter(Protocol):
       name: str
       def stream(self, text: str) -> Iterator[tuple[int, np.ndarray]]: ...
   ```
   `transcribe` receives the `(sample_rate, samples)` tuple exactly as `ReplyOnPause` hands it to handlers; `stream` yields audio chunks in the shape `Stream` expects to send. The handler (T5) depends ONLY on these two methods.
2. `MoonshineSTT`: lazily wraps `fastrtc.get_stt_model()` (module import must not load weights — same lazy pattern as Job 2's Gemini client); `transcribe` calls `model.stt(audio)`, coerces `None`/non-str to `""`, and `.strip()`s the result (empty-string handling is the HANDLER's job, T5 — the adapter only normalizes).
3. `KokoroTTS`: lazily wraps `fastrtc.get_tts_model(model="kokoro")`; `stream` delegates to `model.stream_tts_sync(text)`. Empty text → return immediately (no chunks) rather than erroring.
4. Factories `get_stt_adapter()` / `get_tts_adapter()` keyed by the env vars; unknown engine name → raise at startup (fail fast, never silently voiceless). Module-level singletons so weights load once per process.
5. `/health` update: `slots.stt` = `"ok"` once the adapter's underlying model has loaded (or `"not-loaded"` before first use / `"error: <msg>"` on load failure), same for `slots.tts`; include the adapter `name` (e.g. `"ok (moonshine)"`). Load is attempted eagerly at app startup in the FastAPI lifespan when `VOICE_ENABLED=1` (new config flag, default 1) so `/health` is truthful before the first call.

**Verification**
- `cd gateway && python -m pytest tests/test_voice_adapters.py -v` → factory returns Moonshine/Kokoro by default, raises on `STT_ENGINE=bogus`; a `FakeSTT`/`FakeTTS` satisfies the Protocols (typing smoke test).
- With models downloaded: `curl http://localhost:8001/health` → `slots.stt: "ok (moonshine)"`, `slots.tts: "ok (kokoro)"`.

**Edge cases**
- Weight download fails at startup → lifespan logs the error, `/health` shows `error: ...`, HTTP endpoints (chat) keep working — voice offers then fail fast with 503 `{"detail": "voice not ready"}` (checked in T3's offer path).
- STT model returns `None` on pure noise → `""` (T5's empty-transcript branch handles it).
- TTS asked to speak an empty/whitespace reply (defensive; orchestrator never returns one) → yields nothing, no crash.

---

### T3 — Clerk-gated offer endpoint + connection auth registry

**Files**
- Create `gateway/voice/routes.py`
- Create `gateway/voice/sessions.py` (starts here with `AuthContext` + registry; grows the reaper in T4)
- Modify `gateway/main.py`
- Create `gateway/tests/test_voice_auth.py`

**Steps**
1. `AuthContext` dataclass: `{clerk_id: str, role: str, raw_token: str, verified_at: float}` — built from Job 2's `verify_clerk_jwt` result.
2. Gate the offer per T1 finding (a). Preferred mechanism (decide in T1, record in the findings file):
   - **A (wrapper endpoint, preferred):** do NOT let the stock mounted offer route be reachable unauthenticated; define `POST /voice/webrtc/offer` ourselves with `Depends(verify_clerk_jwt)` and delegate the validated body to the `Stream`'s own offer coroutine (fastrtc exposes it — the mounted route is a thin wrapper; confirm the callable name in T1). Mount the rest of the stream normally.
   - **B (middleware fallback):** mount stock routes under `/voice` and add a Starlette HTTP middleware that 401s any `/voice/*` HTTP request without a valid Clerk Bearer token (body-preserving read of `webrtc_id`).
   Either way the OBSERVABLE contract is identical and is what tests pin: no/invalid token → `401 {"detail": ...}`; valid token → normal SDP answer.
3. Role check: only `role == "patient"` may open a voice session (voice triage is a `(patient)` surface, §7); other roles → `403 {"detail": "voice triage is for patients"}`. (Decision recorded in Open questions Q3.)
4. On successful offer: extract `webrtc_id` from the offer body and register `webrtc_id → AuthContext` in the session registry BEFORE returning the SDP answer. Reject a `webrtc_id` that is already registered to a DIFFERENT `clerk_id` → `409 {"detail": "webrtc id in use"}` (id-squatting guard).
5. Per-user concurrency cap: count active sessions for `clerk_id`; ≥ `VOICE_MAX_SESSIONS_PER_USER` (config, default 3) → `429 {"detail": "too many active voice sessions"}`. Global cap stays `concurrency_limit=10` on the `Stream` (§10.1).
6. Voice readiness guard: if T2's adapters failed to load → `503 {"detail": "voice not ready"}` on offer.

**Verification**
- `cd gateway && python -m pytest tests/test_voice_auth.py -v` → 401 (no token), 401 (expired/bad-iss token — reuse Job 2's forged-JWT fixtures), 403 (doctor token), 200-shape answer (patient token, mocked stream offer), 409 (webrtc_id owned by another user), 429 (4th concurrent session), 503 (adapters not ready).
- Manual: `curl -s -X POST http://localhost:8001/voice/webrtc/offer -H "Authorization: Bearer $PATIENT_TOK" -H "Content-Type: application/json" -d '{"sdp":"...","type":"offer","webrtc_id":"test-1"}'` → SDP answer JSON (with a real browser-generated offer body from the T1 test page).

**Edge cases**
- Token valid at offer but expiring seconds later → connection stays up (verification gates setup only; expiry-at-persist handled in T6/T9).
- Same user opens 2 concurrent sessions (two devices) → both accepted, fully independent orchestrators and session uuids (job edge case: concurrent sessions same user).
- Offer body missing `webrtc_id` → 422 before any registration.

---

### T4 — Voice session store: per-connection Orchestrator dict + disconnect/TTL cleanup

**Files**
- Modify `gateway/voice/sessions.py`
- Modify `gateway/main.py` (start reaper in lifespan)
- Create `gateway/tests/test_voice_sessions.py`

**Steps**
1. `VoiceSession` dataclass: `webrtc_id`, `auth: AuthContext`, `orchestrator: Orchestrator` (constructed `Orchestrator(mode="voice")` — Job 2 API; it owns `session_uuid` generation via `uuid4`), `created_at`, `last_activity`, `consecutive_empty_stt: int = 0`, `concluded: bool = False`, `persist_status: 'pending'|'ok'|'failed'|None = None`.
2. `VoiceSessionStore` (the PRD §10.1 `sessions: dict[str, ...]`, wrapped for safety): `get_or_create(webrtc_id)` (raises `KeyError` if no AuthContext was registered by T3 — an unauthenticated connection can never get an orchestrator), `touch(webrtc_id)` (updates `last_activity`), `evict(webrtc_id)`, `active_count_for(clerk_id)`. Plain dict + `threading.Lock` (handlers run in fastrtc's worker threads; the reaper runs on the event loop — the lock covers both).
3. **Cleanup paths (all three):**
   a. *Disconnect hook* — if T1 finding (g) shows the pinned fastrtc exposes one, evict there (primary).
   b. *TTL reaper* — asyncio task started in the FastAPI lifespan, every 60 s evicts sessions with `now - last_activity > VOICE_SESSION_TTL_S` (config, default 900 — matches `time_limit=900`) and concluded sessions older than 120 s (grace so late `result` fetches by T7's outputs stream still work).
   c. *Conclusion* — after T6 persistence resolves, the session is marked concluded; reaper path (b) collects it.
4. Log an eviction line with `webrtc_id`, age, and whether concluded (Job 6 admin/ops visibility; no PII — transcripts are never logged).

**Verification**
- `cd gateway && python -m pytest tests/test_voice_sessions.py -v` → create/touch/evict semantics; reaper (invoked directly with a fake clock) evicts idle + concluded-and-stale sessions and spares active ones; `get_or_create` without prior auth registration raises; two webrtc_ids for one clerk_id → two independent orchestrators (state isolation asserted by feeding different utterances).
- Manual: open a voice session from the app, kill the app process; within `TTL + 60 s` gateway log shows the eviction line.

**Edge cases**
- Session evicted mid-conversation (TTL raced a very slow user) → next utterance finds no session; handler (T5) speaks the restart prompt instead of silently creating a fresh orchestrator with lost context.
- Gateway process restart → all voice state gone by design (§12); clients see connection failure and get the T10 restart/text-fallback UI.
- Reaper task must be cancelled cleanly on shutdown (lifespan teardown) — no "task was destroyed" warnings.

---

### T5 — `respond` handler + `greet` startup + real `/voice` mount (swap out the echo)

**Files**
- Create `gateway/voice/handler.py`
- Modify `gateway/main.py` (replace echo mount; remove `VOICE_SPIKE` flag)
- Delete `gateway/voice/echo_spike.py`
- Modify `gateway/config.py` (add `VOICE_GREETING` default `"Hi, tell me what's wrong."`)
- Create `gateway/tests/test_voice_handler.py` (grown further in T11)

**Steps**
1. `greet()` (the `startup_fn`): `yield AdditionalOutputs({"type": "transcript", "role": "assistant", "text": VOICE_GREETING})` then `yield from tts.stream(VOICE_GREETING)` — the app shows the greeting text AND hears it.
2. `respond(audio)` — PRD §10.1 behavior with the T1-confirmed context API:
   ```
   webrtc_id = get_current_context().webrtc_id          # T1 finding (b)
   session   = store.get_or_create(webrtc_id); store.touch(webrtc_id)
   if session.concluded:
       speak+emit transcript: "Your triage is complete — please check the result in the app." ; return
   text = stt.transcribe(audio)
   if text == "":                                        # STT empty (job edge case)
       session.consecutive_empty_stt += 1
       reprompt = "Sorry, I didn't catch that — could you say it again?"
                  (3rd consecutive → "...or switch to text triage in the app.")
       yield AdditionalOutputs({type: transcript, role: assistant, text: reprompt})
       yield from tts.stream(reprompt); return           # NO orchestrator turn, NO question consumed
   session.consecutive_empty_stt = 0
   yield AdditionalOutputs({"type": "transcript", "role": "patient", "text": text})
   reply = session.orchestrator.turn(text)               # §8.2: L1 → extract → L2 → L3(Gemini)
   spoken = reply.text if not reply.concluded else reply.text + " " + advice_for(reply.result_json["level"])   # §6 advice sentence
   yield AdditionalOutputs({"type": "transcript", "role": "assistant", "text": spoken})
   if reply.concluded:
       yield AdditionalOutputs({"type": "result", "result": reply.result_json})
       session.concluded = True
       schedule_persist(session, reply.result_json)      # T6, background — never blocks TTS
   yield from tts.stream(spoken)
   ```
   `advice_for` maps level → the §6 English advice string (module constant; voice speaks English in v3 per D10 defaults).
3. Wrap the orchestrator call in try/except: unexpected exception → log with `webrtc_id`, speak + emit `"Sorry, something went wrong on our side. Please try again or use text triage in the app."`, do NOT conclude, do NOT crash the stream. (L3/Gemini failures are NOT exceptions — Job 2's orchestrator already converts them to the YELLOW `fallback` conclusion per §8.2 step 4, which flows through the normal concluded branch.)
4. Mount for real: `stream = Stream(handler=ReplyOnPause(respond, can_interrupt=True, startup_fn=greet), modality="audio", mode="send-receive", concurrency_limit=10, time_limit=900)` (exact §10.1 args, names adjusted only if T1 finding (e) demands — deviation must be recorded in the findings file); `stream.mount(app, path="/voice")` composed with T3's auth gate. Optional `rtc_configuration` (STUN/TURN) from config (T12 env).
5. Interruption: `can_interrupt=True` makes fastrtc cut TTS when the user starts talking; no handler code needed. The truncated assistant turn stays in the orchestrator transcript as sent (acceptable; the transcript records what was *said to be said* — noted in Open questions Q6).

**Verification**
- `cd gateway && python -m pytest tests/test_voice_handler.py -v` with `FakeSTT` (scripted transcripts) + `FakeTTS` (yields one silent chunk per call) + Job 2's `MockL3`:
  - scripted "crushing chest pain spreading to my arm" → outputs contain patient transcript, assistant transcript, and a `result` with `level: RED, layerUsed: L1, redFlagHit: chest-pain-radiating`; MockL3 call count 0 (§17.1 holds in voice path).
  - scripted `""` transcript → exactly one assistant reprompt output, orchestrator NOT called, no `result`.
  - conclusion output's `result` JSON has all §8.5 camelCase keys.
- Manual (Stage-3 gate, dev machine, real models + Gemini key): connect from the T1 browser test page or the app (after T8) → hear greeting → say "I have a fever and a sore throat since yesterday" → hear a follow-up question → answer → hear the concluded advice.

**Edge cases**
- STT returns empty string (noise, cough, silence-triggered pause) → reprompt path, question budget untouched, 3-strike text-triage hint (job edge case).
- User interrupts assistant mid-TTS → TTS halts, new utterance processed as a normal turn (job edge case; manual-verified in T13 script step 6).
- Utterance > 2000 chars from a rambling monologue → Job 2's `normalize_utterance` truncation applies inside the orchestrator (no voice-specific cap needed).
- Handler invoked for an evicted/unknown `webrtc_id` (T4 edge) → speak the restart prompt: "This session has expired — please restart voice triage."; emit it as an assistant transcript too.
- Post-conclusion speech → fixed "triage is complete" line, orchestrator untouched (idempotent-conclusion mirror of Job 2's chat guard).

---

### T6 — Gateway persists concluded TriageResult to Django (forwarded user JWT)

**Files**
- Create `gateway/voice/persist.py`
- Modify `gateway/voice/handler.py` (`schedule_persist` call site)
- Create `gateway/tests/test_voice_persist.py`

**Steps**
1. `persist_triage_result(result_json: dict, raw_token: str) -> 'ok'|'failed'`:
   - Map §8.5 → §11.2 wire body exactly as the app's `djangoTriage.ts` does: `sessionId` → `sessionUuid`; drop `coughResultId` (voice sessions never carry one in v3); pass `level, rationale, specialtyHint, layerUsed, redFlagHit, usedStub, llmMode, transcript, createdAt` through (already camelCase; Django's global parser converts).
   - `httpx.post(f"{DJANGO_URL}/api/triage-sessions/", json=body, headers={"Authorization": f"Bearer {raw_token}"}, timeout=10.0)`.
   - 200/201 → `ok` (upsert semantics — either created or idempotent update). 401/403 → `failed` with a WARN log `voice persist auth failed (token likely expired) session=<uuid>` — the app-side re-post (T9) is the designed recovery. 409 (uuid owned by another user — should be impossible since the token IS the owner) → `failed`, ERROR log. 5xx/timeout → one retry after 2 s, then `failed`.
2. `schedule_persist(session, result_json)`: run `persist_triage_result` on a background thread (`threading.Thread(daemon=True)` or the loop's executor) so the final TTS is never delayed by Django; write the outcome to `session.persist_status`.
3. **Statelessness guard (§12/D5):** `persist.py` writes nothing to disk, keeps no queue — a `failed` persist is logged and surfaced only through the app's own re-post. The gateway never stores transcripts beyond the in-memory session.

**Verification**
- `cd gateway && python -m pytest tests/test_voice_persist.py -v` (httpx mocked via `respx` or monkeypatched transport):
  - `test_forwards_bearer_token` — outgoing request has `Authorization: Bearer <raw_token>` (the USER's token, not any gateway credential).
  - `test_maps_sessionid_to_sessionuuid` — body key mapping exact.
  - `test_401_returns_failed_no_raise` / `test_500_retries_once_then_failed` / `test_201_ok`.
- Manual: complete a spoken triage; `curl -H "Authorization: Bearer $PATIENT_TOK" http://localhost:8000/api/triage-sessions/` → the session appears with the spoken transcript and correct level; gateway log shows `persist ok`.

**Edge cases**
- Clerk JWT expired by conclusion time (Clerk tokens are short-lived; a 5-minute conversation outlives them — job edge case "JWT expiry during long session") → gateway persist 401s gracefully; the app receives the `result` message and re-posts with a fresh token (T9); Job 2's idempotent upsert makes the double-post safe in the race where BOTH succeed.
- Django unreachable → retry once, `failed`, app re-post covers; no crash, no queue.
- Duplicate conclusion (impossible via T5's `concluded` guard, but tested) → second `schedule_persist` is a no-op when `persist_status` is already set.

---

### T7 — AdditionalOutputs delivery to the client: `GET /voice/outputs` SSE bridge

**Files**
- Modify `gateway/voice/routes.py`
- Create `gateway/tests/test_voice_outputs.py`

**Steps**
1. Implementation branch per T1 finding (c):
   - **If AdditionalOutputs do NOT ride the data channel natively (expected):** add `GET /voice/outputs?webrtc_id=<id>` — `Depends(verify_clerk_jwt)`, then assert the `webrtc_id` is registered to the caller's `clerk_id` (else `403`; unknown id → `404`). Stream `stream.output_stream(webrtc_id)` as SSE: each yielded `AdditionalOutputs` payload (the dict from T5) framed as `event: output\ndata: <json>\n\n`, `media_type="text/event-stream"`, `Cache-Control: no-cache`, `X-Accel-Buffering: no` (same framing conventions as Job 2's chat SSE).
   - **If they DO arrive on the data channel natively:** still ship this endpoint (it is the web-SPA Stage-7 contract and the recovery path when RN data-channel delivery proves flaky), and note in the findings file that the RN client may consume either source.
2. Generator lifetime: closes when the client disconnects (`GeneratorExit` swallowed) or the session is evicted (send a final `event: end\ndata: {}\n\n` if the store can signal it; otherwise the client treats stream close after `result` as normal).
3. Touch the session (`store.touch`) on subscription so an outputs listener alone doesn't get reaped mid-conversation.

**Verification**
- `cd gateway && python -m pytest tests/test_voice_outputs.py -v` → 401 no token; 403 other user's `webrtc_id`; 404 unknown id; happy path (a queued fake output) yields one well-formed `event: output` frame whose `data` round-trips to the original dict.
- Manual: while a voice session runs, `curl -N -H "Authorization: Bearer $PATIENT_TOK" "http://localhost:8001/voice/outputs?webrtc_id=<id>"` → live `transcript` frames as you speak, one `result` frame at conclusion.

**Edge cases**
- Client subscribes BEFORE speaking (normal — app subscribes right after offer) → stream idles until the greeting output arrives.
- Client reconnects the SSE (network blip) while the WebRTC session lives → fresh subscription resumes future outputs; missed frames are gone (acceptable: transcripts are additive UI sugar; the `result` is recovered because conclusion also closes the session AFTER the 120 s grace — a reconnect within grace still receives a re-queued final `result` if the pinned fastrtc buffers; if it does not, the app's error UI offers restart — recorded in findings file).
- Two subscribers for one `webrtc_id` (double-mounted screen) → allowed but undefined ordering; the app never does this by construction (hook is a singleton per screen).

---

### T8 — RN voice transport: WebRTC client + protocol parser (`app/src/voice/`)

**Files**
- Create `app/src/voice/types.ts`
- Create `app/src/voice/protocol.ts`
- Create `app/src/voice/client.ts`
- Modify `app/package.json` (add `react-native-incall-manager`; `react-native-webrtc` already pinned by Job 1)

**Steps**
1. `types.ts`: `VoiceProtocolMessage = { type: 'transcript'; role: 'patient'|'assistant'; text: string } | { type: 'result'; result: TriageResult }` (import `TriageResult` from `app/src/triage/types.ts`); `VoiceErrorKind = 'mic-permission'|'ice-failed'|'connection-lost'|'offer-rejected'|'timeout'|'not-ready'`; `VoiceTransportEvents = { onProtocol(msg): void; onSpeechState(s: 'user-talking'|'assistant-speaking'|'pause-detected'): void; onConnectionState(s: RTCPeerConnectionState): void; onError(kind: VoiceErrorKind, detail?: string): void }`.
2. `protocol.ts`: `parseProtocolMessage(raw: string): VoiceProtocolMessage | null` — strict shape guards on the two PRD message types; unknown `type` or malformed JSON → `null` (ignored, forward-compatible); also `parseDataChannelEvent(raw)` mapping fastrtc's internal `{"type":"log","data":...}` vocabulary (per T1 finding (d)) to `onSpeechState` values.
3. `client.ts::connectVoice(opts: { gatewayUrl: string; token: string; events: VoiceTransportEvents }): Promise<VoiceConnection>` where `VoiceConnection = { webrtcId: string; close(): void }`:
   a. `mediaDevices.getUserMedia({ audio: true, video: false })` — rejection → `onError('mic-permission')`, abort.
   b. `webrtcId = Crypto.randomUUID()`; `new RTCPeerConnection({ iceServers: [{ urls: 'stun:stun.l.google.com:19302' }, ...turnServersFromEnv()] })`; add the mic track; create the data channel per T1 finding (f) (name `"text"` if fastrtc expects it); `onmessage` → `parseDataChannelEvent` → `onSpeechState` (and `parseProtocolMessage` first, if T1 showed native AdditionalOutputs delivery).
   c. `createOffer` → `setLocalDescription` → await ICE gathering complete (fastrtc is non-trickle per finding (f)) with a 10 s cap → `fetch POST ${gatewayUrl}/voice/webrtc/offer` body `{ sdp, type, webrtc_id: webrtcId }`, header `Authorization: Bearer ${token}` → non-2xx → `onError('offer-rejected', status-specific detail: 401/403/429/503 map to distinct user messages)` → else `setRemoteDescription(answer)`.
   d. `ontrack` → keep the remote `MediaStream`; `InCallManager.start({ media: 'audio' }); InCallManager.setSpeakerphoneOn(true)` (remote audio tracks play through the active route automatically in react-native-webrtc).
   e. Subscribe the outputs stream: `react-native-sse` `EventSource(`${gatewayUrl}/voice/outputs?webrtc_id=${webrtcId}`, { headers: { Authorization } })`, listen for `output` events → `parseProtocolMessage` → `onProtocol`.
   f. `connectionstatechange`/`iceconnectionstatechange` → forward via `onConnectionState`; `failed` during setup → `onError('ice-failed')`; `disconnected|failed|closed` after setup → `onError('connection-lost')` (the hook decides whether a conclusion already happened).
   g. `close()`: stop tracks, close data channel + pc + EventSource, `InCallManager.stop()` — idempotent.
4. `turnServersFromEnv()`: parse optional `EXPO_PUBLIC_TURN_URL` / `EXPO_PUBLIC_TURN_USERNAME` / `EXPO_PUBLIC_TURN_CREDENTIAL` (empty → STUN-only; see Open questions Q5).

**Verification**
- `cd app && npx tsc --noEmit` → clean.
- `cd app && npx jest src/voice --testPathPattern protocol` → parser accepts both PRD message shapes, returns `null` on `{"type":"weird"}`, on truncated JSON, on transcript missing `role`; data-channel mapper translates each T1-documented log value.
- Manual (dev client, gateway up): a scratch button calling `connectVoice` logs `onProtocol` greeting transcript within ~2 s and plays the greeting audio through the speaker.

**Edge cases**
- Mic permission denied → single typed error, no partial connection left behind (pc closed) (job edge case).
- ICE gathering exceeds 10 s (hostile NAT, no TURN) → `onError('ice-failed')` → UI offers text triage (job edge case).
- Offer 429 (concurrent-session cap) / 503 (voice not ready) → distinct `offer-rejected` details so T10 can show accurate copy.
- EventSource drops while WebRTC lives → one silent resubscribe attempt; if it fails, treat as `connection-lost` (transcript UI can't be trusted blind).
- `close()` called twice (unmount race) → idempotent, no red screen.

---

### T9 — `useVoiceSession` hook: state machine, timers, result handling

**Files**
- Create `app/src/voice/useVoiceSession.ts`
- Create `app/src/voice/__tests__/useVoiceSession.test.ts`

**Steps**
1. Reducer-driven state machine (states exactly the §10.2 list plus idle): `idle → connecting → listening ⇄ assistantSpeaking → concluded | error(kind)`.
   - `connecting`: from `start()` until the greeting transcript or first `onSpeechState` arrives.
   - `assistantSpeaking`: on `response_starting` speech state or an assistant `transcript` message; back to `listening` on `pause_detected`-equivalent / TTS-finished signal (per T1 finding (d) vocabulary).
   - Interrupt: `user-talking` while `assistantSpeaking` → `listening` immediately (server `can_interrupt` cut the TTS; UI mirrors it — job edge case).
   - `concluded`: on `result` protocol message — WINS over any later connection-state error (a natural teardown after conclusion is not an error).
   - `error(kind)`: from `onError`, unless already `concluded`.
2. Hook API: `{ state, transcript: {role, text}[], result: TriageResult | null, start(), end(), restart() }`. `start()` fetches a FRESH Clerk token (`getToken({ template: 'backend' })`) and calls `connectVoice`; `end()` closes the connection (user-initiated, → `idle`); `restart()` = full teardown + `start()` with a new `webrtcId` (server state was lost by design — §12).
3. Transcript list: append every `transcript` message in arrival order (greeting included); patient/assistant roles style the bubbles in T10.
4. **Silence timeout (job edge case "user silent 30 s"):** a timer resets on every protocol message and every speech-state event; at 30 s of `listening` silence → expose `stillThere: true` (T10 shows "Are you still there?" banner); at 60 s → auto `end()` with `state = error('timeout')` so the UI offers restart/text-triage. Server-side resource cleanup is independent (T4 reaper) — the client owns UX timing, the server owns memory. (Decision recorded in Open questions Q4.)
5. **Result handling:** on `result` — set `result`, state `concluded`, and fire a belt-and-braces `persistTriageSession(result, freshToken)` (Job 2's `app/src/api/djangoTriage.ts`) — idempotent against the gateway's own persist via `sessionUuid` upsert, and the designed recovery when the gateway's forwarded JWT had expired (T6 edge). Persist failure → non-blocking "not saved — retry" chip state, same pattern as chat.
6. Cleanup on unmount → `end()` (never leak a live mic).

**Verification**
- `cd app && npx jest src/voice --testPathPattern useVoiceSession` (mocked `connectVoice`) — see §6 test list: full happy-path event script reaches `concluded` with an ordered transcript; interrupt transition; 30 s/60 s fake-timer behavior; `result`-beats-`connection-lost` race; double-`result` idempotence; re-post called with the result.
- Manual: covered by T13 script.

**Edge cases**
- `result` and `connection-lost` race (server closes right after concluding) → `concluded` state, no error flash (job edge case "network drop" must NOT false-fire after success).
- Network drop mid-conversation with no result → `error('connection-lost')`; transcript retained on screen; restart creates a brand-new session (state lost server-side — job edge case, per §12).
- Duplicate `result` message → second ignored (state already `concluded`).
- `start()` while not `idle` → no-op (double-tap guard).
- Token fetch fails offline at `start()` → `error('connection-lost')` immediately (should be unreachable — T10 gates the button offline).

---

### T10 — `voice.tsx` screen + offline-disabled mic entry points + i18n

**Files**
- Modify `app/app/(patient)/voice.tsx` (fill Job 1 skeleton)
- Modify `app/app/(patient)/index.tsx` (home mic button gating)
- Modify `app/src/i18n/` translations module (add keys below)
- Create `app/src/voice/__tests__/voiceScreen.test.tsx`

**Steps**
1. **i18n keys** (English source; added to ALL language objects with English fallback per §15): `voice.title`, `voice.connecting` = "Connecting…", `voice.listening` = "Listening — speak now", `voice.assistantSpeaking` = "Assistant speaking — talk to interrupt", `voice.end` = "End", `voice.restart` = "Try again", `voice.useText` = "Use text triage instead", `voice.stillThere` = "Are you still there?", `voice.timeout` = "Voice session ended — no speech detected.", `voice.micDenied` = "Microphone permission is needed for voice triage. Enable it in Settings, or use text triage.", `voice.openSettings` = "Open Settings", `voice.iceFailed` = "Could not establish a voice connection.", `voice.connectionLost` = "Connection lost — your conversation could not be resumed.", `voice.notReady` = "Voice service is unavailable right now.", `voice.busy` = "You already have active voice sessions. Close one and retry.", `voice.offlineHint` = "Voice needs internet — use chat instead." (§10.2 verbatim), `voice.disclaimer` reuses `triage.disclaimer` (§17.3).
2. `voice.tsx` renders by `useVoiceSession` state:
   - `connecting`: spinner + `voice.connecting`.
   - `listening` / `assistantSpeaking`: transcript FlatList (patient right / assistant left, same bubble styling as `triage.tsx`), animated indicator (pulsing mic icon when listening; waveform bar when assistant-speaking, tagged with `voice.assistantSpeaking` so users KNOW they can barge in), `stillThere` banner when the hook flags it, persistent disclaimer (§17.3), End button → `end()` then back.
   - `concluded`: render the SAME `UrgencyCard` (Job 2) with the received `TriageResult` — disclaimer, DEMO badge on `usedStub`, YELLOW/GREEN "Find a doctor" carrying `specialtyHint`, BLUE book-anyway link; **RED → full-screen `EmergencyScreen` modal immediately, no booking CTA** (§17.6 — identical rule to chat); "not saved — retry" chip if the re-post failed.
   - `error(kind)`: kind-specific message + two CTAs: `voice.restart` → `restart()`, and `voice.useText` → `router.replace('/(patient)/triage')` (ICE failure → fallback prompt to text triage per §10.2; `mic-permission` additionally shows `voice.openSettings` → `Linking.openSettings()`).
3. **Offline gating** (`expo-network`, live-updating): patient home mic button — disabled style + `voice.offlineHint` under it when offline (§7 home spec); `voice.tsx` itself guards on mount AND on connectivity loss BEFORE a session starts (offline mid-session is the `connection-lost` path, not this guard).
4. Back-navigation / screen blur → hook unmount cleanup ends the session (T9 step 6).

**Verification**
- `cd app && npx jest src/voice --testPathPattern voiceScreen` → per-state render tests (see §6), including: RED result mounts EmergencyScreen and NO booking CTA; error state exposes both restart and text-triage CTAs; offline renders disabled state with the hint text.
- Manual: T13 script steps 1–5, 8–10.

**Edge cases**
- Mic permission denied → dedicated error UI with Settings deep link + text-triage CTA (job edge case).
- Offline on entry → mic disabled + hint, no connection attempt (job requirement; Stage-3 manual gate item).
- Connectivity flips to offline while `concluded` is shown → card stays; only the retry chip's POST waits for connectivity.
- RED via voice → EmergencyScreen with `tel:` link exactly as chat; voice session already ended server-side (concluded) so no mic stays hot behind the modal.
- Language set to Hindi → all chrome strings localized (English fallback where the key is new); spoken audio remains English (D10 v3 limitation — the transcript bubbles show what was said).

---

### T11 — Gateway voice test suite: parity vectors through the voice path (Stage-3 gate)

**Files**
- Modify `gateway/tests/conftest.py` (add `FakeSTT` (scripted list of transcripts, records call count), `FakeTTS` (yields a single silent `(24000, np.zeros(240))` chunk per call, records texts), `voice_client` fixture wiring a fresh `VoiceSessionStore` + fakes)
- Modify `gateway/tests/test_voice_handler.py` (add the vector runner)
- Create `gateway/tests/test_voice_parity.py`

**Steps**
1. `test_voice_parity.py`: load `shared/triage-vectors/parity.v1.json` (UTF-8, same loader as Job 2). For every case of `kind: turn` and `kind: conversation`: build a session whose orchestrator uses the vector's scripted `l2`/`l3Script` (reuse Job 2's `MockL3`/`ScriptedTree` fixtures), feed each utterance through **`respond()` via `FakeSTT`** (not by calling the orchestrator directly — the whole point is exercising the voice path), collect `AdditionalOutputs`, and assert the vector's `expect` fields against the emitted `result` / non-conclusion behavior. Skip `kind: extract|normalize` cases (unit-level, already covered by Job 2) with an explicit skip reason so counts stay auditable.
2. Assert protocol invariants on every parity run: patient `transcript` output precedes any assistant output; `result` appears exactly once and only on concluded cases; every emitted message dict has ONLY the PRD-approved `type` values (`transcript`/`result`).
3. Handler-specific tests (extend `test_voice_handler.py`): empty-STT 3-strike copy escalation; concluded-session repeat utterance → fixed line, orchestrator call count unchanged; unknown webrtc_id → restart prompt; orchestrator exception → apology line, stream alive, no `result`.
4. Wire into CI: the existing `gateway-pytest` job picks these up automatically (`python -m pytest -q`); no new CI job. Ensure `numpy` is importable in CI via existing requirements (`onnxruntime` already pulls it) and that NO test downloads STT/TTS weights (fakes only — assert `get_stt_model` is never imported in the test session via a conftest guard fixture).

**Verification**
- `cd gateway && python -m pytest tests/test_voice_parity.py tests/test_voice_handler.py -v` → every applicable vector case id green through the voice path (Stage-3 gate line: "orchestrator parity vectors pass in voice path"), including `l1-runs-before-models` (MockL3 call count 0 through `respond()`), `question-cap-conversation`, `floor-*`, `fallback-*`.
- Full suite `cd gateway && python -m pytest -q` → green, runtime < 60 s (no model weights touched).

**Edge cases**
- Vector file case count changes upstream (Job 2 adds vectors) → this runner iterates ALL cases; a new incompatible `kind` fails loudly (`unknown kind`), same rule as Job 2's runners.
- Windows CI/dev: vectors read with explicit `encoding="utf-8"` (Hindi case).

---

### T12 — Config, compose, Dockerfile, docs wiring

**Files**
- Modify `gateway/config.py` (consolidate new vars: `VOICE_ENABLED=1`, `VOICE_GREETING`, `VOICE_SESSION_TTL_S=900`, `VOICE_MAX_SESSIONS_PER_USER=3`, `STT_ENGINE=moonshine`, `TTS_ENGINE=kokoro`, optional `TURN_URL`/`TURN_USERNAME`/`TURN_CREDENTIAL`)
- Modify `gateway/.env.example` (document all of the above)
- Modify `docker-compose.yml` (pass the new env through to the `gateway` service)
- Modify `gateway/Dockerfile` (optional weight pre-bake layer: `RUN python -c "from fastrtc import get_stt_model, get_tts_model; get_stt_model(); get_tts_model(model='kokoro')"` — sizes per T1 findings; keep it a separate late layer so code changes don't re-download)
- Modify `app/.env.example` (document optional `EXPO_PUBLIC_TURN_*`; `EXPO_PUBLIC_GATEWAY_URL` exists since Job 1)
- Modify `backend/README.md` or `docs/` gateway section (voice quickstart: env, emulator URL `http://10.0.2.2:8001`, curl smoke commands from T3/T7)

**Steps**
1. Add each var with default + comment; `VOICE_ENABLED=0` must cleanly skip adapter preload and the `/voice` mount (dev machines without GPU/bandwidth still run chat).
2. Compose: `gateway` service gains the env passthrough and (optionally) a named volume for the HF cache in dev to avoid re-downloads.
3. Verify the §13 emulator story: Android emulator reaches the gateway at `http://10.0.2.2:8001` — both the offer POST and the outputs SSE must use the SAME base URL from `EXPO_PUBLIC_GATEWAY_URL`.

**Verification**
- `docker compose up --build gateway` → boots; `curl http://localhost:8001/health` → `slots.stt/tts` `"ok (...)"` (or `not-loaded` when `VOICE_ENABLED=0`).
- `VOICE_ENABLED=0` boot → `/voice/webrtc/offer` returns 404, `/health` still 200, chat unaffected.
- Fresh `docker compose build gateway` twice → second build's weight layer is cached (no re-download).

**Edge cases**
- Render/prod deploy without TURN vars → STUN-only (documented limitation, Open questions Q5).
- HF cache volume absent in prod → weights baked into the image by the Dockerfile layer, cold start stays fast.

---

### T13 — Stage-3 manual gate execution (documented click-through)

**Files**
- None created (this task EXECUTES §6's manual script and checks the Stage-3 boxes in §7). Fix-forward any failures via the owning task above.

**Steps / Verification**
- Run the full §6 "Manual test script" below on a physical Android device (mic quality matters; emulator acceptable as fallback with host-mic passthrough) against `docker compose up` (db + Django + gateway with real `GEMINI_API_KEY` and downloaded voice models).
- The PRD Stage-3 gate is the pass bar: *full spoken conversation → correct card; interrupt works; offline → voice disabled w/ hint* — plus this plan's edge drills.

**Edge cases**
- Covered by the script itself (steps 5–12).

---

## 5. Edge-case catalog

| # | Case | Expected behavior | Covered by task # |
|---|------|-------------------|-------------------|
| 1 | Mic permission denied | `getUserMedia` rejection → typed `mic-permission` error state: explanation, "Open Settings" deep link, "Use text triage" CTA; no partial connection left | T8, T10 |
| 2 | ICE failure / cannot connect | 10 s gathering cap or `failed` state → `ice-failed` error UI with **fallback prompt to text triage** (§10.2) + retry | T8, T9, T10 |
| 3 | User silent 30 s | Client timer: 30 s → "Are you still there?" banner; 60 s → session auto-ends, `timeout` error state with restart + text CTAs. Server: TTL reaper independently frees memory | T9, T10 (UX); T4 (server) |
| 4 | User interrupts assistant mid-TTS | `can_interrupt=True` cuts TTS server-side; client maps `user-talking` during `assistantSpeaking` → `listening` instantly; the new utterance is a normal turn | T5, T9; manual step 6 |
| 5 | Network drop mid-conversation | Server state dropped on disconnect (§12); client shows `connection-lost` with transcript retained, offers **restart (fresh session) + text mode**; a `result` that already arrived wins over the error | T4, T9, T10 |
| 6 | Concurrent voice sessions, same user | Independent `webrtc_id`s → independent orchestrators + distinct `sessionUuid`s; both persist; cap at 3 per user → 429 with clear copy | T3, T4, T10 (`voice.busy`) |
| 7 | JWT expiry during long session | Offer-time verification gates setup; gateway persist may 401 → logged, non-fatal; app re-posts the received result with a fresh token; idempotent upsert dedupes | T6, T9 |
| 8 | STT returns empty string | No orchestrator turn, no question consumed; spoken reprompt; 3 consecutive empties → reprompt suggests text triage | T5 |
| 9 | Offline user opens voice entry points | Home mic button + voice screen disabled with "Voice needs internet — use chat instead." (§10.2); no connection attempt | T10 |
| 10 | Red-flag phrase spoken (e.g. "crushing chest pain going to my arm") | L1 fires inside the orchestrator before any model → `result` RED/L1 emitted, spoken §6 RED advice, EmergencyScreen in app with **no booking CTA**; Gemini never called | T5 (parity), T10; vectors via T11 |
| 11 | Gemini down / bad JSON during voice | Job 2 orchestrator's retry-then-YELLOW `fallback` conclusion flows through the normal concluded branch — spoken + carded + persisted | T5, T11 (vectors `fallback-*`) |
| 12 | User keeps talking after conclusion | Fixed "triage complete — check the app" line; orchestrator untouched; session reaped after grace | T5, T4 |
| 13 | Unauthenticated / wrong-role / not-ready offer | 401 / 403 (non-patient) / 503 (models unloaded) / 429 (session cap) — all before any WebRTC state exists | T3 |
| 14 | Outputs stream hijack (another user's `webrtc_id`) | `GET /voice/outputs` 403 unless the id is registered to the caller's `clerk_id` | T7 |
| 15 | Django down at conclusion | Gateway retry-once → `failed` (logged, no queue — §12); app re-post covers when Django returns (retry chip) | T6, T9 |
| 16 | Session evicted mid-conversation (TTL race) | Next utterance → spoken "session expired — restart" prompt; app restart flow | T4, T5 |
| 17 | Non-English speech (Hindi) | Moonshine (English STT) produces a poor transcript → flows to L3 like any unmapped text; no crash; known v3 limitation (§2 non-goals) | T5; noted, not "fixed" |
| 18 | Gateway restart mid-sessions | All voice state gone by design; clients get `connection-lost` recovery UI | T4, T9, T10 |

---

## 6. Test plan

### Unit / integration tests (every test listed)

| File | Test | Asserts |
|---|---|---|
| `gateway/tests/test_voice_adapters.py` | `test_default_factories` | `get_stt_adapter().name == "moonshine"`, `get_tts_adapter().name == "kokoro"` (no weight load triggered) |
| same | `test_unknown_engine_raises` | `STT_ENGINE=bogus` → startup error |
| same | `test_stt_none_coerced_to_empty` | underlying model returns `None` → `""` |
| same | `test_fakes_satisfy_protocols` | `FakeSTT`/`FakeTTS` pass `isinstance`-style Protocol checks (typing smoke) |
| `gateway/tests/test_voice_auth.py` | `test_offer_requires_auth` | no bearer → 401 |
| same | `test_offer_bad_token_401` | expired / wrong-iss forged JWT → 401 |
| same | `test_offer_non_patient_403` | doctor-role token → 403 |
| same | `test_offer_registers_auth_context` | valid offer → store has `webrtc_id → clerk_id` mapping before the answer returns |
| same | `test_offer_webrtc_id_collision_409` | id registered to another clerk_id → 409 |
| same | `test_offer_session_cap_429` | 4th concurrent session for one user → 429 |
| same | `test_offer_voice_not_ready_503` | adapters unloaded → 503 |
| `gateway/tests/test_voice_sessions.py` | `test_get_or_create_requires_auth_registration` | unknown webrtc_id → KeyError |
| same | `test_sessions_isolated_per_connection` | two ids, one user → different orchestrator states after different utterances |
| same | `test_reaper_evicts_idle` | fake clock past TTL → evicted; fresh session spared |
| same | `test_reaper_evicts_concluded_after_grace` | concluded + 120 s → evicted; concluded + 10 s → kept |
| same | `test_touch_defers_eviction` | touched session survives a reaper pass |
| `gateway/tests/test_voice_handler.py` | `test_greet_emits_transcript_and_tts` | greet yields assistant transcript output + ≥1 TTS chunk with the greeting text recorded by FakeTTS |
| same | `test_patient_transcript_emitted_before_reply` | ordering invariant |
| same | `test_empty_stt_reprompts_no_turn` | `""` transcript → reprompt output, orchestrator call count 0, no `result` |
| same | `test_empty_stt_third_strike_mentions_text` | 3rd consecutive `""` → reprompt contains text-triage suggestion |
| same | `test_conclusion_emits_result_once` | concluded turn → exactly one `{"type":"result"}` with full §8.5 camelCase keys |
| same | `test_conclusion_speaks_level_advice` | FakeTTS received text contains the §6 advice sentence for the level |
| same | `test_concluded_session_repeat_utterance` | fixed completion line, orchestrator untouched |
| same | `test_unknown_session_speaks_restart` | evicted id → restart prompt, no crash |
| same | `test_orchestrator_exception_apology_no_result` | injected exception → apology output, stream alive, no `result`, session not concluded |
| `gateway/tests/test_voice_parity.py` | `test_vector_<case-id>` (one per applicable shared vector) | Stage-3 gate: identical conclusions/behavior via `respond()`+FakeSTT as Job 2's direct runners — incl. `l1-runs-before-models` (MockL3 count 0), `question-cap-conversation`, `floor-*`, `fallback-*` |
| same | `test_protocol_types_whitelist` | every emitted output dict `type ∈ {transcript, result}` |
| `gateway/tests/test_voice_persist.py` | `test_forwards_bearer_token` | outgoing Django request carries the USER's `raw_token` |
| same | `test_maps_sessionid_to_sessionuuid` | body has `sessionUuid`, no `sessionId`, no `coughResultId` |
| same | `test_201_ok` / `test_200_upsert_ok` | both → `ok` |
| same | `test_401_failed_no_raise` | expired-token response → `failed`, warning logged, no exception |
| same | `test_5xx_retries_once` | first 500 then 201 → `ok`, exactly 2 requests |
| same | `test_duplicate_schedule_noop` | second schedule on same session → no second HTTP call |
| `gateway/tests/test_voice_outputs.py` | `test_outputs_requires_auth` / `test_outputs_wrong_user_403` / `test_outputs_unknown_id_404` | as named |
| same | `test_outputs_sse_framing` | queued fake output → `event: output` frame whose data round-trips |
| `app/src/voice/__tests__/protocol.test.ts` | `parses transcript and result messages` | both shapes accepted with exact fields |
| same | `rejects malformed and unknown types` | `null` returned, no throw |
| same | `maps data-channel log vocabulary` | each T1-documented value → correct speech state |
| `app/src/voice/__tests__/useVoiceSession.test.ts` | `happy path reaches concluded with ordered transcript` | scripted events → state sequence connecting→listening→…→concluded; transcript order preserved |
| same | `interrupt flips assistantSpeaking to listening` | `user-talking` during assistant speech → `listening` |
| same | `30s silence flags stillThere, 60s ends with timeout` | fake timers |
| same | `result beats connection-lost race` | result then error event → state stays `concluded` |
| same | `duplicate result ignored` | one `result` state transition, one re-post |
| same | `result triggers idempotent re-post` | `persistTriageSession` called with the received result + fresh token; failure → retry-chip state, still `concluded` |
| same | `unmount ends session` | `close()` called once |
| `app/src/voice/__tests__/voiceScreen.test.tsx` | `renders each state` | connecting/listening/assistantSpeaking/concluded/error snapshots-by-query |
| same | `RED result shows EmergencyScreen, no booking CTA` | §17.6 in the voice surface |
| same | `error state offers restart and text triage` | both CTAs present; mic-permission variant also shows Open Settings |
| same | `offline disables mic with hint` | mocked `expo-network` offline → disabled control + `voice.offlineHint` text |
| same | `disclaimer always visible in transcript view` | §17.3 |

### Manual test script (Stage-3 gate + edge drills)

Preconditions: `docker compose up` (db, Django, gateway with real `GEMINI_API_KEY`, voice models downloaded, `/health` all-ok); Expo dev client on a physical Android phone (same network / adb reverse); demo patient Clerk user signed in.

1. Patient home → mic button enabled (online). Tap → voice screen shows **Connecting…** then transitions as the assistant speaks **"Hi, tell me what's wrong."** — greeting audible through the SPEAKER and visible as an assistant bubble. **Expect:** state chip shows assistant-speaking, then listening.
2. Say: *"I've had a fever and a sore throat for two days."* **Expect:** your words appear as a patient bubble (reasonable transcription); assistant asks a follow-up aloud + in a bubble.
3. Answer *"no"*. **Expect:** concluded — assistant speaks the rationale + "You should see a doctor in the next few days." (or similar §6 advice); **UrgencyCard renders with the correct color, rationale, disclaimer, Find-a-doctor button.** (Stage-3 gate: full spoken conversation → correct card.)
4. `curl -H "Authorization: Bearer $PATIENT_TOK" http://localhost:8000/api/triage-sessions/` → **Expect:** the voice session persisted once, `transcript` matches the bubbles, correct `level`/`layerUsed`.
5. New session. Say: *"I have crushing chest pain spreading to my left arm."* **Expect:** immediate RED — spoken emergency advice, full-screen EmergencyScreen with "Call 112 now" and NO booking UI; gateway logs show NO Gemini call (L1).
6. New session. While the assistant is mid-sentence in a follow-up, START TALKING over it. **Expect:** TTS cuts off within ~0.5 s, UI flips to listening, your interruption is processed as the next turn. (Stage-3 gate: interrupt works.)
7. New session. Stay silent after the greeting. **Expect:** at ~30 s an "Are you still there?" banner; at ~60 s the session ends with the timeout message + "Try again" / "Use text triage" buttons.
8. New session. Mumble/blow into the mic so STT hears nothing meaningful. **Expect:** "Sorry, I didn't catch that…" spoken; after a 3rd failure the reprompt suggests text triage; question budget unaffected (a later real conversation still gets up to 5 questions).
9. Enable airplane mode BEFORE opening voice. **Expect:** home mic button disabled with "Voice needs internet — use chat instead."; voice screen (if navigated directly) shows the same disabled hint. (Stage-3 gate: offline → voice disabled w/ hint.) Disable airplane mode.
10. Start a session, get one follow-up in, then enable airplane mode mid-conversation. **Expect:** connection-lost error state with the transcript still visible + "Try again" and "Use text triage" CTAs; after disabling airplane mode, "Try again" starts a FRESH conversation (greeting again).
11. Deny mic permission (Android settings → revoke) and open voice. **Expect:** mic-permission error UI with "Open Settings" working deep link; no crash; "Use text triage" navigates to chat.
12. Second device (or web test page) with the SAME patient signed in: run a voice session while the phone session is live. **Expect:** both proceed independently; two distinct rows in step-4's curl output.
13. `curl http://localhost:8001/health` → **Expect:** `slots: {stt: "ok (moonshine)", tts: "ok (kokoro)", gemini: "ok", tree: "stub", redflags: "v1", ...}`.

---

## 7. Done checklist

- [ ] T1 spike done FIRST: `fastrtc` pinned in `gateway/requirements.txt`; `docs/superpowers/notes/job-3-fastrtc-findings.md` answers items (a)–(g) with evidence (§19 risk row)
- [ ] `STTAdapter`/`TTSAdapter` protocols frozen; Moonshine + Kokoro behind factories; handler imports ONLY the interfaces (D10) (T2)
- [ ] WebRTC offer endpoint Clerk-gated: 401/403/429/503/409 semantics tested; auth context registered per `webrtc_id` before answering (T3)
- [ ] Per-connection session dict keyed by `webrtc_id` with disconnect-hook and/or TTL cleanup + concluded-grace eviction; gateway keeps NO disk/DB state (§12) (T4)
- [ ] `Stream(ReplyOnPause(respond, can_interrupt=True, startup_fn=greet), modality="audio", mode="send-receive", concurrency_limit=10, time_limit=900)` mounted at `/voice`; echo spike deleted (T5)
- [ ] `AdditionalOutputs` protocol limited to `{type: transcript|result}` and result carries the full §8.5 shape (T5, T11 whitelist test)
- [ ] Empty-STT turns consume no question budget and reprompt (3-strike text hint) (T5)
- [ ] Gateway persists concluded results to `POST /api/triage-sessions/` forwarding the USER's JWT; 401-at-expiry degrades to the app-side idempotent re-post (T6, T9)
- [ ] Outputs delivery path shipped (`GET /voice/outputs` SSE bridge or data-channel-native per findings) with per-user ownership enforcement (T7)
- [ ] RN client: getUserMedia → offer/answer against FastRTC signaling → remote audio on speaker → protocol messages parsed from data channel + outputs stream (T8)
- [ ] `voice.tsx` implements all five §10.2 states; concluded reuses `UrgencyCard`/`EmergencyScreen`; RED shows no booking CTA (§17.6); errors offer restart + text-triage fallback (T9, T10)
- [ ] Mic entry points disabled offline with the §10.2 hint (T10)
- [ ] **Stage-3 test gate green:** all applicable parity vectors pass through `respond()` in pytest (T11), and manual script steps 1–13 pass on a device — spoken conversation → correct card, interrupt works, offline hint shown (T13)
- [ ] No new endpoint accepts patient audio/image uploads — voice audio exists only inside the WebRTC session, never stored (D5/§17.5); code-reviewed
- [ ] `docker compose up --build` boots gateway with voice ready (or cleanly disabled via `VOICE_ENABLED=0`); `/health` reports stt/tts truthfully (T2, T12)
- [ ] CI green: existing `gateway-pytest` + `app-jest` jobs now include all Job 3 tests

---

## 8. Risks & rollback notes

| Risk | Likelihood | Mitigation | Rollback |
|---|---|---|---|
| FastRTC API drift vs PRD §10.1 pseudocode (kwarg names, context API, AdditionalOutputs transport) | High (young library) | T1 spike-first ordering pins the version and records the real API before any dependent code; behavior (greet/interrupt/protocol) is the contract, identifiers are not | Pinned version never auto-upgrades; findings file makes a future upgrade a deliberate task |
| RN data channel / SSE flakiness on Android for protocol messages | Medium | Dual-path design: data channel for speech-state, SSE outputs bridge for transcript/result (canonical); both feed one parser — swapping transport touches only `client.ts` | Fall back to SSE-only; UI loses sub-second speech-state fidelity, nothing else |
| Moonshine mis-transcribes accents / medical terms → wrong features | Medium | L1 runs on the transcript (red-flag phrases are common words); L3 sees the raw transcript and §8.2's "uncertain → more urgent" bias; transcript bubbles let the user SEE the mis-hearing and correct themselves; adapters allow engine swap without handler changes | n/a — quality, not correctness, risk |
| Kokoro TTS latency makes conversations feel dead | Medium | `stream_tts_sync` chunk streaming starts audio before synthesis completes; keep replies one sentence (orchestrator questions already are); measure in T13 | Acceptable for v3 demo; engine swap path exists |
| Clerk JWT lifetime (~60 s) vs 15-min sessions breaks gateway persistence | High (by design) | Designed dual persistence: gateway attempt (may 401) + app idempotent re-post with fresh token; upsert by `sessionUuid` dedupes | Already the fallback; if Clerk template lifetime is raised (Open Q1) gateway path just starts succeeding |
| NAT/CGNAT on rural mobile networks defeats STUN-only ICE | Medium | Optional TURN env plumbed end-to-end (T8/T12); demo network controlled; ICE failure UX degrades to text triage — the offline-capable spine (D4) | Configure TURN creds, zero code change |
| Voice model weights bloat the gateway image / cold start | Low | Dockerfile pre-bake layer + dev cache volume; `VOICE_ENABLED=0` escape hatch keeps chat deployable anywhere | Flag off voice; chat unaffected |
| Reaper/handler thread-safety bugs under concurrency | Low | Single lock around the store; sessions are handler-thread-confined by webrtc_id; concurrency tests in T11; global cap 10 | Restart clears all state (stateless by design) |

**General rollback:** Job 3 is additive — new `gateway/voice/` package, new `app/src/voice/` package, one filled route file, config keys. Reverting the merge restores Stage-2 behavior exactly; there are no migrations, no data, and no changes to the triage brain. `VOICE_ENABLED=0` is a runtime kill switch that removes the entire voice surface without a deploy of the app (the app then sees 404 on offer → `offer-rejected` error UI → text-triage fallback).

---

## Open questions (PRD gaps — flagged, not silently invented)

1. **Clerk token lifetime vs gateway persistence.** §10.1 says the gateway persists "forwarding the user JWT", but Clerk session tokens default to ~60 s and voice sessions run up to 900 s (`time_limit`), so the forwarded token is usually expired at conclusion. This plan keeps the gateway attempt AND adds an app-side idempotent re-post on the `result` message (safe via Job 2's `sessionUuid` upsert). Alternatives: raise the `backend` JWT template lifetime in Clerk, or have the client push a fresh token mid-session. Confirm the dual-persist approach.
2. **AdditionalOutputs transport.** §10.2 says "data channel messages (AdditionalOutputs)", but FastRTC's documented non-Gradio pattern serves AdditionalOutputs server-side via `stream.output_stream(webrtc_id)` (bridged over SSE). T1 resolves what the pinned version actually does; the plan ships the SSE bridge as the canonical, web-reusable path either way. Confirm the SSE bridge is an acceptable reading of §10.2.
3. **Role restriction on `/voice`.** The PRD gates the offer with `verify_clerk_jwt` but doesn't state which roles may connect. Chose: `patient` only (voice triage lives in the `(patient)` route group, §7) → 403 otherwise. Confirm.
4. **30 s silence semantics.** The job spec demands a 30 s-silence session timeout; the PRD is silent on where/how. Chose: client-side UX (30 s "still there?" banner, 60 s auto-end) + independent server TTL reaper (900 s) for memory. ReplyOnPause cannot fire a handler on *no* speech, so a purely server-side spoken nudge isn't possible without a custom track — deferred. Confirm the split.
5. **TURN servers.** §13 defines no TURN configuration, but rural mobile NAT may require it. Plumbed optional `TURN_URL`/`TURN_USERNAME`/`TURN_CREDENTIAL` (gateway `rtc_configuration` + `EXPO_PUBLIC_TURN_*` in the app), default STUN-only. Decide whether the demo environment needs real TURN credentials (e.g. Cloudflare Calls / Twilio NTS — fastrtc has credential helpers).
6. **Interrupted-TTS transcript fidelity.** When the user barges in, the orchestrator transcript keeps the FULL assistant text even though only part was spoken. Persisted transcripts therefore record intent, not audio truth. Accepted for v3; flag if clinical review needs "as-heard" fidelity.
7. **Greeting/voice language.** Voice speaks English only in v3 (D10 defaults; §2 non-goal for multilingual voice) — including the greeting and §6 advice sentences, even when the app UI language is Hindi. UI bubbles are localized chrome around English audio. Confirm this asymmetry is acceptable for the demo.
8. **Per-user concurrent-session cap.** PRD sets only the global `concurrency_limit=10`. Chose a per-user cap of 3 (config `VOICE_MAX_SESSIONS_PER_USER`) to stop one account exhausting the global pool. Confirm or drop.
9. **Voice mode L2 tree.** The gateway tree slot is the Job 2 stub (`TREE_MODEL_PATH` unset → always falls through to L3), so voice conclusions before the artifact ships are L1/L3/fallback only and carry `usedStub: true` → the app card shows the DEMO badge (§9.2). Confirm that a DEMO badge on real-Gemini voice results is intended (it is, per §17.4 "any stub involved"), since users may find it confusing.
