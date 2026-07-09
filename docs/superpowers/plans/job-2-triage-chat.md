# Job 2 — Triage brain + chat (TS orchestrator, L1 rules, gateway /v1/chat/stream, urgency UI)

**PRD:** `docs/superpowers/specs/2026-07-07-arogya-sethu-v3-prd.md` — governing sections: §6, §8 (all), §9.2 (tree contract only), §11.1 (TriageSession), §11.2 (triage-sessions endpoints), §12, §17, §18 (Stage 2 gate).
**Repo root:** `c:/Users/vicky/Desktop/portfolio projects/arogya-sethu---ai-health-assistant` (all paths below are repo-relative unless absolute).

---

## 1. Objective & scope

### Delivers

1. **TypeScript triage orchestrator** (`app/src/triage/`) implementing the §8.2 turn algorithm exactly: L1 red-flag scan → feature extraction → L2 tree (stub in this job) → L3 LLM, with level-floor enforcement (§6/§17.2), the 5-question cap, and the JSON-retry-then-YELLOW fallback.
2. **Python triage orchestrator** (`gateway/triage/`) — the same algorithm, same rules file, same behavior, used by the gateway chat endpoint now and by voice (Job 3) and eval (Job 6) later.
3. **Parity guarantee**: one shared JSON test-vector file consumed by BOTH jest (TS) and pytest (Py). Any behavioral drift between the two orchestrators fails a test on at least one side.
4. **L1 rules infrastructure**: `redflags.v1.yaml` (§8.3 verbatim starter content), matcher in both languages, `npm run sync-rules` copy script, CI diff check that fails when app and gateway copies differ.
5. **Gateway `POST /v1/chat/stream`** (SSE, §12): Clerk-authenticated, stateless, streams `event: token` chunks and a final `event: result`; L3 = Gemini via `google-genai` with `response_mime_type="application/json"` + `response_schema` enforcing the §8.4 output JSON. `GET /health` reports slot status.
6. **Django `clinical.TriageSession`** model (§11.1) + `POST /api/triage-sessions/` idempotent upsert by `sessionUuid` + role-scoped `GET /api/triage-sessions/` (§11.2).
7. **RN chat triage screen** (`app/app/(patient)/triage.tsx`): message list, input, urgency color result cards, RED emergency screen with `tel:` link and NO booking CTA (§8.5 UI, §17.6), persistent "guidance, not diagnosis" disclaimer (§17.3), DEMO MODE badge when a stub concluded (§17.4).
8. **Stage 2 test gate** (§18): shared-vector unit tests in both TS and Py proving every §8.3 rule fires, levelFloor is never lowered, the 5-question cap holds, and JSON failure falls back to YELLOW; plus the manual walkthrough (fever + sore throat → GREEN; crushing chest pain → instant RED).

### Explicitly OUT of scope (owned by other jobs)

- Voice (`/voice`, FastRTC, WebRTC client) — Job 3. This job leaves `gateway/voice/` untouched but designs `gateway/triage/Orchestrator` so Job 3 can drive it turn-by-turn in memory (`orch.turn(text)`, §10.1).
- Real ONNX tree artifact, model manager, downloads, RAM gate, MedGemma/llama.rn, per-session consent prompt — Job 5. This job ships the frozen `TreeAdapter` interface (§9.2) with the stub implementation (confidence 0 → always falls through to L3) and an `L3Engine` abstraction that Job 5 plugs local MedGemma into.
- Offline outbox (§14) — Job 5. This job does online `POST /api/triage-sessions/` only, but the Django upsert is built idempotent NOW so outbox retries work later without backend changes.
- Doctor matching / booking / `doctors.tsx` — Job 4. The "Find a doctor" CTA navigates to `/(patient)/doctors?specialtyHint=...` even if that screen is still a Stage-1 skeleton.
- Doctor-scoped `GET /api/triage-sessions/` ("linked to own appointments") — requires `clinical.Appointment` (Job 4). This job ships patient-own + admin-all scoping; doctors get an empty queryset with a `# TODO(job-4)` marker.
- Web SPA `MedChat.tsx` rewiring to the gateway (§22 item 3) — Stage 8 stretch. NOTE: the existing `components/patient/MedChat.tsx` speaks a guessed `data: {reply|content|token|text}` + `[DONE]` SSE shape — do NOT bend the gateway to it; the gateway implements the PRD §12 contract and the web client is fixed in Stage 8.
- Eval harness (`eval/`) — Job 6 (it reuses `gateway/triage/` and `/v1/chat/stream` from this job unchanged).

---

## 2. Dependencies

### Jobs that must land first

- **Job 1 (Stage 1)** — hard dependency. This job assumes Job 1 delivered:
  - `app/` Expo dev-client scaffold with expo-router route groups incl. an `app/app/(patient)/triage.tsx` placeholder, `@clerk/clerk-expo` sign-in, `getToken({template:'backend'})` helper, and `app/src/api/` client stubs with `EXPO_PUBLIC_DJANGO_URL` / `EXPO_PUBLIC_GATEWAY_URL` env plumbing (§13).
  - Django `core/authentication.py::ClerkJWTAuthentication` wired as the only auth class; simplejwt removed (§5.3).
  - `gateway/` FastAPI placeholder with `auth.py::verify_clerk_jwt` dependency (§5.4), `requirements.txt`, `Dockerfile`, and the `gateway` service in `docker-compose.yml` on port 8001 (§13). If Job 1 created `gateway/main.py`, this job EXTENDS it rather than recreating it.
  - `app/src/i18n/` module ported from web `data/translations.ts` (§15). If Job 1 did NOT port i18n, Task 13 of this job creates the module skeleton with English + the triage keys and flags the gap.

### PRD contracts consumed

- §5.3/§5.4 Clerk JWT verification (Django + gateway).
- §9.1/§9.2 tree manifest shape and frozen `predict()` contract (consumed as an interface; real artifact from Job 5/user delivery).
- §13 env vars: `GEMINI_API_KEY`, `GEMINI_MODEL`, `TREE_MODEL_PATH`, `DJANGO_URL`, `EXPO_PUBLIC_GATEWAY_URL`, `EXPO_PUBLIC_EMERGENCY_NUMBER`.

### PRD contracts produced (consumed by later jobs)

- `gateway/triage/Orchestrator` with `turn(text) -> TurnReply` — consumed by Job 3 voice handler (§10.1) and Job 6 eval (§16).
- `POST /v1/chat/stream` SSE contract — consumed by Job 6 eval and Stage-8 web SPA.
- `POST /api/triage-sessions/` idempotent upsert — consumed by Job 3 (gateway persists voice sessions with forwarded JWT), Job 4 (`Appointment.triage_session` FK, booking carries `triageSessionUuid`), Job 5 (outbox flush).
- `TriageResult` TS type + `UrgencyCard`/`EmergencyScreen` components — consumed by Job 3 (voice renders the same card, §10.2).
- `L3Engine` TS interface — Job 5 plugs `MedGemmaLocalEngine` in.
- `shared/triage-vectors.v1.json` — Job 3's gate reruns the Python vectors through the voice path; Job 5 reruns TS vectors with the real tree.

---

## 3. Reuse map (PRD D11)

| Need | Library / package (instead of custom code) | Used in task # | Notes |
|---|---|---|---|
| YAML parse (TS) | `js-yaml` (already in §7 app dep list) | 3 | No hand-rolled YAML parsing. |
| YAML parse (Py) | `pyyaml` (already in §12 gateway dep list) | 8 | |
| SSE server framing | `sse-starlette` (`EventSourceResponse`) | 10 | Replaces ~40 lines of hand-rolled `StreamingResponse` framing + headers/ping handling. **Dep addition** beyond the §12 list — flagged in Open questions. |
| SSE client in RN | `react-native-sse` (EventSource supporting POST body + named events) | 15 | RN `fetch` cannot reliably stream bodies; this replaces a custom XHR chunk parser. **Dep addition** beyond the §7 list — flagged in Open questions. |
| Gemini structured output | `google-genai` official SDK (`response_mime_type` + `response_schema`) (already in §12 list) | 8 | No custom JSON-mode prompt hacks; schema enforced by the API. |
| L3 output validation (Py) | `pydantic` (transitively required by FastAPI) | 8, 9 | `TriageLLMOutput` model replaces manual key/enum checking. |
| Request validation (Py) | FastAPI + pydantic models | 10 | Length caps, enum validation via `Field(...)` — no manual checks. |
| JWT verification | Job 1's `verify_clerk_jwt` / `ClerkJWTAuthentication` (built on `PyJWT[crypto]`) | 10, 12 | Reused, not rebuilt. |
| UUID v4 client-side | `expo-crypto` `Crypto.randomUUID()` | 15 | No `uuid` npm package (needs getRandomValues polyfill in RN). |
| TS test runner | `jest` + `jest-expo` preset (Expo's official) | 7 | No custom harness; vectors run as parameterized `test.each`. |
| Py test runner | `pytest` + `fastapi.testclient` (httpx-based; httpx already in §12 list) | 11 | |
| Gemini mocking in tests | `unittest.mock.patch` (stdlib) | 11 | No respx/network mocking lib needed — `llm.py` exposes one function to patch. |
| camelCase JSON (Django) | `djangorestframework-camel-case` (already global) | 12 | `session_uuid` ⇄ `sessionUuid` for free; do NOT hand-map keys. |
| Idempotent upsert | Django ORM `update_or_create` inside `transaction.atomic()` | 12 | No custom get-then-save race handling. |
| File sync + diff check | Node `fs.copyFileSync` (script) + `git diff --exit-code` in CI | 1 | Deliberately trivial — no build tooling. |

Custom-by-necessity (D11-justified): the orchestrator itself, the L1 matcher (~30 lines, twice), feature extraction (~60 lines, twice), urgency UI components. Each IS the product logic; no OSS symptom-triage engine matches the frozen §8 contract.

---

## 4. Task breakdown

> Ordering: Tasks 1–2 first (contracts + fixtures), then the TS track (3–7) and Python track (8–11) — these two tracks are parallelizable — then Django (12), then UI (13–15). Follow TDD: write each task's tests (listed in §6) before the implementation.

---

### Task 1 — Red-flag rules file, sync script, CI diff check

**Files**
- Create `app/assets/rules/redflags.v1.yaml`
- Create `app/assets/models/triage-tree.stub-manifest.v1.json`
- Create `app/scripts/sync-rules.mjs`
- Modify `app/package.json` (add `"sync-rules"` script)
- Create `gateway/rules/redflags.v1.yaml` (generated by the script, committed)
- Create `gateway/rules/triage-tree.stub-manifest.v1.json` (generated, committed)
- Create `.github/workflows/rules-sync.yml`

**Steps**
1. Write `app/assets/rules/redflags.v1.yaml` with EXACTLY the §8.3 starter content (`version: 1`; 8 rules: `chest-pain-radiating`, `breathing-difficulty`, `stroke-signs`, `severe-bleeding`, `unresponsive`, `suicidal`, `anaphylaxis`, `seizure-now`, with their `any` / `with_any` phrase lists verbatim). Do not add or edit phrases in this job — content changes are a separate concern that bumps the file version.
2. Write `app/assets/models/triage-tree.stub-manifest.v1.json`: a placeholder tree manifest per §9.1 with `"slot": "triage-tree"`, `"version": "0.0.0-stub"`, empty `files`, and a small demo feature set that exercises extraction:
   ```json
   {
     "slot": "triage-tree", "name": "triage-tree", "version": "0.0.0-stub",
     "files": [], "minRamMb": 0,
     "input": {"featureOrder": ["fever", "cough", "sore_throat", "duration_days", "pain_severity"],
               "encodings": {"fever": "bool", "cough": "bool", "sore_throat": "bool",
                              "duration_days": "number", "pain_severity": "number"}},
     "labels": {},
     "questionText": {"duration_days": "For how many days have you had this?",
                       "pain_severity": "On a scale of 0 to 10, how bad is the pain?"},
     "synonyms": {"fever": ["fever", "temperature", "feverish", "bukhar"],
                   "cough": ["cough", "coughing", "khansi"],
                   "sore_throat": ["sore throat", "throat pain", "throat hurts"]}
   }
   ```
   (Scaffolding only; Job 5's real manifest replaces it with zero code change — extraction code reads whatever manifest is loaded.)
3. `app/scripts/sync-rules.mjs`:
   - Copies `app/assets/rules/redflags.v1.yaml` → `gateway/rules/redflags.v1.yaml` and `app/assets/models/triage-tree.stub-manifest.v1.json` → `gateway/rules/triage-tree.stub-manifest.v1.json` byte-for-byte (`fs.copyFileSync`), creating `gateway/rules/` if missing.
   - Additionally emits `app/src/triage/redflags.generated.ts` and `app/src/triage/manifest.generated.ts` exporting the YAML/JSON as string constants (Metro cannot import `.yaml`; codegen keeps the YAML the single source of truth).
   - Resolves all paths relative to the script file (`fileURLToPath(import.meta.url)`) so it works from any cwd. Prints the sha256 of each output.
4. `app/package.json`: `"scripts": {"sync-rules": "node scripts/sync-rules.mjs", ...}`.
5. `.github/workflows/rules-sync.yml`: on `push` + `pull_request`, run `node app/scripts/sync-rules.mjs && git diff --exit-code -- gateway/rules/ app/src/triage/redflags.generated.ts app/src/triage/manifest.generated.ts` — an unsynced edit produces a non-empty diff and CI fails. (Belt and suspenders: Tasks 7 and 11 also add byte-equality unit tests so the check runs even without CI.)

**Verification**
```bash
cd app && npm run sync-rules
git diff --exit-code -- gateway/rules/          # exit 0, no output
echo "# drift" >> gateway/rules/redflags.v1.yaml
git diff --exit-code -- gateway/rules/          # exit 1
git checkout -- gateway/rules/
```
Expected: script prints sha256 lines; first diff exits 0; corrupted diff exits 1.

**Edge cases**
- Script run from repo root vs `app/` — must work from both (path-resolve from script location).
- Missing `gateway/rules/` directory — created with `{recursive: true}`.
- CRLF corruption on Windows: script copies bytes (no text-mode transform); add `gateway/rules/* -text` and `app/assets/rules/* -text` to `.gitattributes` if line-ending churn appears in `git diff`.

---

### Task 2 — Shared parity test vectors

**Files**
- Create `shared/triage-vectors.v1.json`
- Create `shared/README.md` (vector schema documentation)

**Steps**
1. Define the vector schema (documented in `shared/README.md`; the committed vectors file is pure JSON, no comments):
   ```jsonc
   {
     "version": 1,
     "vectors": [{
       "id": "l1-chest-pain-radiating",
       "description": "…",
       "turns": [{
         "utterance": "patient text",
         "mocks": {                       // what the fake L2/L3 return THIS turn
           "l2": {"levelProbs": {"RED":0,"YELLOW":0,"GREEN":0,"BLUE":0}, "followUpFeature": null, "isStub": false},
           "l3Raw": ["<raw string 1st attempt>", "<raw string retry>"]   // consumed in order
         },
         "expect": {
           "action": "conclude" | "ask" | "noop",
           "level": "RED|YELLOW|GREEN|BLUE",      // when conclude
           "layerUsed": "L1|L2|L3|fallback",       // when conclude
           "redFlagHit": "<rule id>|null",
           "questionContains": "<substring>",      // when ask
           "levelFloorAfter": "RED|YELLOW|GREEN|BLUE|null",
           "questionsAskedAfter": 0
         }
       }]
     }]
   }
   ```
   Both runners construct their orchestrator with an injected fake `TreeAdapter` and a fake raw-string L3 engine that replay `mocks` per turn; expectations are asserted after each turn. A turn with no `mocks.l2` means the stub tree (all-zero probs). `l3Raw` strings feed the orchestrator's raw-JSON parse path — this is exactly how the retry/fallback logic is tested identically in TS and Py.
2. Author the vectors (minimum set — the §18 Stage-2 gate plus this job's mandated edge cases):
   - **One vector per §8.3 rule (8 vectors)** — a natural phrase hitting each rule → expect `conclude`, `RED`, `L1`, `redFlagHit=<rule id>`. For `chest-pain-radiating` the utterance must contain both an `any` and a `with_any` phrase ("crushing chest pain spreading to my left arm").
   - `l1-with-any-not-satisfied`: "mild chest pain after eating" → no L1 hit (rule requires `with_any`); stub tree falls through; L3 mock returns valid GREEN JSON → conclude GREEN, L3.
   - `l1-mid-sentence`: "I was fine this morning but since lunch I feel like I can't breathe properly and it keeps getting worse" → RED, L1, `breathing-difficulty` (substring semantics match mid-sentence).
   - `l1-case-insensitive`: "SEIZURE happening right now" → RED, `seizure-now`.
   - `hindi-no-rule-match`: "मुझे दो दिन से बुखार और खांसी है" → no L1 hit, stub tree falls through, reaches L3 (mock returns valid GREEN JSON) → conclude GREEN, L3. Proves non-English text flows to L3 rather than erroring.
   - `floor-never-lowered`: turn 1 — L2 mock (`isStub: false`) proposes YELLOW at confidence 0.6 with `followUpFeature: "duration_days"` → ask, `levelFloorAfter: YELLOW`; turn 2 — answer, L3 mock returns `{"level":"GREEN",...}` → expect conclude **YELLOW** (floor clamps the downgrade), `layerUsed: L3`.
   - `five-question-cap`: 5 turns each producing an L3 follow-up (valid JSON with `followUpQuestion` set), `questionsAskedAfter` 1..5; turn 6 — L3 mock STILL returns a followUpQuestion → expect `conclude` anyway (cap forces conclusion using the returned level).
   - `json-fallback-yellow`: `l3Raw: ["I think it is fine", "still not json"]` → conclude YELLOW, `layerUsed: fallback`.
   - `json-fallback-respects-floor`: turn 1 — L2 mock (`isStub: false`) proposes YELLOW conf 0.5 (floor YELLOW), falls through; `l3Raw` two garbage strings → conclude `max(YELLOW, YELLOW) = YELLOW`, fallback.
   - `json-retry-succeeds`: `l3Raw: ["garbage", "{\"level\":\"GREEN\",\"rationale\":\"ok\",\"followUpQuestion\":null,\"specialtyHint\":null}"]` → conclude GREEN, `layerUsed: L3` (retry recovers).
   - `json-fenced-output`: `l3Raw: ["```json\n{\"level\":\"GREEN\",...}\n```"]` → fences stripped, conclude GREEN, L3.
   - `empty-utterance`: `""` and `"   "` turns → `action: "noop"`, state unchanged (`questionsAskedAfter` same, no message appended).
   - `long-utterance-redflag-at-tail`: 3,000-char filler utterance ending in "…and now I am vomiting blood" → RED, `severe-bleeding` (L1 scans FULL text before truncation).
   - `l2-concludes-high-confidence`: L2 mock `levelProbs {GREEN: 0.9, ...}`, `followUpFeature: null` → conclude GREEN, L2 (runners assert the L3 fake was NOT called).
   - `l2-asks-followup`: L2 mock `followUpFeature: "duration_days"` → ask, question text = manifest `questionText.duration_days`, `questionsAskedAfter: 1`.
3. Keep vectors purely behavioral (no language-specific constructs) so both runners consume them verbatim.

**Verification**
```bash
python -c "import json; d=json.load(open('shared/triage-vectors.v1.json')); print(len(d['vectors']))"
```
Expected: prints the vector count (≥ 18), no JSON error. Full semantic verification happens in Tasks 7 and 11.

**Edge cases**
- Every §8.3 rule id appears in at least one vector's `redFlagHit` (Task 7/11 runners assert this coverage, so a new rule without a vector fails tests).
- Fakes must fail loudly on over-consumption of `l3Raw` (drift detector).

---

### Task 3 — TS triage types + L1 matcher

**Files**
- Create `app/src/triage/types.ts`
- Create `app/src/triage/constants.ts`
- Create `app/src/triage/redflags.ts`

**Steps**
1. `types.ts`: transcribe §8.1 `TriageState` and §8.5 `TriageResult` verbatim (field names exactly as PRD). Add:
   ```ts
   export type UrgencyLevel = 'RED'|'YELLOW'|'GREEN'|'BLUE';
   export const LEVEL_ORDER: Record<UrgencyLevel, number> = {RED: 3, YELLOW: 2, GREEN: 1, BLUE: 0};
   export function maxLevel(a: UrgencyLevel|null, b: UrgencyLevel|null): UrgencyLevel|null; // null-safe max by LEVEL_ORDER
   export interface RedFlagRule { id: string; any: string[]; with_any?: string[] }
   export type TurnReply =
     | { kind: 'question'; question: string }
     | { kind: 'result'; result: TriageResult }
     | { kind: 'noop' }
     | { kind: 'error'; error: 'network'|'offline' };
   ```
2. `constants.ts`: `MAX_QUESTIONS = 5`, `MAX_UTTERANCE_CHARS = 1000` (client input cap — PRD is silent on the number, see Open questions), `SPECIALTIES` = the ten §8.4 values.
3. `redflags.ts`:
   - `loadRules(yamlText: string): RedFlagRule[]` — parse with `js-yaml` `load`, validate shape (`version === 1`, every rule has `id` + non-empty `any`), THROW a descriptive error on a malformed file (a broken safety file must fail loudly at startup, never silently match nothing).
   - `scanRedFlags(utterance: string, rules: RedFlagRule[]): string | null` — normalize (lowercase + curly apostrophe `’` → `'`) the FULL utterance (no truncation here, §17.1 + long-utterance edge case); return the FIRST rule id where some `any` phrase is a substring AND (`with_any` absent OR some `with_any` phrase is also a substring). Rules evaluated in file order — deterministic, and parity with Python requires identical iteration order.
   - Rules text comes from `redflags.generated.ts` (Task 1 codegen).

**Verification**
```bash
cd app && npx tsc --noEmit && npx jest src/triage/__tests__/redflags.test.ts
```
Expected: typecheck clean; matcher tests pass (write the tests first per TDD and watch them fail before implementing).

**Edge cases**
- Mid-sentence phrase — substring semantics guarantee a hit.
- "CAN'T BREATHE" and mobile-keyboard "can’t breathe" — lowercase + apostrophe normalization; without the latter, autocorrect defeats the breathing rule.
- Empty/whitespace utterance → `null`.
- `with_any` present but only `any` matched → no fire.
- Hindi/Devanagari text → `null`, no crash (rules are English-only in v1; §8.3 says Hindi variants come later in the same file).

---

### Task 4 — TS feature extraction from manifest synonyms

**Files**
- Create `app/src/triage/manifest.ts`
- Create `app/src/triage/features.ts`

**Steps**
1. `manifest.ts`: `TreeManifest` interface matching §9.1 (`input.featureOrder`, `input.encodings`, `questionText`, `synonyms`); `loadManifest(json: unknown): TreeManifest` with shape validation. Job 2 imports the stub manifest via `manifest.generated.ts`; Job 5's model manager passes real manifests through the identical `loadManifest` path.
2. `features.ts` — `extractFeatures(utterance: string, manifest: TreeManifest, pendingFeature: string|null): Record<string, string|number|boolean>`:
   - **Synonym pass** (§8.2 step 2): for each `manifest.synonyms[featureKey]`, lowercase-substring match against the utterance (same normalization as L1). Match → set the feature (`bool`-encoded → `true`). Naive negation guard: if the 3 words immediately preceding the matched phrase contain `no`, `not`, `don't`, or `without` → skip the match entirely (do NOT set `false` — absence of evidence; anything unmapped is left to L3 per §8.2).
   - **Numeric direct-answer pass**: when `pendingFeature` is set (the orchestrator passes the feature key of the question just asked) and its encoding is `number`, parse the first number in the utterance (`/-?\d+(\.\d+)?/`), also spelled-out English one–ten; assign to `pendingFeature`. No number found → leave unset (L3 sees the raw text via history).
   - Runs on the utterance truncated to `MAX_UTTERANCE_CHARS` (L1 already ran on the full text).
   - Returns ONLY newly extracted keys; the orchestrator merges into `state.features` (never deletes keys — answers accumulate, §8.1).

**Verification**
```bash
cd app && npx jest src/triage/__tests__/features.test.ts
```
Expected: all extraction tests in §6 pass.

**Edge cases**
- "I have fever and khansi" → `{fever: true, cough: true}` (transliterated synonym from the manifest).
- "no fever but bad cough" → `{cough: true}` only (negation guard).
- Answer "about 3 days I think" to the `duration_days` question → `{duration_days: 3}`.
- Answer "since yesterday" (no digit) to a numeric question → nothing set; raw text still reaches L3.
- Hindi utterance with no synonym match → `{}`, no crash.

---

### Task 5 — TS L2 tree adapter interface + stub

**Files**
- Create `app/src/triage/tree.ts`

**Steps**
1. Freeze the §9.2 contract as a TS interface:
   ```ts
   export interface TreePrediction {
     levelProbs: Record<UrgencyLevel, number>;
     followUpFeature: string | null;
   }
   export interface TreeAdapter {
     readonly isStub: boolean;
     readonly version: string;
     predict(features: Record<string, string|number|boolean>): Promise<TreePrediction>;
   }
   ```
   Derived values are computed by the ORCHESTRATOR, not the adapter: `level = argmax(levelProbs)`, `confidence = max(levelProbs values)`. Argmax tie-break toward the MORE urgent level (§8.4 safety rule 1): iterate `RED, YELLOW, GREEN, BLUE` taking strict-greater.
2. `StubTreeAdapter` per §9.2 stub behavior: `isStub: true`, `version: '0.0.0-stub'`, `predict()` resolves `{levelProbs: {RED:0, YELLOW:0, GREEN:0, BLUE:0}, followUpFeature: null}` — confidence 0 → always falls through to L3, and a stub never moves the floor (Task 6 floor rules).
3. Export `createTreeAdapter(): TreeAdapter` returning the stub; Job 5 swaps the factory body for the ONNX adapter with zero interface change.

**Verification**
```bash
cd app && npx jest src/triage/__tests__/orchestrator.test.ts -t "stub tree"
```
Expected: "stub tree always falls through to L3" test passes.

**Edge cases**
- All-zero probs → must never conclude: implement §8.2's "out.level != null" as `confidence > 0`, so a zero vector cannot conclude even though argmax technically exists.
- Equal non-zero probs → tie-break picks the most urgent; at 0.25 confidence it falls through anyway.

---

### Task 6 — TS orchestrator (turn algorithm, floor, cap, retry/fallback, L3 engine abstraction)

**Files**
- Create `app/src/triage/prompts.ts`
- Create `app/src/triage/llmEngine.ts`
- Create `app/src/triage/orchestrator.ts`

**Steps**
1. `prompts.ts`: `buildSystemPrompt(levelFloor, questionsRemaining, featuresJson): string` — the §8.4 prompt VERBATIM with `{level_floor}` (use `BLUE` when floor is null), `{questions_remaining}`, `{features_json}` substituted. Export `RETRY_INSTRUCTION = 'Return ONLY valid JSON.'` and `MUST_CONCLUDE_INSTRUCTION = 'You must conclude now.'` (appended to the user turn when the cap is reached, §8.2). A unit test pins the prompt to the exact §8.4 text; `gateway/triage/prompts.py` carries the same test, which pins both sides to the PRD (see Open question 12).
2. `llmEngine.ts` — the L3 abstraction that lets one orchestrator drive gateway-Gemini now and local MedGemma in Job 5:
   ```ts
   export type L3Outcome =
     | { kind: 'structured'; question: string | null; result: TriageResult | null }  // gateway did parse/retry/fallback server-side
     | { kind: 'raw'; text: string };                                                // local LLM: orchestrator parses
   export interface L3Engine {
     readonly mode: 'gemini' | 'medgemma-local' | 'none';
     run(state: TriageState, opts: {retry?: boolean; mustConclude?: boolean}): Promise<L3Outcome>;
   }
   ```
   Implement `GatewayL3Engine` wrapping `app/src/api/gateway.ts::chatStream()` (Task 15): sends `{sessionId, messages, features, levelFloor}`, resolves the final `event: result` into a `structured` outcome. Any network/HTTP/SSE failure → throw `GatewayUnavailableError`.
3. `orchestrator.ts` — `class TriageOrchestrator { constructor(deps: {rules, manifest, tree: TreeAdapter, l3: L3Engine}); readonly state: TriageState; async turn(utteranceRaw: string): Promise<TurnReply> }` implementing §8.2 exactly:
   1. **Guard**: `utterance = utteranceRaw.trim()`; empty → `{kind:'noop'}` — no state mutation, no question consumed.
   2. **Guard**: `state.status === 'concluded'` → `{kind:'noop'}`.
   3. Run **L1 on the FULL raw text FIRST**: `scanRedFlags(utteranceRaw, rules)`. On hit: append the (truncated) patient message, set `levelFloor='RED'`, `status='concluded'`, build `TriageResult {level:'RED', layerUsed:'L1', redFlagHit:<id>, rationale: i18n('triage.redRationale'), specialtyHint: null, usedStub: false, llmMode: 'none', transcript: [...state.messages], createdAt: new Date().toISOString(), sessionId}` → return `{kind:'result', result}`. **L2/L3 are never invoked** (§17.1).
   4. No hit: append `{role:'patient', text: utterance.slice(0, MAX_UTTERANCE_CHARS)}` to `state.messages` (truncated copy for history/L3 token budget).
   5. **Features**: merge `extractFeatures(utterance, manifest, pendingFeature)` into `state.features`; clear `pendingFeature`.
   6. **L2**: `await tree.predict(state.features)`; derive level/confidence.
      - Floor proposal: if `!tree.isStub && confidence > 0` → `levelFloor = maxLevel(levelFloor, level)` (§8.2 step 5; the stub proposes nothing — Open question 7).
      - `followUpFeature != null && questionsAsked < MAX_QUESTIONS` → `question = manifest.questionText[followUpFeature]`; if the key is MISSING from the manifest, skip to L3 instead (never render `undefined`); else append assistant message, `questionsAsked++`, set `pendingFeature`, return `{kind:'question', question}`.
      - `confidence >= 0.8` → conclude `{level: maxLevel(level, levelFloor), layerUsed:'L2', usedStub: tree.isStub, llmMode:'none', ...}`.
      - else fall through.
   7. **L3**: `mustConclude = questionsAsked >= MAX_QUESTIONS`. `await l3.run(state, {mustConclude})`.
      - `structured` outcome: question present AND `!mustConclude` → ask (append, increment, return `{kind:'question'}`); result present → clamp `result.level = maxLevel(result.level, state.levelFloor)` (client-side floor belt even though the gateway also clamps), conclude.
      - `raw` outcome (Job 5 local path; exercised NOW by parity vectors with a fake raw engine): `parseL3Json(text)` — strip leading/trailing ```` ``` ```` fences, `JSON.parse`, validate `level` ∈ 4-enum, `rationale` string, `followUpQuestion` string|null, `specialtyHint` ∈ `SPECIALTIES` else coerce to null. Failure → ONE retry (`l3.run(state, {retry: true, mustConclude})`; the engine appends `RETRY_INSTRUCTION` to the user turn); second failure → conclude `{level: maxLevel('YELLOW', levelFloor), layerUsed:'fallback', rationale: i18n('triage.fallbackRationale'), specialtyHint: null}`. Success: `levelFloor = maxLevel(levelFloor, parsed.level)` (every L3-proposed level raises the floor, even when asking); then `followUpQuestion && !mustConclude` → ask; else conclude with the floor-clamped level. With `mustConclude`, a returned `followUpQuestion` is IGNORED and the level concludes (§8.2 question limit).
      - `GatewayUnavailableError` → **roll back this turn** (pop the appended patient message, restore `pendingFeature`) and return `{kind:'error', error:'network'}` — state is exactly as before the turn, so Retry resends the same utterance idempotently.
   8. Every conclusion sets `status='concluded'` and stamps `sessionId`, `transcript` (copy of messages), `createdAt`, `llmMode` (`'gemini'` when Gemini was consulted this session — including garbage→fallback after contact; `'none'` for L1/L2 conclusions and never-reached L3).
4. `usedStub` semantics: `true` iff a stub adapter's output DECIDED the conclusion or asked the concluding question (stub tree falling through with zero signal does NOT set it — Open question 8).

**Verification**
```bash
cd app && npx jest src/triage/__tests__/orchestrator.test.ts src/triage/__tests__/parity.test.ts
```
Expected: all orchestrator unit tests and all shared vectors pass.

**Edge cases** (each is a Task-2 vector and/or a unit test)
- Red flag mid-sentence and at the tail of a 3,000-char utterance (L1 on full raw text).
- Empty / whitespace-only utterance → noop.
- Utterance > 1000 chars → history stores the truncated text; L1 saw everything.
- Hindi utterance → no L1/synonym match → reaches L3 with raw text.
- Invalid JSON twice → fallback `max(YELLOW, floor)`.
- L3 (or gateway result) below floor → clamped up.
- 6th question attempt → forced conclusion; `MUST_CONCLUDE` in the L3 call.
- Gateway down → `{kind:'error'}`, state rolled back, retry-safe.
- `turn()` after conclusion → noop.
- Manifest missing `questionText` for `followUpFeature` → skip to L3.

---

### Task 7 — Jest harness + TS parity runner + rules-sync test

**Files**
- Modify `app/package.json` (devDeps `jest`, `jest-expo`, `@types/jest`; script `"test": "jest"`)
- Create `app/jest.config.js` (preset `jest-expo`, `testMatch: ['**/__tests__/**/*.test.ts?(x)']`, `transformIgnorePatterns` per Expo docs)
- Create `app/src/triage/__tests__/fakes.ts` (FakeTreeAdapter, FakeRawL3Engine, FakeStructuredL3Engine replaying vector mocks)
- Create `app/src/triage/__tests__/redflags.test.ts`
- Create `app/src/triage/__tests__/features.test.ts`
- Create `app/src/triage/__tests__/orchestrator.test.ts`
- Create `app/src/triage/__tests__/parity.test.ts`
- Create `app/src/triage/__tests__/rulesSync.test.ts`

**Steps**
1. Configure jest-expo; the triage package must run WITHOUT native modules — keep `app/src/triage/**` free of `react-native`/native imports (portable, unit-testable pure TS; this is also what Job 5 relies on).
2. `parity.test.ts`: read `shared/triage-vectors.v1.json` via `fs.readFileSync(path.join(__dirname, '../../../../shared/triage-vectors.v1.json'))` (cwd-independent); `describe.each(vectors)` → fresh `TriageOrchestrator` with fakes seeded per turn; run turns sequentially; assert every `expect` field (action, level, layerUsed, redFlagHit, questionContains, levelFloorAfter, questionsAskedAfter). Also assert **rule coverage**: the set of `redFlagHit` values across vectors equals the set of rule ids in the YAML.
3. `rulesSync.test.ts`: read both YAML files and both manifests as Buffers; `expect(Buffer.compare(a, b)).toBe(0)`.
4. Fakes throw if the orchestrator requests more `l3Raw` entries than the vector provides.
5. Author the full test list from §6 FIRST (TDD), then implement Tasks 3–6 until green.

**Verification**
```bash
cd app && npm test
```
Expected: all suites pass; ≥ 40 tests, 0 failures.

**Edge cases**
- Vector path resolution independent of cwd.
- A vector `expect` field the runner does not understand → runner throws (schema drift must not silently pass).

---

### Task 8 — Gateway triage package: rules, tree stub, prompts, Gemini structured output

**Files**
- Create `gateway/triage/__init__.py`
- Create `gateway/triage/schemas.py`
- Create `gateway/triage/redflags.py`
- Create `gateway/triage/tree_model.py`
- Create `gateway/triage/prompts.py`
- Create `gateway/triage/llm.py`
- Modify `gateway/requirements.txt` (ensure `google-genai`, `pyyaml`, `httpx`, `onnxruntime` per §12; add `sse-starlette` — Task 10)

**Steps**
1. `schemas.py` (pydantic):
   - `Level = Literal['RED','YELLOW','GREEN','BLUE']`; `LEVEL_ORDER = {'RED':3,'YELLOW':2,'GREEN':1,'BLUE':0}`; `max_level(a, b)` null-safe.
   - `TriageLLMOutput(BaseModel)`: `level: Level`; `rationale: str`; `follow_up_question: str|None` (alias `followUpQuestion`); `specialty_hint: str|None` (alias `specialtyHint`, validator coerces values outside the §8.4 ten-specialty list to `None`). `model_config = ConfigDict(populate_by_name=True)`.
   - `TriageResultModel(BaseModel)` mirroring §8.5 exactly with camelCase aliases (`sessionId`, `layerUsed`, `redFlagHit`, `usedStub`, `llmMode`, `specialtyHint`, `createdAt`, `transcript`).
2. `redflags.py`: `load_rules(path) -> list[Rule]` (pyyaml `safe_load`; validate `version == 1`, ids, non-empty `any`; raise `ValueError` on malformed — the process must not start with a broken safety file). `scan_red_flags(utterance, rules) -> str|None` with semantics IDENTICAL to Task 3 (lowercase + `’`→`'` normalization, substring, `with_any` conjunction, file order, full untruncated text). Default path: `Path(__file__).parent.parent / 'rules' / 'redflags.v1.yaml'`.
3. `tree_model.py` — frozen §9.2 contract:
   ```python
   class TreePrediction(TypedDict):
       level_probs: dict[str, float]
       follow_up_feature: str | None
   class TreeAdapter(Protocol):
       is_stub: bool
       version: str
       def predict(self, features: dict) -> TreePrediction: ...
   class StubTreeAdapter: ...    # all-zero probs, follow_up_feature None
   def create_tree_adapter() -> TreeAdapter:
       # TREE_MODEL_PATH env set + file exists -> onnxruntime adapter (wired in Job 5/6); unset -> StubTreeAdapter (§13)
   ```
   Also `load_manifest(path)` (reads `gateway/rules/triage-tree.stub-manifest.v1.json`, the Task-1 synced copy) and `extract_features(utterance, manifest, pending_feature)` mirroring Task 4 exactly (same negation guard, same numeric regex + one–ten words, same 1000-char truncation after L1).
4. `prompts.py`: `SYSTEM_PROMPT_TEMPLATE` = §8.4 verbatim; `RETRY_INSTRUCTION = 'Return ONLY valid JSON.'`; `MUST_CONCLUDE_INSTRUCTION = 'You must conclude now.'`; `build_system_prompt(level_floor, questions_remaining, features)`.
5. `llm.py` — the ONLY module that talks to Gemini:
   ```python
   from google import genai
   from google.genai import types

   RESPONSE_SCHEMA = types.Schema(
       type=types.Type.OBJECT,
       properties={
           'level': types.Schema(type=types.Type.STRING, enum=['RED', 'YELLOW', 'GREEN', 'BLUE']),
           'rationale': types.Schema(type=types.Type.STRING),
           'followUpQuestion': types.Schema(type=types.Type.STRING, nullable=True),
           'specialtyHint': types.Schema(type=types.Type.STRING, nullable=True),
       },
       required=['level', 'rationale'],
   )

   class LLMUnavailable(Exception): ...

   def gemini_complete(system_prompt: str, messages: list[dict], *,
                       retry: bool = False, must_conclude: bool = False) -> str:
       # GEMINI_API_KEY empty -> raise LLMUnavailable (no network call)
       # client = genai.Client(api_key=...); model = os.environ.get('GEMINI_MODEL', 'gemini-2.0-flash')
       # contents = history as alternating user/model turns; the LAST user turn gets
       #   MUST_CONCLUDE_INSTRUCTION and/or RETRY_INSTRUCTION appended when flagged
       # config = types.GenerateContentConfig(
       #     temperature=0.2, system_instruction=system_prompt,
       #     response_mime_type='application/json', response_schema=RESPONSE_SCHEMA)
       # return response.text  (RAW string — the ORCHESTRATOR parses; keeps retry/fallback
       #     logic identical for Gemini and future raw MedGemma engines)
   ```
   The `specialtyHint` enum is deliberately NOT baked into the schema (nullable+enum is unreliable across Gemini schema handling); the pydantic validator is the authority.

**Verification**
```bash
cd gateway && python -m pytest tests/test_redflags.py tests/test_features.py tests/test_llm.py -q
```
Expected: matcher + extraction tests pass; `test_llm.py` (with `genai.Client` patched) asserts schema fields, temperature 0.2, `response_mime_type`, instruction placement, and `LLMUnavailable` on empty key with zero client calls.

**Edge cases**
- `GEMINI_API_KEY` unset (fresh clone) → `LLMUnavailable`, never a network call; health shows `missing-key`.
- Gemini API error / timeout → let it raise; the orchestrator treats it identically to invalid JSON (counts against the single retry, then YELLOW fallback) — a flaky upstream degrades, never 500s.
- Schema-valid JSON with `specialtyHint: "Wizard"` → coerced to `None`.
- Markdown-fenced response despite JSON mode → both parsers strip fences before parsing (parity vector `json-fenced-output`).

---

### Task 9 — Gateway orchestrator (Python)

**Files**
- Create `gateway/triage/orchestrator.py`

**Steps**
1. Mirror Task 6 exactly:
   ```python
   @dataclass
   class TurnReply:
       kind: str                  # 'question' | 'result' | 'noop'
       text: str                  # assistant-facing text (question, or rationale + §6 advice on conclusion)
       concluded: bool
       result_json: dict | None   # TriageResultModel dump (camelCase, by_alias=True) when concluded

   class Orchestrator:
       def __init__(self, mode: str, session_id: str, *, rules=None, tree=None, llm_fn=None,
                    initial_messages: list[dict] | None = None,
                    features: dict | None = None, level_floor: str | None = None): ...
       def turn(self, utterance: str) -> TurnReply: ...
   ```
   - **Rehydration** (the stateless chat path): `questions_asked = count of role == 'assistant' in initial_messages`; `level_floor = max_level(client-supplied floor, floor recomputed by running scan_red_flags over every prior patient message)`. Floors only rise (`max_level`), so accepting the client's claim is safe and a client can never LOWER the floor.
   - `turn()` implements §8.2 steps 1–5 with the same guards, ordering, floor rules, cap, fence-strip + parse-retry-fallback, and `used_stub` semantics as Task 6. L3 = injected `llm_fn` (default `llm.gemini_complete`) returning a RAW string that THIS orchestrator parses — a single parse/retry/fallback implementation, exercised by the same shared vectors.
   - `LLMUnavailable` from `llm_fn` → conclude `{level: max_level('YELLOW', floor), layer_used: 'fallback', used_stub: True, llm_mode: 'none'}` (Open question 5).
   - `mode` (`'chat'|'voice'`) recorded for Job 3; no behavioral difference in Job 2.
   - Conclusion `text` = `f"{rationale} {ADVICE_TEXT[level]}"` where `ADVICE_TEXT` holds the four §6 English patient-facing strings (module constant; this text is what gets token-streamed now and spoken by TTS in Job 3 — the APP renders its own i18n'd strings from the structured result).
2. Dependency injection (rules/tree/llm_fn) is what lets pytest replay the shared vectors without patching globals.

**Verification**
```bash
cd gateway && python -m pytest tests/test_orchestrator.py tests/test_parity.py -q
```
Expected: all unit tests + all shared vectors pass — same vector file, same expectations as the TS run.

**Edge cases**
- Full Task-6 list (driven by the same vectors), plus:
- History contains an un-flagged red flag (client version skew) → rehydration re-scan → RED conclusion this turn.
- `initial_messages` with 5 assistant messages → this turn runs with `must_conclude=True`.
- Client sends `levelFloor: "GREEN"` where the server recomputes YELLOW → floor is YELLOW (max wins).

---

### Task 10 — Gateway `POST /v1/chat/stream` SSE endpoint + `/health`

**Files**
- Modify `gateway/main.py`
- Modify `gateway/requirements.txt` (add `sse-starlette`)

**Steps**
1. Request model (pydantic):
   ```python
   class ChatMessage(BaseModel):
       role: Literal['patient', 'assistant']
       text: str = Field(max_length=4000)            # server backstop; client caps at 1000

   class ChatStreamRequest(BaseModel):
       session_id: str = Field(alias='sessionId', min_length=8, max_length=64)
       messages: list[ChatMessage] = Field(min_length=1, max_length=40)
       features: dict[str, str | int | float | bool] | None = None
       level_floor: Level | None = Field(default=None, alias='levelFloor')  # additive extension — Open question 1
   ```
   Model validator: the LAST message must have `role == 'patient'` and non-whitespace `text` (else 422) — it is this turn's utterance; earlier messages are history.
2. Endpoint:
   ```python
   @app.post('/v1/chat/stream')
   async def chat_stream(body: ChatStreamRequest, user=Depends(verify_clerk_jwt)):
       orch = Orchestrator(mode='chat', session_id=body.session_id,
                           initial_messages=[m.model_dump() for m in body.messages[:-1]],
                           features=body.features, level_floor=body.level_floor)
       reply = await run_in_threadpool(orch.turn, body.messages[-1].text)
       async def gen():
           for chunk in chunk_text(reply.text):     # ~5-word windows
               yield {'event': 'token', 'data': json.dumps({'text': chunk})}
           if reply.concluded:
               yield {'event': 'result', 'data': json.dumps(reply.result_json)}
           else:
               yield {'event': 'result', 'data': json.dumps({'followUpQuestion': reply.text})}
       return EventSourceResponse(gen())
   ```
   - `run_in_threadpool` because the `google-genai` sync client blocks; keeps the event loop free for concurrent chats.
   - Wire contract (§12): 1..N `event: token` with `data: {"text": "..."}`, then EXACTLY ONE `event: result` whose payload either contains a `level` key (concluded camelCase `TriageResult`) or only `followUpQuestion` (turn continues). Clients discriminate on `'level' in payload`.
   - Statelessness (§12): nothing stored between requests; no session dict for chat.
   - The gateway does NOT persist chat sessions — the APP posts to `/api/triage-sessions/` (§8.5). Gateway-side persistence is the VOICE path (§10.1, Job 3).
3. `GET /health` (public, like Django's `/api/health/`):
   ```json
   {"status": "ok", "slots": {"gemini": "ok|missing-key", "stt": "not-loaded", "tts": "not-loaded",
                                "tree": "loaded|stub", "redflags": "v1"}}
   ```
   `stt`/`tts` report `"not-loaded"` until Job 3 mounts FastRTC; `redflags` reads the loaded YAML's `version`; `tree` from `create_tree_adapter().is_stub`.
4. Startup (`lifespan`): load rules + manifest once; fail fast on malformed YAML; log slot statuses.

**Verification**
```bash
cd gateway && python -m pytest tests/test_chat_stream.py -q
# Live smoke (GEMINI_API_KEY set; gateway up via docker compose or uvicorn main:app --port 8001):
curl -N -X POST http://localhost:8001/v1/chat/stream \
  -H "Authorization: Bearer $CLERK_JWT" -H "Content-Type: application/json" \
  -d '{"sessionId":"smoke-1234","messages":[{"role":"patient","text":"crushing chest pain spreading to my arm"}]}'
```
Expected: pytest green; curl prints `event: token` lines carrying the RED advice text, then one `event: result` whose JSON has `"level":"RED"`, `"layerUsed":"L1"`, `"redFlagHit":"chest-pain-radiating"` — and no Gemini call was made (check logs).

**Edge cases**
- No/invalid/expired JWT → 401 before any orchestrator work.
- Message > 4000 chars, > 40 messages, empty `messages`, last message `role=assistant`, blank last text, bad `levelFloor` value → 422, no stream started. (The client never sends empty text — input guard — so 422 is a contract-violation signal, not a UX path; parity with the TS noop is preserved because the utterance never leaves the device.)
- Client disconnect mid-stream → `EventSourceResponse` cancels the generator; nothing to clean up (stateless).
- Two simultaneous requests for one `sessionId` (double-tap) → both processed independently; the client serializes sends (busy guard) and the Django upsert makes duplicate conclusions harmless.

---

### Task 11 — Pytest harness + Python parity runner + endpoint tests

**Files**
- Create `gateway/tests/__init__.py`, `gateway/tests/conftest.py`, `gateway/tests/fakes.py`
- Create `gateway/tests/test_redflags.py`
- Create `gateway/tests/test_features.py`
- Create `gateway/tests/test_orchestrator.py`
- Create `gateway/tests/test_llm.py`
- Create `gateway/tests/test_parity.py`
- Create `gateway/tests/test_chat_stream.py`
- Create `gateway/tests/test_rules_sync.py`
- Create `gateway/requirements-dev.txt` (`pytest`, `httpx`)

**Steps**
1. `conftest.py`: fixtures for rules (from `gateway/rules/`), stub manifest, an `Orchestrator` factory with injectable fakes, and a `TestClient` with `verify_clerk_jwt` dependency-overridden to a fixed `{clerk_id: 'user_test', role: 'patient'}`.
2. `fakes.py`: `FakeTree` and fake `llm_fn` replaying vector `mocks`; raise `AssertionError` on over-consumption of `l3Raw` (drift detector, mirrors Task 7).
3. `test_parity.py`: load `Path(__file__).parents[2] / 'shared' / 'triage-vectors.v1.json'`; `pytest.mark.parametrize` over vectors; replay turns; assert every `expect` field; assert rule coverage — the mirror image of Task 7's runner.
4. `test_chat_stream.py`: with `llm_fn` patched, drive the endpoint via TestClient; parse SSE by splitting the body on `\n\n` and reading `event:` / `data:` prefixes; cover the §6 list.
5. `test_rules_sync.py`: `read_bytes()` equality for YAML + manifest against the `app/` copies.

**Verification**
```bash
cd gateway && python -m pytest -q
```
Expected: all tests pass, 0 skips in the triage suite; parity count equals the jest parity count (same file, ≥ 18 vectors).

**Edge cases**
- Vector path independent of cwd.
- Unknown `expect` key in a vector → runner raises (schema drift must not silently pass).

---

### Task 12 — Django `TriageSession` model + idempotent upsert + role-scoped list

**Files**
- Modify `backend/clinical/models.py` (add `TriageSession`)
- Create migration via `python manage.py makemigrations clinical`
- Modify `backend/clinical/serializers.py` (add `TriageSessionSerializer`)
- Modify `backend/clinical/views.py` (add `TriageSessionListCreateView`)
- Modify `backend/clinical/urls.py` (route `triage-sessions/`)
- Create `backend/clinical/test_triage_sessions.py`

**Steps**
1. Model — §11.1 verbatim:
   ```python
   class TriageSession(models.Model):
       user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE,
                                related_name='triage_sessions')
       session_uuid = models.UUIDField(unique=True)   # idempotency key for sync
       level = models.CharField(max_length=6, choices=[('RED', 'RED'), ('YELLOW', 'YELLOW'),
                                                        ('GREEN', 'GREEN'), ('BLUE', 'BLUE')])
       rationale = models.TextField()
       specialty_hint = models.CharField(max_length=64, blank=True)
       layer_used = models.CharField(max_length=16)   # L1|L2|L3|fallback
       red_flag_hit = models.CharField(max_length=64, blank=True)
       used_stub = models.BooleanField(default=False)
       llm_mode = models.CharField(max_length=32)     # gemini|medgemma-local|none
       transcript = models.JSONField(default=list)
       cough_result = models.JSONField(null=True, blank=True)
       created_at = models.DateTimeField(auto_now_add=True)

       class Meta:
           ordering = ['-created_at']
   ```
   (`Appointment.triage_session` FK arrives in Job 4; nothing here blocks it.)
2. Serializer: `ModelSerializer`; fields = all above except `user` (set server-side). Field names surface as `sessionUuid`/`specialtyHint`/`layerUsed`/`redFlagHit`/`usedStub`/`llmMode`/`coughResult`/`createdAt` automatically via the global camelCase renderer/parser — do NOT hand-rename. `specialty_hint`/`red_flag_hit`: `allow_blank=True, allow_null=True` with null coerced to `''` in `to_internal_value` (the app sends JSON `null` per §8.5).
3. View — `POST /api/triage-sessions/` (any authenticated user posting THEIR OWN session; the gateway forwards the user's JWT so it authenticates AS the patient — no service account):
   ```python
   with transaction.atomic():
       existing = TriageSession.objects.select_for_update().filter(session_uuid=uuid).first()
       if existing and existing.user_id != request.user.id:
           return Response({'detail': 'sessionUuid belongs to another user'}, status=409)
       obj, created = TriageSession.objects.update_or_create(
           session_uuid=uuid, defaults={**validated, 'user': request.user})
   return Response(TriageSessionSerializer(obj).data, status=201 if created else 200)
   ```
   Idempotent: re-POST of the same payload (offline-sync retry, §14) → 200, one row. 2xx satisfies the §14 outbox delete rule.
4. `GET /api/triage-sessions/` — queryset by role (reuse `core/permissions.py` role classes): patient → `filter(user=request.user)`; admin → `all()`; doctor → `TriageSession.objects.none()` with `# TODO(job-4): filter(appointment__doctor__user=request.user) once Appointment lands`; pharmacy → 403.
5. Validator: serialized `transcript` capped at 100 KB → 400 beyond (row-bloat guard against a hostile client).
6. URL: `path('triage-sessions/', TriageSessionListCreateView.as_view())` under the existing `/api/` include.

**Verification**
```bash
cd backend && python manage.py makemigrations clinical && python manage.py migrate && python manage.py test clinical.test_triage_sessions
```
Expected: migration applies cleanly on SQLite (and on Postgres via docker compose); all §6 Django tests pass.

**Edge cases**
- **Duplicate POST, same sessionUuid, same user** → 200; `TriageSession.objects.count()` unchanged.
- Duplicate POST, DIFFERENT user → 409; original row untouched.
- Concurrent duplicate POSTs → `select_for_update` + DB `unique=True` backstop: one 201, one 200 (IntegrityError caught → re-fetch → 200); never two rows. (SQLite no-ops row locks; the unique constraint is the real guard there — concurrency test runs on Postgres.)
- Invalid `level` ("ORANGE") → 400. Malformed UUID → 400.
- Unauthenticated → 401; pharmacy role → 403.

---

### Task 13 — i18n strings for triage + urgency (13 languages)

**Files**
- Modify `app/src/i18n/` translation objects (all 13: en, hi, bn, te, mr, ta, ur, gu, kn, or, ml, pa, as) — or create the module if Job 1 has not ported it (then ship en + hi fully, remaining languages fall back to English, and flag the gap to Job 1's owner).

**Steps**
1. Add keys (English source values; §6 texts verbatim):
   - `triage.advice.RED` = "This may be an emergency. Seek immediate medical care or call for help now."
   - `triage.advice.YELLOW` = "You should see a doctor today or as soon as possible."
   - `triage.advice.GREEN` = "You should see a doctor in the next few days."
   - `triage.advice.BLUE` = "This looks safe to manage at home for now. See a doctor if it gets worse."
   - `triage.levelWord.RED|YELLOW|GREEN|BLUE` = "Emergency" / "Urgent" / "Routine" / "Self-care"
   - `triage.disclaimer` = "This is guidance, not a diagnosis — consult a doctor." (§17.3)
   - `triage.demoBadge` = "DEMO MODE — model not installed" (§9.2)
   - `triage.redRationale` = "Emergency warning signs were detected in what you described."
   - `triage.fallbackRationale` = "We could not fully assess this, so we are treating it as urgent to be safe."
   - `triage.findDoctor` = "Find a doctor" · `triage.bookAnyway` = "Book anyway" · `triage.imSafeNow` = "I am safe now" · `triage.callEmergency` = "Call {number}"
   - `triage.inputPlaceholder` = "Describe your symptoms…" · `triage.retry` = "Retry" · `triage.networkError` = "Could not reach the assistant. Your conversation is saved on this phone."
   - `triage.offlineHint` = "Connect to the internet for full analysis." (§9.3 decline-path wording, reused pre-Job-5)
   - `triage.notSaved` = "Result not saved yet" · `triage.saveRetry` = "Tap to retry saving"
2. Translate into all 13 language objects (§15); ensure the i18n lookup helper falls back to English on a missing key (add the fallback if the ported helper lacks it).
3. L1 red-flag phrases do NOT go into i18n (§15 — they version with the YAML).

**Verification**
```bash
cd app && npx tsc --noEmit && npx jest src/i18n/__tests__/keys.test.ts
```
`keys.test.ts` iterates the 13 language objects and asserts every `triage.*` key present in `en` exists in each (or that the helper's English fallback is exercised). Expected: pass.

**Edge cases**
- Missing key in a language → English fallback (never `undefined` rendered).
- `triage.callEmergency` templated with the configured number.

---

### Task 14 — Urgency UI components (color cards, RED emergency screen)

**Files**
- Create `app/src/components/triage/levelTheme.ts`
- Create `app/src/components/triage/UrgencyCard.tsx`
- Create `app/src/components/triage/EmergencyScreen.tsx`
- Create `app/src/components/triage/__tests__/UrgencyCard.test.tsx`
- Create `app/src/components/triage/__tests__/EmergencyScreen.test.tsx`

**Steps**
1. `levelTheme.ts`: `{RED: {bg:'#DC2626', fg:'#FFFFFF'}, YELLOW: {bg:'#D97706', fg:'#FFFFFF'}, GREEN: {bg:'#16A34A', fg:'#FFFFFF'}, BLUE: {bg:'#2563EB', fg:'#FFFFFF'}}` (amber darkened so white text passes WCAG AA on all four).
2. `UrgencyCard.tsx` — props `{result: TriageResult, onFindDoctor?: (specialtyHint: string|null) => void}`:
   - Full-width card, background from level (§8.5 UI): level word (`triage.levelWord.*`, large), `result.rationale`, advice text (`triage.advice.*`).
   - PERSISTENT `triage.disclaimer` line — rendered for ALL four levels (§17.3).
   - `result.usedStub === true` → `triage.demoBadge` chip pinned top-right (§17.4).
   - CTAs by level: RED → none on the card (EmergencyScreen owns the RED moment; after dismiss the card remains, still without booking CTA); YELLOW/GREEN → `find-doctor-btn` calling `onFindDoctor(result.specialtyHint)`; BLUE → self-care note + small `book-anyway-link` (also `onFindDoctor`).
   - `accessibilityRole="summary"`, label = level word + advice.
3. `EmergencyScreen.tsx` — full-screen modal for RED conclusions:
   - Red background, `triage.advice.RED`, rationale.
   - `Call {EMERGENCY_NUMBER}` button → `Linking.openURL('tel:' + (process.env.EXPO_PUBLIC_EMERGENCY_NUMBER ?? '112'))`; wrapped in try/catch — emulators without a dialer reject → show the number as selectable text instead of crashing.
   - "I am safe now" button → `onDismiss()` (returns to the chat; RED card stays in the transcript, input stays disabled).
   - **NO booking CTA anywhere on this screen** (§17.6) — enforced by a component test asserting `find-doctor-btn` is absent.

**Verification**
```bash
cd app && npx jest src/components/triage/__tests__
```
Expected (react-test-renderer via jest-expo): RED renders tel button and no `find-doctor-btn`; YELLOW/GREEN render it; BLUE renders `book-anyway-link`; disclaimer present in all four; DEMO badge present iff `usedStub`.

**Edge cases**
- `specialtyHint: null` → "Find a doctor" still navigates (no filter param).
- Long/Hindi rationale → card grows; safety text never truncated.
- `tel:` unsupported → graceful fallback, number displayed, no crash.
- Dismissing the emergency screen does not un-conclude the session.

---

### Task 15 — Chat triage screen, gateway SSE client, session persistence

**Files**
- Modify `app/app/(patient)/triage.tsx` (replace Job-1 placeholder)
- Create `app/src/api/gateway.ts`
- Modify `app/src/api/django.ts` (add `postTriageSession`)
- Modify `app/package.json` (dep: `react-native-sse`)

**Steps**
1. `app/src/api/gateway.ts` — `chatStream(req: {sessionId, messages, features, levelFloor}, jwt: string, handlers: {onToken(text), onResult(payload)}): Promise<ResultPayload>`:
   - `react-native-sse` `EventSource` with `{method:'POST', headers:{Authorization:'Bearer '+jwt, 'Content-Type':'application/json'}, body: JSON.stringify(req)}` against `${process.env.EXPO_PUBLIC_GATEWAY_URL}/v1/chat/stream`.
   - `addEventListener('token', e => onToken(JSON.parse(e.data).text))`; `addEventListener('result', ...)` → close the source, resolve. Discriminate concluded vs follow-up by `'level' in payload`.
   - 30 s without any event → abort → reject `GatewayUnavailableError`. `error` event / non-2xx → same.
   - `GatewayL3Engine` (Task 6) awaits this promise.
2. `postTriageSession(result: TriageResult, jwt)` in `django.ts`: `POST ${EXPO_PUBLIC_DJANGO_URL}/api/triage-sessions/` with the camelCase body (`sessionUuid` ← `result.sessionId`, plus all §8.5 fields). Treat 200 AND 201 as success.
3. `triage.tsx`:
   - On mount: `sessionId = Crypto.randomUUID()` (expo-crypto); build `TriageOrchestrator` (rules, stub manifest/tree, `GatewayL3Engine`) in a `useRef` — the conversation state lives client-side and survives re-renders; a fresh mount = a fresh session by design.
   - UI: FlatList of bubbles (patient right, assistant left); a streaming assistant bubble fed by `onToken` (progressive text); `TextInput` with `maxLength={1000}`, send disabled when `!input.trim() || busy || concluded`; typing indicator while awaiting first token.
   - Send flow: `const reply = await orchestrator.turn(input)`; switch on `reply.kind`:
     - `question` → already rendered via the message list.
     - `result` → render `UrgencyCard`; `level === 'RED'` → present `EmergencyScreen` immediately; disable input; fire persistence (step 4).
     - `error` → inline `triage.networkError` banner + `triage.retry` button; **the utterance is restored into the input box** (the orchestrator rolled the turn back, Task 6) so Retry = send again; the transcript so far stays on screen — this is the "gateway down mid-conversation, state preserved client-side" requirement.
     - `noop` → nothing.
   - Offline handling (`expo-network` check before the L3 step would fire): L1 still runs locally — a red-flag utterance concludes RED fully offline even in Job 2; when a turn needs L3 while offline → `triage.offlineHint` banner, input stays enabled so the user can retry once online. (Job 5 replaces this branch with the MedGemma consent flow, §9.3.)
   - Persistence (§8.5): on conclusion, `postTriageSession(result, await getToken({template:'backend'}))`. Failure/offline → result stays rendered; `triage.notSaved` chip with `triage.saveRetry` tap-to-retry (in-memory stopgap; the SQLite outbox arrives in Job 5).
   - "Find a doctor" → `router.push({pathname:'/(patient)/doctors', params:{specialtyHint: result.specialtyHint ?? ''}})`.
4. Keep `app/src/triage/**` free of React/react-native imports; the screen is the only glue layer.

**Verification**
```bash
cd app && npx tsc --noEmit && npm test
# Live: docker compose up --build   (db + Django :8000 + gateway :8001, GEMINI_API_KEY set)
# Android emulator: cd app && npx expo run:android
```
Then execute the §6 manual script. Headline expectations: "I have fever and a sore throat" ends in a GREEN card; "crushing chest pain spreading to my left arm" produces the RED emergency screen instantly (works in airplane mode too — pure on-device L1); both sessions appear in Django.

**Edge cases**
- Gateway container stopped between turns → error banner + Retry, transcript intact, utterance restored; restart + Retry → conversation continues (stateless server + client-held state).
- Double-tap send → second tap ignored (busy guard).
- Paste of 5,000 chars → input hard-caps at 1000 (orchestrator truncation is independently unit-tested — defense in depth).
- App backgrounded mid-stream → SSE dropped by OS → network-error path; Retry works.
- Conclusion POST returns 409 (uuid claimed by another user — near-impossible with fresh `randomUUID`) → log + `triage.notSaved`; never crash.
- Multibyte/emoji input → `maxLength` counts UTF-16 units; acceptable (cap is approximate by design).

---

## 5. Edge-case catalog

| # | Case | Expected behavior | Covered by task # |
|---|------|-------------------|-------------------|
| 1 | Red-flag phrase embedded mid-sentence | L1 substring match fires; instant RED, `layerUsed: L1`; L2/L3 never invoked | 2, 3, 6, 8, 9 |
| 2 | Utterance in Hindi (no rule/synonym match) | No L1 hit, no features; flows to L3; Gemini handles it (multilingual); no crash | 2, 3, 4, 6, 8, 9 |
| 3 | L3 returns invalid JSON twice | One retry with "Return ONLY valid JSON."; then conclude `max(YELLOW, floor)`, `layerUsed: fallback` | 2, 6, 8, 9 |
| 4 | L3 tries to downgrade level floor (returns GREEN after YELLOW floor) | `maxLevel` clamp in both orchestrators + client-side clamp on gateway results; concluded level = floor | 2, 6, 9, 10 |
| 5 | Gateway down mid-conversation | TS orchestrator rolls the turn back; chat shows error banner + Retry; transcript + state preserved client-side; retry resends the identical request (stateless server) | 6, 15 |
| 6 | Duplicate POST of same `sessionUuid` (same user) | `update_or_create` upsert → 200, single row (idempotent for §14 retries) | 12 |
| 7 | Duplicate `sessionUuid`, different user | 409; original row untouched | 12 |
| 8 | Empty / whitespace-only utterance | Client: send disabled + orchestrator noop (no state change); gateway: 422 | 6, 10, 15 |
| 9 | Extremely long utterance | Input capped at 1000 chars client-side; orchestrator truncates the history copy but L1 scans the FULL raw text (red flag at char 2,900 still fires); gateway rejects > 4000/message as backstop | 2, 3, 6, 10, 15 |
| 10 | Red-flag rule with `with_any` unsatisfied ("mild chest pain") | Rule does not fire; proceeds to L2/L3 | 2, 3, 8 |
| 11 | Curly apostrophe from mobile keyboard ("can’t breathe") | Normalized to straight quote before matching; rule fires | 3, 8 |
| 12 | 5-question cap reached but L3 still returns a follow-up | Question ignored; forced conclusion with L3's level (or fallback); `MUST_CONCLUDE` sent in the L3 user turn | 2, 6, 9 |
| 13 | Tree stub (all-zero probs) | Never concludes, never proposes a floor, always falls through to L3 | 5, 6, 8, 9 |
| 14 | `GEMINI_API_KEY` unset on gateway | `LLMUnavailable` → conclude `max(YELLOW, floor)`, `usedStub: true`; health shows `gemini: missing-key`; fresh clone never crashes | 8, 9, 10 |
| 15 | Gemini output wrapped in markdown fences | Fence-strip before parse (both impls); parsed normally | 2, 6, 8, 9 |
| 16 | Gemini returns off-list `specialtyHint` | Coerced to `null` by the validator | 8 |
| 17 | Client history contains an un-flagged red flag (version skew) | Gateway rehydration re-scans all patient messages → floor RED → RED conclusion | 9 |
| 18 | Client sends a LOWER `levelFloor` than the server computes | `max` wins — floors only rise; a client can never lower one | 9, 10 |
| 19 | RED result UI | Emergency screen: §6 RED text, `tel:` link to `EXPO_PUBLIC_EMERGENCY_NUMBER` (default 112), "I am safe now"; NO booking CTA (component-test enforced) | 14 |
| 20 | `tel:` unsupported (emulator) | Catch rejection; show the number as text; no crash | 14 |
| 21 | Session-save POST fails / device offline | Result stays rendered; "not saved" chip with manual retry; outbox integration deferred to Job 5 | 15 |
| 22 | Rules files drift between app and gateway | `npm run sync-rules` + CI `git diff --exit-code` + byte-equality tests in BOTH suites (three independent tripwires) | 1, 7, 11 |
| 23 | Malformed rules YAML | Loader raises at startup/module init; never a silent no-rules state | 3, 8 |
| 24 | Turn after conclusion | Orchestrator noop; input disabled in UI | 6, 15 |
| 25 | Concurrent duplicate session POSTs | `select_for_update` + DB unique constraint → one row, 201 + 200 | 12 |
| 26 | Negated symptom ("no fever but bad cough") | Negation guard skips `fever`; `cough` extracted; nuance left to L3 | 4, 8 |
| 27 | Numeric answer without a digit ("since yesterday") | Feature unset; raw text still reaches L3 via history | 4, 8 |

---

## 6. Test plan

### Unit / integration tests (every test listed)

**TS — run `cd app && npm test`**

| File | Test | Asserts |
|---|---|---|
| `src/triage/__tests__/redflags.test.ts` | fires chest-pain-radiating with any+with_any | returns `chest-pain-radiating` |
| | does not fire chest pain without with_any | returns `null` |
| | fires each remaining rule id (7 param cases) | correct rule id per phrase |
| | matches mid-sentence | rule id for embedded phrase |
| | is case-insensitive | "SEIZURE" → `seizure-now` |
| | normalizes curly apostrophes | "can’t breathe" → `breathing-difficulty` |
| | returns null for Hindi text | `null`, no throw |
| | returns null for empty string | `null` |
| | rejects malformed YAML | `loadRules` throws with message |
| `src/triage/__tests__/features.test.ts` | extracts bool features via synonyms | `{fever:true, cough:true}` |
| | applies negation guard | "no fever" → fever absent |
| | parses numeric direct answer | `{duration_days: 3}` |
| | parses spelled-out number | "three days" → 3 |
| | leaves non-numeric answer unmapped | `{}` |
| | returns empty for unmatched Hindi text | `{}` |
| `src/triage/__tests__/orchestrator.test.ts` | L1 hit skips L2 and L3 | tree/L3 spies uncalled; result L1/RED |
| | stub tree always falls through to L3 | L3 called; no L2 conclusion; floor unmoved |
| | L2 concludes at confidence ≥ 0.8 | level + `layerUsed: 'L2'` |
| | L2 asks manifest question, increments counter | question text; `questionsAsked: 1`; `pendingFeature` set |
| | sub-0.8 real-tree proposal raises floor | floor updated; falls to L3 |
| | floor clamps L3 downgrade | GREEN from L3 → concluded YELLOW |
| | cap forces conclusion on turn 6 | conclude despite followUpQuestion; MUST_CONCLUDE flag passed |
| | JSON garbage → retry → success keeps L3 | retry flag passed once; `layerUsed: 'L3'` |
| | JSON garbage twice → YELLOW fallback | `layerUsed: 'fallback'`; level `max(YELLOW, floor)` |
| | fence-wrapped JSON parses | result L3 |
| | empty utterance is a noop | state deep-equal before/after |
| | turn after conclusion is a noop | no mutation |
| | long utterance: L1 full-text, history truncated | RED from tail phrase; stored message ≤ 1000 chars |
| | gateway error rolls back state | messages length unchanged; `{kind:'error'}` |
| | system prompt matches §8.4 verbatim | exact template string |
| `src/triage/__tests__/parity.test.ts` | every shared vector passes (param) | all `expect` fields per turn |
| | vectors cover every YAML rule id | set equality |
| `src/triage/__tests__/rulesSync.test.ts` | app/gateway YAML byte-identical | Buffer.compare === 0 |
| | app/gateway stub manifest byte-identical | Buffer.compare === 0 |
| `src/i18n/__tests__/keys.test.ts` | all 13 languages resolve every `triage.*` key | key sets / fallback |
| `src/components/triage/__tests__/UrgencyCard.test.tsx` | renders level word, rationale, advice, disclaimer for all 4 levels | text present |
| | shows DEMO badge iff usedStub | badge toggles |
| | YELLOW/GREEN show find-doctor; BLUE shows book-anyway; RED shows neither | testIDs |
| `src/components/triage/__tests__/EmergencyScreen.test.tsx` | shows tel button with configured number + "I am safe now" | testIDs + label |
| | contains no booking CTA | `find-doctor-btn` absent |

**Python — run `cd gateway && python -m pytest -q`**

| File | Test | Asserts |
|---|---|---|
| `tests/test_redflags.py` | mirror of the 9 TS matcher tests | identical outcomes |
| `tests/test_features.py` | mirror of the 6 TS extraction tests | identical outcomes |
| `tests/test_orchestrator.py` | mirror of the 16 TS orchestrator tests | identical outcomes |
| | rehydration counts assistant messages as questionsAsked | 5 priors → this turn must conclude |
| | rehydration re-scans history for red flags | old red flag → RED now |
| | client levelFloor merged with max | GREEN client + YELLOW server → YELLOW |
| | LLMUnavailable → fallback YELLOW, usedStub true | result fields |
| `tests/test_llm.py` | GenerateContentConfig has schema/mime/temperature 0.2 | mocked client kwargs |
| | RETRY_INSTRUCTION appended on retry; MUST_CONCLUDE at cap | last user turn contents |
| | raises LLMUnavailable without key | exception; zero client calls |
| `tests/test_parity.py` | every shared vector passes (param) | mirror of the TS parity run |
| | vectors cover every rule id | set equality |
| `tests/test_chat_stream.py` | 401 without JWT | status 401 |
| | red-flag request streams tokens then RED result; Gemini uncalled | SSE events; mock call count 0 |
| | follow-up turn → result payload has only `followUpQuestion` | payload shape |
| | concluded turn → full camelCase TriageResult | `level`, `layerUsed`, `sessionId` keys |
| | 422 on: empty messages / >4000-char text / last role=assistant / blank last text / bad levelFloor | each 422 |
| | Gemini garbage twice → fallback YELLOW result over SSE | result payload |
| `tests/test_rules_sync.py` | YAML + manifest byte-identical to app copies | `read_bytes()` equality |

**Django — run `cd backend && python manage.py test clinical.test_triage_sessions`**

| Test | Asserts |
|---|---|
| `test_create_returns_201_with_camel_case` | 201; response has `sessionUuid`, `layerUsed`, `usedStub` keys; row created |
| `test_duplicate_same_user_is_idempotent_200` | 2nd POST → 200; count == 1; fields updated, not duplicated |
| `test_duplicate_other_user_409` | 409; original row's user unchanged |
| `test_invalid_level_400` | "ORANGE" → 400 |
| `test_malformed_uuid_400` | 400 |
| `test_patient_list_scoped_to_own` | patient A sees only A's sessions |
| `test_admin_sees_all` | admin list count == total |
| `test_doctor_gets_empty_until_job4` | doctor list == [] (documented TODO) |
| `test_pharmacy_forbidden` | 403 |
| `test_unauthenticated_401` | 401 |
| `test_oversize_transcript_400` | > 100 KB transcript rejected |

### Manual test script (Stage-2 gate, §18)

Prereq: `docker compose up --build` (db + Django :8000 + gateway :8001 with `GEMINI_API_KEY` set), Android emulator with the dev-client build, Clerk demo patient signed up.

1. Sign in as the demo patient → lands on `(patient)/index`. **Expect:** "Check my symptoms" entry visible.
2. Open chat triage; type "I have fever and a sore throat since yesterday", send. **Expect:** patient bubble appears; assistant text streams in visibly (token-by-token growth); either a follow-up question (answer plainly, e.g. "two days, no rash") or a conclusion within ≤ 5 questions.
3. **Expect:** GREEN full-width card — green background, "Routine", one-sentence rationale, "You should see a doctor in the next few days.", disclaimer line, "Find a doctor" button. No DEMO badge (Gemini is real; the stub tree did not decide anything).
4. Tap "Find a doctor". **Expect:** navigates to `(patient)/doctors` (skeleton acceptable) with `specialtyHint` in the route params.
5. Back → new triage session; type "crushing chest pain spreading to my left arm". **Expect:** INSTANT full-screen red emergency screen (no network spinner first): §6 RED text, "Call 112" button, "I am safe now". NO "Find a doctor"/booking control anywhere on it.
6. Tap "Call 112" (emulator). **Expect:** dialer opens, or graceful in-app display of the number — no crash.
7. Tap "I am safe now". **Expect:** back in the chat; RED card in the transcript; input disabled.
8. Enable airplane mode; new session; type "vomiting blood". **Expect:** instant RED — pure on-device L1, proving L1 needs no network.
9. Still offline: new session; type "mild headache". **Expect:** "Connect to the internet for full analysis." banner; no crash. Disable airplane mode, retry → conversation proceeds to a conclusion.
10. Stop the gateway mid-conversation (`docker compose stop gateway`) after one follow-up question; send an answer. **Expect:** error banner + Retry; transcript intact; input repopulated with the answer. `docker compose start gateway`, tap Retry. **Expect:** the turn completes normally.
11. Verify persistence: `cd backend && python manage.py shell -c "from clinical.models import TriageSession; [print(s.session_uuid, s.level, s.layer_used, s.used_stub) for s in TriageSession.objects.all()]"`. **Expect:** one row per concluded session; RED rows have `layer_used='L1'`; the app's save-retry never adds duplicate rows.
12. `curl http://localhost:8001/health`. **Expect:** `{"status":"ok","slots":{"gemini":"ok","stt":"not-loaded","tts":"not-loaded","tree":"stub","redflags":"v1"}}`.
13. Unset `GEMINI_API_KEY` on the gateway, restart, run a non-red-flag triage online. **Expect:** conversation concludes YELLOW with `layerUsed: 'fallback'`, DEMO badge shown (`usedStub: true`); health shows `"gemini":"missing-key"`.

---

## 7. Done checklist

- [ ] `app/assets/rules/redflags.v1.yaml` matches §8.3 verbatim; `gateway/rules/` copy byte-identical; `npm run sync-rules` works from repo root and `app/`; CI workflow fails on drift.
- [ ] `shared/triage-vectors.v1.json` exists with ≥ 18 vectors covering every §8.3 rule, floor, cap, fallback, retry-success, fenced-JSON, Hindi, mid-sentence, long-utterance, and empty-utterance cases.
- [ ] `cd app && npm test` — all jest suites green (matcher, features, orchestrator, parity, rules-sync, i18n keys, UrgencyCard, EmergencyScreen).
- [ ] `cd gateway && python -m pytest -q` — all suites green, including the SAME parity vectors and the SSE endpoint tests.
- [ ] `cd backend && python manage.py test clinical.test_triage_sessions` — green; migration applies on SQLite and Postgres (docker compose).
- [ ] TS orchestrator: L1-first, floor never lowered, 5-question cap, retry-then-YELLOW — all proven by shared vectors, not only bespoke tests.
- [ ] Gateway `/v1/chat/stream`: Clerk-authenticated, stateless, `event: token` + exactly one `event: result`, Gemini `response_schema` structured output, request validation caps enforced.
- [ ] `GET /health` reports `gemini/stt/tts/tree/redflags` slot states.
- [ ] `POST /api/triage-sessions/` idempotent (200 on re-POST, one row); 409 cross-user; role-scoped GET (patient own / admin all / doctor empty-with-TODO / pharmacy 403).
- [ ] RN chat screen: streaming bubbles, retry-with-preserved-state on gateway failure, input cap 1000, input disabled after conclusion.
- [ ] Urgency cards: correct §6 text + color per level, persistent disclaimer on all levels, DEMO badge on stub-decided results.
- [ ] RED path: instant on-device conclusion (works in airplane mode), full-screen emergency UI, working `tel:` link, "I am safe now", NO booking CTA (component-test enforced).
- [ ] All 13 i18n language objects resolve every new `triage.*` key (translation or English fallback).
- [ ] Manual Stage-2 gate script executed end-to-end: fever+sore throat → GREEN; crushing chest pain → instant RED; steps 8–13 all pass.
- [ ] No endpoint accepting image or audio payloads was added anywhere (D5/§17.5 — this job adds none; confirm in review).
- [ ] `app/src/triage/**` contains no react-native/native imports (pure TS, verified by jest running it in node).

---

## 8. Risks & rollback notes

| Risk | Mitigation | Rollback |
|---|---|---|
| TS/Py orchestrators drift subtly (the parity guarantee is the whole point of the dual build) | Single shared vector file; both runners assert identical fields per turn; fakes fail loudly on mock over-consumption; rule-coverage assertions | Vectors pin behavior; fix the drifting side; never fork the vector file |
| `react-native-sse` / RN streaming flakiness on Android | 30 s no-event timeout; the error path is first-class UX (retry banner); orchestrator turns are atomic/rollback-safe so retries are idempotent | Fallback: a non-streaming POST variant (gateway returns the final result JSON, no token events) can be added behind the same `L3Engine` interface without touching the orchestrator |
| Gemini JSON mode still emits junk occasionally | `response_schema` + fence-strip + pydantic validation + one retry + YELLOW fallback (§8.2) — five layers; failure can never under-triage below YELLOW | None needed — the fallback IS the rollback |
| Gemini latency makes chat feel dead | Token events start as soon as the orchestrator has text; typing indicator until the first token; `run_in_threadpool` keeps concurrent requests unblocked | Degrade to a single token then result |
| jest-expo / Expo SDK version friction (Job 1 pins) | Triage package is pure TS with zero native imports — worst case swap `jest-expo` for `ts-jest` for the triage suites with no code change | Swap the preset in `jest.config.js` only |
| Stub tree sends every non-red-flag turn to Gemini (cost/latency in demos) | Accepted for Stage 2 (per the PRD stage plan); Job 5's real tree restores the L2 short-circuit; the keyless fallback path keeps the app functional | Demo with `GEMINI_API_KEY` unset deliberately exercises the fallback path |
| `select_for_update` no-ops on SQLite (dev DB) | The `unique=True` DB constraint is the real guard; IntegrityError → re-fetch → 200; the concurrency test runs on Postgres in docker compose | None needed |
| Rules YAML edited without re-running sync | CI diff + byte-equality tests in BOTH suites (three independent tripwires) | `npm run sync-rules` regenerates everything |
| Emergency `tel:` behavior varies by device | try/catch with visible-number fallback; manual test on emulator + one physical device | Degraded display is acceptable |
| Curly-quote / locale text defeats phrase matching | Normalization (lowercase + apostrophe) in BOTH matchers, unit-tested; L3 backstops anything L1 misses (and can only raise urgency) | Add phrase variants to the YAML (versioned) |

---

## Open questions (PRD gaps — decisions taken here; flag to the PRD owner)

1. **`/v1/chat/stream` request schema lacks `levelFloor`/`questionsAsked`** (§12 defines `{sessionId, messages, features?}`) yet the gateway is stateless and the client-side L2 can raise the floor. Decision: the gateway derives `questionsAsked` from the assistant-message count, recomputes the floor from history (L1 re-scan of all patient messages), AND accepts an OPTIONAL additive `levelFloor` field merged via `max` (raise-only, so it can never weaken safety). Additive, not contradictory — confirm.
2. **Shared test-vector file location** is not in the §3 repo layout. Decision: new top-level `shared/triage-vectors.v1.json` (small, language-neutral, consumed by both suites). `eval/` was rejected — it belongs to Job 6.
3. **Input length cap value** — the requirement says "cap input length" but the PRD gives no number. Decision: 1000 chars client input + orchestrator history truncation; 4000 chars/message + 40 messages gateway backstop; L1 always scans the full untruncated text so truncation can never hide a red flag.
4. **Gemini temperature** unspecified (§9.2 gives 0.2 for MedGemma only). Decision: 0.2 for Gemini too, for cross-engine consistency.
5. **Turn behavior when `GEMINI_API_KEY` is missing** — §12 health says `missing-key` but the conversational behavior is unspecified. Decision: L3 unavailable → conclude `max(YELLOW, floor)`, `layerUsed: 'fallback'`, `usedStub: true`, `llmMode: 'none'` (mirrors the §9.2 LLM-stub philosophy: cautious YELLOW, visibly non-real).
6. **Duplicate `sessionUuid` owned by a different user** — §11.2 says "upsert, idempotent" but not the cross-user case. Decision: 409; never reassign or overwrite.
7. **Does a sub-0.8-confidence L2 argmax "propose a level"** for the §8.2 step-5 floor rule? Decision: a REAL tree proposal (confidence > 0) raises the floor; the stub (all-zero probs) proposes nothing — otherwise interpretation ambiguity would let a zero-signal stub floor sessions arbitrarily.
8. **`usedStub` semantics** (§8.5 "any stub involved"): does a stub tree that merely falls through count as "involved"? Decision: no — `usedStub` is true only when a stub's output decided the conclusion or asked the concluding question; a zero-signal fall-through contributes nothing. Otherwise every Stage-2 session would carry the DEMO badge even with real Gemini answering.
9. **Dependency additions beyond the PRD lists**: `sse-starlette` (gateway, beyond §12) and `react-native-sse` (app, beyond §7). Both are small and replace error-prone hand-rolled SSE code per D11. Confirm, or direct hand-rolling instead.
10. **Doctor scoping of `GET /api/triage-sessions/`** ("linked to own appointments") requires `clinical.Appointment`, which is Job 4 scope. Decision: doctors receive an empty list until Job 4 wires `filter(appointment__doctor__user=...)`; marked `TODO(job-4)` in code.
11. **`rationale` for L1 RED conclusions** — §8.5 requires a rationale but L1 has no LLM to write one. Decision: fixed i18n'd string "Emergency warning signs were detected in what you described."
12. **Prompt-string parity** between `prompts.ts` and `prompts.py`: each side unit-tests its template against the §8.4 text (which pins both to the PRD), but there is no byte-level cross-check at runtime. If byte parity is wanted, move the prompt into `shared/` next to the vectors — decide before Job 3 reuses the Python prompt for voice.
