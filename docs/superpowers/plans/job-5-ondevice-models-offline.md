# Job 5 — On-device models & offline: model manager, ONNX adapters, MedGemma via llama.rn, outbox sync

**PRD:** `docs/superpowers/specs/2026-07-07-arogya-sethu-v3-prd.md` (single source of truth — §9, §14, §7, §13, §17.4/17.5, §18 stage 5, D5/D6/D7)
**Stage:** 5 (per PRD §18)
**Repo root:** `c:/Users/vicky/Desktop/portfolio projects/arogya-sethu---ai-health-assistant`
**All paths below are relative to the repo root unless absolute.** The Expo app lives in `app/` (monorepo layout, PRD §3): expo-router routes in `app/app/`, source in `app/src/`.

---

## 1. Objective & scope

### Delivers

1. **Model manager** (`app/src/models/manager.ts`): per-slot state machine (`not-downloaded → downloading(pct) → downloaded → loaded`, plus `stub`, `unsupported`), registry-index fetch (`GET {EXPO_PUBLIC_MODELS_BASE_URL}/index.json`), manifest parse/validate, sha256 verification after download, RAM gate via `expo-device`, download UI in Settings, lazy load / unload, and the **tree auto-download exception** (silent download of the <1 MB triage-tree on first online launch).
2. **Four adapters with FROZEN contracts (PRD §9.2, D7):**
   - `triage-tree` — feature-vector construction from `manifest.input.featureOrder` + `manifest.input.encodings`, ONNX predict → `{levelProbs, followUpFeature}`.
   - `xray-swin` — image preprocess (resize to `manifest.input.size`, RGB, normalize `mean/std`), ONNX predict → `{label, probabilities, modelVersion, stub:false}`.
   - `cough-hear` — decode to 16 kHz mono PCM, 2 s windows, encoder per window, mean-pool embeddings, head ONNX, sigmoid → `{riskIndicators, modelVersion, stub:false}`.
   - `llm-medgemma` — GGUF Q4_K_M via `llama.rn`, GBNF grammar constraining output to the §8.4 JSON schema, ctx 2048, temperature 0.2, max 256 output tokens; `chat(systemPrompt, messages) → string`.
3. **Stubs for every slot** per §9.2 (schema-valid output, `stub:true`, fixed placeholder values) and a shared **"DEMO MODE — model not installed" badge** component (§17.4).
4. **Offline LLM consent prompt flow** (§9.3): shown when chat triage opens offline with MedGemma downloaded; decline → L1+L2-only mode with graceful "connect to internet for full analysis" fallback preserving `levelFloor`.
5. **Clinical tool screens:** `app/app/(doctor)/xray.tsx` (expo-image-picker → on-device Swin → result card + disclaimer + optional metadata-only save) and `app/app/(patient)/cough.tsx` (expo-av 5–10 s record → waveform → analyze → result card + disclaimer + "attach to my triage").
6. **Offline outbox** (`app/src/sync/`, §14): expo-sqlite schema, enqueue when offline, flush on connectivity change + app foreground, exponential backoff with max 10 attempts, 409-duplicate = success, "unsynced records: N, retry" counter in Settings.
7. **Read caches with staleness banner** (§14): doctor-match results and own records cached in SQLite with `fetchedAt`; offline reads show "Offline — data from <time>"; online-only actions (book, prescribe, stock) disabled offline.
8. **D5 enforcement tests** (§17.5): absence test asserting no fetch/upload call from the app carries image or audio payloads.
9. **models-registry fixtures**: sample `index.json` + one manifest per slot so the whole pipeline is exercisable before real artifacts arrive; zero-code-change artifact drop-in drill (acceptance criterion 9).

### Explicitly OUT of scope

- Gateway `/health` server-slot reporting and gateway tree/stub loading (gateway job / Stage 2–3).
- The triage orchestrator itself (Stage 2 job owns `app/src/triage/`); this job only **plugs providers into it** via the interfaces in Task 10.
- Admin `models.tsx` status board (Stage 6 job) — this job exposes `getModelStatus()` for it to consume.
- Voice, booking, Agora, pharmacy POS, web SPA, i18n string authoring beyond registering the new keys.
- Producing real model artifacts (D7: user delivers later; contracts frozen here).
- iOS.

---

## 2. Dependencies

| Depends on | Why |
|---|---|
| Job 1 / Stage 1 (Expo dev-client scaffold, Clerk auth, native-module spike) | The dev-client build must already prove `onnxruntime-react-native` + `llama.rn` load together (PRD §19 risk row 3) and pin their versions. Clerk `getToken()` is used by outbox flush and cache fetches. |
| Job 2 / Stage 2 (TS orchestrator `app/src/triage/`, chat triage UI, TriageSession persistence) | Orchestrator calls this job's L2 tree adapter and L3 LLM provider; this job reroutes its offline persistence through the outbox. The `TriageState`/`TriageResult` types (§8.1/§8.5) come from Job 2. |
| Django job for §11 (Stage 1/2/4 backend work) | Consumes `POST /api/triage-sessions/` (idempotent upsert by `sessionUuid` — the outbox retry contract), `GET /api/doctors/match/`, `GET /api/triage-sessions/` (records cache). Dev hosting of `models-registry/` under Django `/static/models/`. |
| Job 4 / Stage 4 (doctors match screen) | Soft dependency: Task 14 wraps its fetches with the read cache. If Job 4 is not merged yet, the cache layer ships with the hook and Job 4 adopts it. |

**Contracts this job PRODUCES:** frozen adapter interfaces (§9.2) consumed by the orchestrator and by future artifact drops; `getModelStatus()` consumed by admin board (Stage 6); outbox `enqueue()` consumed by any offline write.

**Contracts this job CONSUMES:** §8.4 system prompt + JSON schema (Job 2), `POST /api/triage-sessions/` idempotency (Django), env vars `EXPO_PUBLIC_MODELS_BASE_URL`, `EXPO_PUBLIC_DJANGO_URL` (§13).

---

## 3. Reuse map (PRD D11)

| Need | Existing library / OSS used instead of custom code | Used in task # |
|---|---|---|
| File download with progress + resume | `expo-file-system` `createDownloadResumable` (+ `savable()` persisted for app-kill resume) | 2 |
| Free-disk check before download | `expo-file-system` `getFreeDiskStorageAsync()` | 2 |
| sha256 of large files | `@noble/hashes` incremental `sha256` fed by chunked `FileSystem.readAsStringAsync({encoding: Base64, position, length})` reads (pure JS, no new native module). *Perf escape hatch:* swap to `react-native-quick-crypto` streaming hash if GGUF hashing >90 s on the demo device — same call site, one function. | 2 |
| Base64 → bytes | `base64-js` (tiny, no native code) | 2, 7 |
| Device RAM for gate | `expo-device` `Device.totalMemory` | 3 |
| ONNX inference on device | `onnxruntime-react-native` (`InferenceSession`, `Tensor`) | 6, 7, 8 |
| GGUF LLM + GBNF grammar | `llama.rn` (`initLlama`, `completion({grammar, temperature, n_predict})`, `release()`) — grammar support is built in; no custom sampler | 9 |
| Image pick / camera | `expo-image-picker` | 11 |
| Image resize to model input size | `expo-image-manipulator` (`manipulateAsync` resize + JPEG output) | 7 |
| JPEG → raw RGBA pixels | `jpeg-js` (pure-JS decoder; avoids writing a decoder or adding a native module) | 7 |
| Audio recording UI | `expo-av` `Audio.Recording` (PRD §7 mandates expo-av for cough) | 12 |
| Compressed audio → 16 kHz mono Float32 PCM | `react-native-audio-api` (Software Mansion) — `AudioContext({sampleRate:16000}).decodeAudioDataSource(uri)` returns an `AudioBuffer`; replaces a hand-written AAC decoder (infeasible in JS). See Open questions #2. | 8 |
| Local persistence (outbox, caches, download-resume state) | `expo-sqlite` | 2, 13, 14 |
| Connectivity detection | `expo-network` (`getNetworkStateAsync`, `addNetworkStateListener`) | 10, 13, 14 |
| App foreground events | `react-native` `AppState` (built in) | 13 |
| UUIDs for cough result ids | `expo-crypto` `randomUUID()` | 12 |
| Test runner / RN component tests | `jest-expo` preset + `@testing-library/react-native` | 1, 5, 15 |

Custom code is limited to: the state machine, manifest validation, feature-vector encoding, tensor pre/post-processing math (windowing, mean-pool, sigmoid, normalize), the GBNF grammar text, outbox flush logic, and screens — i.e. exactly the parts that ARE the product integration (D11-compliant).

---

## 4. Task breakdown

> Ordering: 1→5 build the manager spine; 6→9 the adapters; 10 wires triage; 11–12 the tool screens; 13–14 offline sync; 15 privacy tests; 16 registry fixtures + drop-in drill. Tasks 6–9 are parallelizable after 5. Every new user-facing string added in these tasks is registered in `app/src/i18n/` for ALL languages with English fallback (PRD §15).

---

### Task 1 — Model types, manifest fetch/parse/validate, test harness bootstrap

**Files:**
- Create `app/src/models/types.ts`
- Create `app/src/models/manifest.ts`
- Create `app/src/models/__tests__/manifest.test.ts`
- Create `app/src/models/__tests__/fixtures/` (valid + malformed manifest JSON fixtures)
- Modify `app/package.json` (only if Job 1 did not already configure tests): add dev deps `jest`, `jest-expo`, `@testing-library/react-native`, `@types/jest`; add `"test": "jest"` script and `"jest": {"preset": "jest-expo"}`.
- Create `app/jest.setup.ts` with module mocks for `onnxruntime-react-native`, `llama.rn`, `expo-file-system`, `expo-device`, `expo-sqlite`, `expo-network` (jest module-name mapping in package.json `jest.setupFiles`).

**Steps:**
1. In `types.ts` define, exactly mirroring PRD §9.1/§9.2/§9.3:
   ```ts
   export type SlotId = 'triage-tree' | 'xray-swin' | 'cough-hear' | 'llm-medgemma';
   export type SlotState =
     | { kind: 'stub' }                       // no artifact published in index.json
     | { kind: 'not-downloaded' }
     | { kind: 'downloading'; pct: number }
     | { kind: 'downloaded' }
     | { kind: 'loaded' }
     | { kind: 'unsupported'; minRamMb: number }; // device below minRamMb

   export interface ManifestFile { url: string; sha256: string; bytes: number; }
   export interface Manifest {
     slot: SlotId; name: string; version: string;
     files: ManifestFile[]; minRamMb: number;
     input?: Record<string, unknown>;   // slot-specific, validated per-slot below
     labels?: Record<string, unknown>;
     questionText?: Record<string, string>; // triage-tree only
     synonyms?: Record<string, string[]>;   // triage-tree only
   }
   ```
   Also define the four frozen adapter result types verbatim from §9.2 (`TreePrediction {levelProbs: {RED,YELLOW,GREEN,BLUE}, followUpFeature: string|null}`, `XrayResult {label, probabilities, modelVersion, stub}`, `CoughResult {riskIndicators, modelVersion, stub}`, `LlmChat = (systemPrompt: string, messages: {role,text}[]) => Promise<string>`), each result carrying `stub: boolean` and `modelVersion: string`.
2. In `manifest.ts` implement:
   - `fetchIndex(): Promise<Manifest[]>` — `GET ${process.env.EXPO_PUBLIC_MODELS_BASE_URL}/index.json` with 10 s timeout; network failure → return last cached index from SQLite `kv` table (Task 13's db module; until it exists, in-memory) or `[]`.
   - `validateManifest(raw: unknown): {ok: true; manifest: Manifest} | {ok: false; reason: string}` — checks: `slot` is one of the four known values; `files` non-empty and every file has `url`, 64-hex `sha256`, positive `bytes`; `minRamMb` is a number ≥ 0; slot-specific: `triage-tree` requires `input.featureOrder: string[]`, `input.encodings`, `questionText`, `synonyms`; `xray-swin` requires `input.size` (default 224 if absent), `input.mean`/`input.std` (3-float arrays), `labels`; `cough-hear` requires exactly 2 files (encoder + head), `input.windowSeconds` (default 2), `labels`; `llm-medgemma` requires exactly 1 `.gguf` file.
   - **Unknown-schema handling:** an entry with an unrecognized `slot`, missing required fields, or a non-object shape is REJECTED with a logged reason; the corresponding slot stays/falls back to `stub` state and the Settings row shows "Unsupported manifest — app update may be required". Validation never throws to callers.

**Verification:**
- `cd app && npx jest src/models/__tests__/manifest.test.ts` → all pass.
- `cd app && npx tsc --noEmit` → clean.

**Edge cases:** manifest schema version unknown / unrecognized slot / missing fields (→ stub + Settings notice, no crash); index.json unreachable offline (→ cached or empty list, all absent slots = stub); duplicate slot entries in index (keep highest semver `version`).

---

### Task 2 — Download engine: chunked sha256, resumable download, storage checks

**Files:**
- Create `app/src/models/sha256.ts`
- Create `app/src/models/download.ts`
- Create `app/src/models/__tests__/download.test.ts`, `app/src/models/__tests__/sha256.test.ts`

**Steps:**
1. `sha256.ts`: `export async function sha256File(uri: string, onProgress?: (pct:number)=>void): Promise<string>` — get size via `FileSystem.getInfoAsync`; loop reading 8 MB chunks with `readAsStringAsync(uri, {encoding: Base64, position, length})`; decode via `base64-js`; feed `@noble/hashes/sha256` incremental hasher; yield to the event loop between chunks (`await new Promise(r => setTimeout(r,0))`) so UI stays responsive; return lowercase hex.
2. `download.ts` public API:
   - `downloadArtifact(manifest: Manifest, onProgress: (pct:number)=>void): Promise<{ok:true; paths:string[]} | {ok:false; error: 'no-space'|'sha-mismatch'|'network'|'cancelled'}>`
   - `deleteArtifact(slot: SlotId): Promise<void>`
   - `getLocalPaths(manifest: Manifest): string[]` — deterministic: `FileSystem.documentDirectory + 'models/' + slot + '/' + version + '/' + basename(url)`.
3. Download algorithm per file:
   a. Ensure `models/<slot>/<version>/` dir exists (`makeDirectoryAsync({intermediates:true})`).
   b. **Storage check:** `getFreeDiskStorageAsync()`; require `file.bytes * 1.1` free, else return `no-space` (UI: "Not enough storage — need X MB free").
   c. Check for a persisted resumable snapshot in SQLite `kv` (key `dl:<slot>:<version>:<basename>`). If present, `new FileSystem.DownloadResumable(...snapshot)` → `resumeAsync()`. If resume throws or the server rejects range resume, delete the partial file and snapshot, then clean-restart with `createDownloadResumable(url, path, {}, progressCb)` → `downloadAsync()`.
   d. Persist `downloadResumable.savable()` to the `kv` key on every progress callback (throttled to 1/s) — this is what makes **app-killed-mid-download** resumable on next launch.
   e. Catch write errors mid-download (disk filled while writing) → delete partial → return `no-space`.
   f. On completion: `sha256File(path)`; **mismatch → delete file + snapshot, return `sha-mismatch`** (UI: error toast "Download corrupted — try again", state back to `not-downloaded`). Match → clear snapshot key, write `installed:<slot>` kv record `{version, paths, sha256s, installedAt}`.
4. Multi-file manifests (cough encoder + head): files download sequentially; overall pct weighted by bytes; failure of file 2 leaves file 1 on disk but the `installed:` record is only written when ALL files verify — so the slot is not `downloaded` until complete, and a retry re-verifies file 1 by sha (skip re-download if hash matches).
5. `deleteArtifact` removes `models/<slot>/` recursively (`{idempotent:true}`) and clears kv records.

**Verification:**
- `cd app && npx jest src/models/__tests__/sha256.test.ts src/models/__tests__/download.test.ts` → pass. Tests mock `expo-file-system` with an in-memory FS: known-vector sha256 (e.g. sha256("abc") chunked at 1 byte = `ba7816bf...`), mismatch → file deleted + `sha-mismatch`, free-space 0 → `no-space` without network call, resume snapshot honored, resume failure → clean restart path taken.

**Edge cases:** **download interrupted mid-file** (resume via snapshot; irrecoverable → clean restart); **app killed during download** (snapshot persisted, resumed on next Settings visit / auto-tree retry); **sha256 mismatch** (delete + toast + `not-downloaded`); **storage full** (pre-check + mid-write catch); partial multi-file install never reports `downloaded`.

---

### Task 3 — Model manager: state machine, RAM gate, tree auto-download

**Files:**
- Create `app/src/models/manager.ts`
- Create `app/src/models/__tests__/manager.test.ts`
- Modify `app/app/_layout.tsx` (root layout from Job 1): call `ModelManager.init()` once on mount.

**Steps:**
1. Singleton `ModelManager` with a subscribable store (small custom emitter or `zustand` is NOT used — PRD stack is Context + hooks; expose `useModelState(slot)` hook via a React context provider added in `_layout.tsx`).
2. `init()`:
   a. Load installed-artifact kv records → seed states (`downloaded` where install record exists and files exist on disk; verify existence with `getInfoAsync`, missing file → treat as `not-downloaded` and clear record).
   b. `fetchIndex()` → for each valid manifest: if no install record → `not-downloaded`; slot absent from index → `stub`.
   c. **RAM gate:** for each manifest with `minRamMb > 0`, compare `Device.totalMemory` (bytes) `< minRamMb * 1024 * 1024` → state `unsupported` (download button disabled, reason shown). `triage-tree` has `minRamMb: 0` → never gated.
   d. **Tree auto-download exception (§9.3):** if `triage-tree` manifest is valid, state is `not-downloaded`, and `expo-network` reports online → silently `downloadArtifact` (no confirm dialog, no Wi-Fi warning — it is <1 MB and not sensitive). Failure is silent (retry next launch); L2 runs as stub meanwhile.
3. `getModelStatus(): {slot, state, version, stub}[]` — the API the Settings screen (Task 4) and future admin board (Stage 6) consume, matching §9.4 fields.
4. `download(slot)` / `remove(slot)` — thin wrappers over Task 2 updating state (`downloading(pct)` during, `downloaded`/`not-downloaded` after).
5. `load(slot)` — **lazy, on first use by the owning feature** (§9.3):
   - ONNX slots: `InferenceSession.create(localPath)` once, cache the session in memory; state → `loaded`. **ONNX sessions are kept resident** (small) — no unload API for them.
   - `llm-medgemma`: delegates to Task 9's `loadMedGemma()`; state `loaded` only while the llama context is alive; Task 9's `unload()` returns it to `downloaded`.
   - **Load failure (corrupted file after download):** catch, re-run `sha256File`; if hash now mismatches or load still fails → `deleteArtifact(slot)`, state `not-downloaded`, and set a per-slot `lastError: 'corrupted'` that the owning screen surfaces as a **re-download prompt** ("Model file is damaged. Re-download?" → `download(slot)`).
6. `refreshIndex()` exposed for pull-to-refresh in Settings.

**Verification:**
- `cd app && npx jest src/models/__tests__/manager.test.ts` → pass (mock `expo-device.totalMemory`: 3 GB device + `minRamMb: 4096` manifest → `unsupported`; tree auto-download fires exactly once when online and never when offline; load failure → `not-downloaded` + `lastError:'corrupted'`).
- Manual: fresh install with dev registry (Task 16) online → within seconds Settings shows `triage-tree: downloaded` with no user interaction.

**Edge cases:** **device below minRamMb** (`unsupported`, disabled download, reason text); **model file corrupted after download** (load failure → sha re-check → delete → re-download prompt); install record exists but file deleted by OS (→ `not-downloaded`); offline first launch (tree stays `not-downloaded`, retried next online launch).

---

### Task 4 — Settings "AI Models" download UI

**Files:**
- Modify `app/app/settings.tsx` (created by Job 1; §7 says Settings hosts the model downloads screen)
- Create `app/src/components/ModelSlotRow.tsx`
- Add i18n keys to `app/src/i18n/` (all languages): `models.title`, `models.download`, `models.delete`, `models.wifiWarning`, `models.minRam`, `models.unsupported`, `models.unsupportedManifest`, `models.corruptRedownload`, `models.noSpace`, `models.shaMismatch`

**Steps:**
1. Add an "AI Models" section to Settings listing all four slots via `getModelStatus()`, each row (`ModelSlotRow`): slot display name, version, state chip (colored per state; `stub` chip reuses the DEMO badge styling from Task 5), and action button.
2. Before starting any download, show a confirm dialog with **size (from `manifest.files[].bytes`, human-formatted) + min-RAM** (§9.3: "show size + min-RAM before confirming"). If total bytes > 100 MB, the dialog includes the **"Wi-Fi recommended" warning line**; determine current connection via `expo-network` `getNetworkStateAsync().type` and make the warning bold/orange when type is `CELLULAR` (warning always shown >100 MB regardless of detected type — detection is best-effort).
3. During download: progress bar bound to `downloading(pct)`; a "Cancel" button calls `pauseAsync()` + keeps the snapshot (so it resumes later) — labelled "Pause". Long-press row → "Delete download" for `downloaded` slots.
4. `unsupported` rows: greyed button + "Needs ≥{minRamMb} MB RAM — this device has {deviceMb} MB".
5. Rows with `lastError: 'corrupted'` show the re-download prompt inline.
6. This section also hosts the **unsynced-records counter** UI — placeholder here; wired in Task 13.

**Verification:**
- Manual on emulator (`cd app && npx expo run:android` with dev registry from Task 16): open Settings → 4 rows visible; tap MedGemma download → dialog shows "~2.4 GB • needs 6144 MB RAM • Wi-Fi recommended"; confirm → progress increments; kill app at ~30% → relaunch → tap download → resumes ≥30% (not from 0).
- `cd app && npx jest src/components/__tests__/ModelSlotRow.test.tsx` (render states: each of the 6 states renders its distinct chip/button; >100 MB manifest renders Wi-Fi warning text).

**Edge cases:** Wi-Fi warning >100 MB; unsupported-device row; pause/resume; delete while `loaded` (disallowed — button disabled with hint "Unload first by leaving the feature").

---

### Task 5 — DEMO MODE badge + stub adapters for all four slots

**Files:**
- Create `app/src/components/DemoBadge.tsx`
- Create `app/src/models/adapters/stubs.ts`
- Create `app/src/models/__tests__/stubs.test.ts`, `app/src/components/__tests__/DemoBadge.test.tsx`

**Steps:**
1. `DemoBadge`: high-contrast pill, text from i18n key `demoBadge` = "DEMO MODE — model not installed", with warning icon; visually loud (amber background, dark text) so per §9.2 "a stub can never be visually mistaken for a real result". Accepts `testID="demo-badge"` for tests.
2. `stubs.ts` — exact placeholder values from §9.2:
   - `stubTree.predict(features)` → `{levelProbs: {RED:0, YELLOW:0, GREEN:0, BLUE:0}, followUpFeature: null, stub: true, modelVersion: 'stub'}` — confidence (max prob) = 0 so the orchestrator §8.2 rule `confidence >= 0.8` never concludes at L2 → **always falls through to L3**.
   - `stubXray.predict(imageUri)` → `{label: 'stub-normal', probabilities: {normal: 0.25, pneumonia: 0.25, tuberculosis: 0.25, other: 0.25}, modelVersion: 'stub', stub: true}` (flat probabilities).
   - `stubCough.predict(audioUri)` → `{riskIndicators: {tb: 0.1, covid: 0.1, copd: 0.1, healthy: 0.1}, modelVersion: 'stub', stub: true}` (flat 0.1 indicators).
   - `stubLlm.chat(systemPrompt, messages)` → the canned cautious YELLOW JSON string: `{"level":"YELLOW","rationale":"Demo mode: a doctor should evaluate these symptoms today.","followUpQuestion":null,"specialtyHint":"General Physician"}`.
3. Export a single resolver used everywhere: `getAdapter(slot)` in `manager.ts` returns the real adapter when state is `downloaded`/`loaded`, else the stub — **callers never branch on stub vs real**; they read `result.stub` only to render the badge. This is the zero-code-change swap point (acceptance criterion 9).
4. Every stub-derived UI card (triage card via `usedStub`, xray card, cough card) renders `<DemoBadge/>` — enforced in Tasks 10–12 and tested here for the shared card components.

**Verification:**
- `cd app && npx jest src/models/__tests__/stubs.test.ts src/components/__tests__/DemoBadge.test.tsx` → pass (stub outputs schema-valid + `stub:true`; badge renders text "DEMO MODE"; a result card rendered with `stub:true` contains `testID demo-badge`, with `stub:false` does not).

**Edge cases:** stub output must satisfy the same TypeScript types as real output (compile-time enforced); stub tree must never conclude at L2 (confidence 0 asserted).

---

### Task 6 — L2 triage-tree ONNX adapter (feature vector from manifest)

**Files:**
- Create `app/src/models/adapters/tree.ts`
- Create `app/src/models/__tests__/tree.test.ts`

**Steps:**
1. `createTreeAdapter(manifest: Manifest, sessionFactory)` returning `predict(features: Record<string, string|number|boolean>): Promise<TreePrediction>`.
2. **Feature-vector construction** (frozen contract §9.2 — order/encodings from manifest):
   - Iterate `manifest.input.featureOrder`; for each key, look up `manifest.input.encodings[key]`:
     - `{type:'binary'}` → true/'yes'/1 → 1.0, false/'no'/0 → 0.0;
     - `{type:'numeric', min?, max?}` → `Number(value)` (clamped to min/max if present);
     - `{type:'categorical', values: {label: number}}` → mapped number;
     - value absent or unmapped → `encodings[key].missing` sentinel (default −1).
   - Produce `Float32Array` of length `featureOrder.length`, tensor shape `[1, N]`.
3. Run `session.run({[inputName]: tensor})` (input/output names read from `session.inputNames[0]` / `outputNames`); expect a 4-float output mapped to `{RED,YELLOW,GREEN,BLUE}` by `manifest.labels.levelOrder` (default `["RED","YELLOW","GREEN","BLUE"]`). If outputs don't sum to ≈1 (±0.01), apply softmax.
4. `followUpFeature`: first key in `featureOrder` whose value is absent from `features`; `null` when all answered. (Adapter-level selection; orchestrator applies the §8.2 `questionsAsked < 5` and confidence rules. See Open questions #4.)
5. Adapter exposes `questionTextFor(featureKey)` and `synonymsFor(featureKey)` straight from the manifest — consumed by the orchestrator's question asking and feature extraction (§8.2 step 2).
6. Register in `manager.getAdapter('triage-tree')`.

**Verification:**
- `cd app && npx jest src/models/__tests__/tree.test.ts` → pass. With a mocked ORT session capturing the input tensor: given manifest fixture `featureOrder:["fever","age","pain_site"]` + encodings, features `{fever:true, pain_site:"chest"}` produce exactly `[1, -1, 2]`; probs `[0.1,0.7,0.1,0.1]` → `levelProbs.YELLOW = 0.7`; missing `age` → `followUpFeature === 'age'`; all answered → `null`.

**Edge cases:** unmapped categorical value (→ missing sentinel, NOT a throw); non-numeric string for numeric feature (→ sentinel); manifest with unknown encoding `type` (→ validation already rejected in Task 1; adapter asserts and throws in dev only); tensor/label length mismatch (→ throw wrapped as load failure → Task 3 corrupted-artifact path).

---

### Task 7 — X-ray Swin ONNX adapter (preprocess per manifest)

**Files:**
- Create `app/src/models/adapters/xray.ts`
- Create `app/src/models/preprocess/image.ts`
- Create `app/src/models/__tests__/xray.test.ts`

**Steps:**
1. `preprocessImage(uri, size, mean, std): Promise<Float32Array>` in `preprocess/image.ts`:
   a. `ImageManipulator.manipulateAsync(uri, [{resize: {width: size, height: size}}], {format: JPEG, compress: 1, base64: true})` (default size 224 from `manifest.input.size`).
   b. Decode base64 JPEG with `jpeg-js` → RGBA `Uint8Array`.
   c. Convert to CHW `Float32Array[3*size*size]`: for each channel c, pixel p: `(rgba[p*4+c]/255 - mean[c]) / std[c]` (mean/std from manifest, e.g. ImageNet `[0.485,0.456,0.406]/[0.229,0.224,0.225]`).
2. `createXrayAdapter(manifest, sessionFactory).predict(imageUri)`:
   - tensor shape `[1,3,size,size]` → `session.run` → logits/probs vector; apply softmax if not normalized; map indices to condition names via `manifest.labels.conditions: string[]`; `label = argmax`; return `{label, probabilities, modelVersion: manifest.version, stub: false}`.
3. **On-device only (D5):** this module imports nothing network-related; the image URI never leaves the function. Add a lint-style comment header stating D5.
4. Register in `manager.getAdapter('xray-swin')`. First call triggers `manager.load('xray-swin')` (lazy).

**Verification:**
- `cd app && npx jest src/models/__tests__/xray.test.ts` → pass (mock manipulator+jpeg-js returning a known 2×2 image; assert normalize math to 6 decimal places and CHW ordering; mock ORT returning `[0.1,0.8,0.05,0.05]` with labels fixture → `label === 'pneumonia'`, probabilities keyed by all conditions).

**Edge cases:** non-square source image (resize forces size×size — acceptable distortion per manifest defaults); PNG/HEIC input (manipulator re-encodes to JPEG in step a, so decoder always sees JPEG); grayscale X-ray photo (RGBA decode still yields 4 channels; R=G=B); decode failure (→ user-facing "Could not read image, pick another" — thrown as typed `PreprocessError`, caught by screen in Task 11).

---

### Task 8 — Cough HeAR adapter (16 kHz PCM, 2 s windows, mean-pool, head, sigmoid)

**Files:**
- Create `app/src/models/adapters/cough.ts`
- Create `app/src/models/preprocess/audio.ts`
- Create `app/src/models/__tests__/cough.test.ts`

**Steps:**
1. `decodeTo16kMonoPcm(uri): Promise<Float32Array>` in `preprocess/audio.ts`: `new AudioContext({sampleRate: 16000})` (react-native-audio-api) → `decodeAudioDataSource(uri)` → `AudioBuffer`; if `numberOfChannels > 1`, average channels into mono; the context's 16 kHz sampleRate makes the library resample. Return `Float32Array` in [−1,1].
2. `windowize(pcm, windowSeconds=manifest.input.windowSeconds ?? 2, sampleRate=16000): Float32Array[]` — non-overlapping windows of `windowSeconds*16000` samples (32000 for 2 s); final partial window: zero-pad if ≥50% filled, else drop; recordings shorter than one full window → single zero-padded window.
3. `createCoughAdapter(manifest, sessionFactory).predict(audioUri)`:
   a. Load BOTH sessions lazily: encoder = `manifest.files[0]`, head = `manifest.files[1]` (order fixed by manifest convention, documented in Task 16 fixture).
   b. Per window: encoder run with tensor `[1, 32000]` → embedding `Float32Array[D]` (D from output dims).
   c. **Mean-pool** embeddings element-wise across windows → `[1, D]`.
   d. Head run → logits `[K]`; apply `sigmoid(x) = 1/(1+e^-x)` per element (multi-label, NOT softmax).
   e. Map to `manifest.labels.conditions: string[]` → `{riskIndicators, modelVersion, stub:false}`.
4. On-device only (D5) — same rule and comment header as Task 7.
5. Register in `manager.getAdapter('cough-hear')`.

**Verification:**
- `cd app && npx jest src/models/__tests__/cough.test.ts` → pass:
  - `windowize` with 80000 samples (5 s) → 3 windows: two full + one 16000-sample zero-padded (50% rule);
  - `windowize` with 33000 samples → 1 window (1000-sample tail dropped, <50%);
  - mean-pool of embeddings `[1,2],[3,4]` → `[2,3]`;
  - sigmoid(0) = 0.5 exactly; head logits `[0, 4.6]` → indicators ≈ `{a:0.5, b:0.99}`.

**Edge cases:** stereo recording (→ mono average); recording <2 s (single padded window); decode failure (typed error → screen shows "Recording could not be processed, try again"); D≠head-input mismatch between encoder and head artifacts (→ throw → corrupted-artifact path, Task 3).

---

### Task 9 — MedGemma via llama.rn: GGUF load, GBNF grammar, lifecycle

**Files:**
- Create `app/src/models/adapters/medgemma.ts`
- Create `app/src/models/grammar/triageJson.gbnf.ts` (grammar as exported template string — bundling a raw `.gbnf` asset needs metro config; a TS constant is simpler and diff-reviewable)
- Create `app/src/models/__tests__/medgemma.test.ts`

**Steps:**
1. `triageJson.gbnf.ts` — GBNF constraining output to exactly the §8.4 JSON:
   ```
   root ::= "{" ws "\"level\"" ws ":" ws level ws "," ws "\"rationale\"" ws ":" ws string ws ","
            ws "\"followUpQuestion\"" ws ":" ws (string | "null") ws ","
            ws "\"specialtyHint\"" ws ":" ws (specialty | "null") ws "}"
   level ::= "\"RED\"" | "\"YELLOW\"" | "\"GREEN\"" | "\"BLUE\""
   specialty ::= "\"General Physician\"" | "\"Cardiologist\"" | "\"Neurologist\"" |
                 "\"Pediatrician\"" | "\"Dermatologist\"" | "\"Orthopedic\"" |
                 "\"Gastroenterologist\"" | "\"Pulmonologist\"" | "\"ENT\"" | "\"Gynecologist\""
   string ::= "\"" ( [^"\\\x00-\x1f] | "\\" (["\\/bfnrt] | "u" [0-9a-fA-F]{4}) )* "\""
   ws ::= [ \t\n]*
   ```
2. `medgemma.ts`:
   - `loadMedGemma(): Promise<void>` — `initLlama({model: localGgufPath, n_ctx: 2048, n_gpu_layers: 0, use_mlock: false})`; wrap in try/catch → failure routes through Task 3's corrupted-artifact path (sha re-check → delete → re-download prompt). Load shows a blocking "Loading offline AI…" spinner in the triage screen (loads take tens of seconds).
   - `chat(systemPrompt: string, messages: {role:'patient'|'assistant', text:string}[]): Promise<string>` (frozen §9.2 signature) — maps to llama.rn `completion({messages: [{role:'system',content:systemPrompt}, ...mapped], grammar: TRIAGE_JSON_GBNF, temperature: 0.2, n_predict: 256, stop: []})`; patient→user, assistant→assistant. Returns the raw text (orchestrator owns JSON parse + retry + YELLOW fallback per §8.2 step 4 — do NOT duplicate that here).
   - `unloadMedGemma(): Promise<void>` — `context.release()`; manager state `loaded → downloaded`. **Called when leaving triage** (§9.3): the triage screen (Job 2's `app/app/(patient)/triage.tsx`) adds a `useEffect` cleanup / navigation-blur listener invoking it (this job contributes that hook: `app/src/models/useMedGemmaLifecycle.ts`).
   - Single-flight guard: concurrent `chat` calls queue (llama.rn context is not reentrant).
3. Register as the offline provider behind `manager.getAdapter('llm-medgemma')`.

**Verification:**
- `cd app && npx jest src/models/__tests__/medgemma.test.ts` → pass (mock llama.rn: assert `initLlama` called with `n_ctx: 2048`; `completion` called with `temperature: 0.2`, `n_predict: 256`, and `grammar` containing `"\"RED\""`; unload calls `release`; init throw → corrupted path invoked).
- Manual (once any GGUF is available; contract testable with a small non-medical GGUF): airplane mode → consented chat turn returns parseable JSON matching §8.4 schema every time (grammar guarantees shape).

**Edge cases:** load OOM / failure on low-RAM device that passed the gate (catch → toast "Not enough memory to load offline AI" → state `downloaded`, triage continues L1/L2-only exactly like consent-decline); app backgrounded during generation (completion continues; result delivered on resume); leaving triage mid-generation (release after in-flight completion resolves — guard with the single-flight queue).

---

### Task 10 — Offline consent prompt + hybrid L3 provider switch + mid-triage connectivity flips

**Files:**
- Create `app/src/components/ConsentPrompt.tsx`
- Create `app/src/models/llmProvider.ts`
- Create `app/src/sync/useConnectivity.ts` (shared hook: `expo-network` state + listener; also used by Tasks 13/14)
- Modify `app/app/(patient)/triage.tsx` (Job 2's screen): mount ConsentPrompt logic + `useMedGemmaLifecycle`
- Create `app/src/models/__tests__/llmProvider.test.ts`
- i18n keys: `consent.title`, `consent.body` ("No internet. Load offline AI (~2.6 GB RAM needed)? Your data stays on this phone." — verbatim §9.3 as the English source), `consent.accept`, `consent.decline`, `triage.connectForFull` ("connect to internet for full analysis")

**Steps:**
1. `llmProvider.ts` exposes the single L3 entry the orchestrator calls:
   `getL3Provider(): Promise<{mode: 'gemini'|'medgemma-local'|'none', chat: LlmChat}>` — decision **re-evaluated on every L3 call** (this is what makes airplane-mode toggles mid-triage work):
   - online (per `useConnectivity` snapshot) → `{mode:'gemini', chat: gatewayChat}` (Job 2's existing `POST /v1/chat/stream` client).
   - offline AND medgemma state ∈ {`downloaded`,`loaded`} AND session consent granted → load if needed → `{mode:'medgemma-local', chat: medgemma.chat}`.
   - offline AND (not downloaded OR `unsupported` OR consent declined) → `{mode:'none', chat: stubless none}` — the orchestrator then runs **L1+L2-only**: if L2 concludes (confidence ≥ 0.8), normal card; if it cannot, show `triage.connectForFull` message **while still applying and displaying `levelFloor` from L1/L2** ("Based on what you've told me so far, this is at least {levelFloor}. Connect to internet for full analysis." — floor line omitted when floor is null). `llmMode:'none'` is recorded on the TriageResult.
2. **Consent flow (§9.3):** per-session prompt, shown when the patient opens chat triage while offline AND medgemma is `downloaded`. Accept → persist `consentGrantedForSession = true` in the triage screen state (NOT across sessions), call `loadMedGemma()` with spinner. Decline → `consentDeclinedForSession = true`, mode `none` path above; a small "Enable offline AI" link in the triage header lets the user re-open the prompt within the same session.
3. **Airplane mode toggle mid-triage:**
   - online → offline mid-conversation: next patient utterance re-resolves the provider; if medgemma downloaded and no consent answer yet → the consent prompt appears mid-conversation (state, transcript, `levelFloor`, `questionsAsked` all preserved — they live in `TriageState`, untouched by the provider swap).
   - offline → online mid-conversation: next L3 call goes to Gemini; MedGemma stays loaded until triage exit (unload on leave, §9.3).
   - Persistence at conclusion follows Task 13: online → direct POST; offline → outbox.
4. `usedStub` on the result is true if ANY invoked layer used a stub adapter (tree stub or LLM stub); `llmMode` set from the provider actually used at conclusion.

**Verification:**
- `cd app && npx jest src/models/__tests__/llmProvider.test.ts` → pass (matrix: online→gemini; offline+downloaded+consent→medgemma-local; offline+declined→none; offline+not-downloaded→none; provider re-resolution flips when the mocked connectivity flips between calls).
- Manual: start chat online → toggle airplane mode → send next message → consent prompt appears → Decline → tree question flow continues; if tree can't conclude, "connect to internet" message shows with the current floor; toggle airplane off → next message concludes via Gemini.

**Edge cases:** **user declines LLM consent** (L1/L2-only; graceful can't-conclude message preserving levelFloor); **airplane mode toggled mid-triage** both directions (per-call provider resolution, state preserved); consent prompt while medgemma `unsupported` (never shown — mode `none` immediately); Gemini/gateway network error while "online" (treat that single call as offline: fall to local-if-consented, else the §8.2 fallback path owned by Job 2).

---

### Task 11 — Doctor X-ray screen (`xray.tsx`)

**Files:**
- Create `app/app/(doctor)/xray.tsx`
- Create `app/src/components/ProbabilityBars.tsx`
- Create `app/src/components/AiDisclaimer.tsx` (shared: renders the persistent "guidance, not diagnosis — consult a doctor" string, §17.3 — also used by cough + triage cards)
- i18n keys: `xray.title`, `xray.pick`, `xray.shoot`, `xray.analyze`, `xray.save`, `disclaimer.ai`

**Steps:**
1. Screen per §7: two entry buttons — "Choose image" (`ImagePicker.launchImageLibraryAsync({mediaTypes: Images, quality: 1})`) and "Take photo" (`launchCameraAsync`); handle permission denial with a settings-link hint; preview the chosen image.
2. "Analyze" → `manager.getAdapter('xray-swin').predict(uri)` (first use lazily loads the session; show spinner). Render result card: `label` headline, `<ProbabilityBars probabilities/>` (horizontal bars sorted desc, percentage labels), `<AiDisclaimer/>`, and `<DemoBadge/>` when `result.stub`.
3. Optional **"Save result to patient record"**: a patient picker (doctor's patients via existing consultations endpoint) → `POST ${EXPO_PUBLIC_DJANGO_URL}/api/xray-screenings/` with body `{patientId, label, probabilities, modelVersion}` — **metadata only; the image URI/bytes are never included** (D5; the Django `XrayScreening` model has no image field, §11.1). If the endpoint 404s (backend job not merged), show "Saving not available yet" toast — see Open questions #1. Saving is online-only: button disabled offline (X-ray screening is a doctor counter-tool, not enqueued — §14 lists only triage sessions + cough results as outbox payloads).
4. `PreprocessError` from Task 7 → inline "Could not read image, pick another".

**Verification:**
- Manual (emulator, stub state): pick any photo → result card shows `stub-normal`, flat bars, DEMO badge, disclaimer; airplane mode → analyze still works (fully on-device), Save disabled.
- `cd app && npx jest src/components/__tests__/ProbabilityBars.test.tsx` (bars sorted desc; values rendered as %).
- D5 spot check is automated in Task 15.

**Edge cases:** permission denied (hint + no crash); user cancels picker (no-op); analyze tapped twice fast (button disabled while running); huge camera image (manipulator resize handles it); stub vs real rendering divergence impossible (same card, badge keyed on `result.stub`).

---

### Task 12 — Patient cough screen (`cough.tsx`) with attach-to-triage

**Files:**
- Create `app/app/(patient)/cough.tsx`
- Create `app/src/components/RecordingMeter.tsx` (simple animated level bars driven by `Recording.setOnRecordingStatusUpdate` metering)
- Modify `app/src/triage/state` (Job 2's module) — add `attachCoughResult(result)` setter (coordinated one-line integration)
- i18n keys: `cough.title`, `cough.recordHint`, `cough.analyze`, `cough.attach`, `cough.attached`, `cough.tooShort`

**Steps:**
1. Record UI per §7: mic button → `Audio.requestPermissionsAsync()` → `Audio.Recording.createAsync` with explicit options: Android `{extension: '.m4a', outputFormat: MPEG_4, audioEncoder: AAC, sampleRate: 16000, numberOfChannels: 1, bitRate: 64000}`, `isMeteringEnabled: true`. Live `RecordingMeter` waveform from metering callbacks. Enforce **5–10 s**: "Analyze" disabled below 5 s (show `cough.tooShort`), auto-stop at 10 s.
2. "Analyze" → `manager.getAdapter('cough-hear').predict(fileUri)` → result card: risk-indicator bars (reuse `ProbabilityBars`), `<AiDisclaimer/>`, `<DemoBadge/>` when stub.
3. **"Attach to my triage"**: build `coughResult = {coughResultId: Crypto.randomUUID(), riskIndicators, modelVersion, stub, createdAt: ISO}` and call `attachCoughResult(coughResult)` — it lands in the active/most-recent `TriageState`, is embedded as `cough_result` on the `POST /api/triage-sessions/` payload, and sets `coughResultId` on the `TriageResult` (§8.5, §11.1 `cough_result JSONField`, §14 "cough results as part of the triage session payload"). If no triage session exists this app session, the button offers "Start a symptom check" (navigates to `triage.tsx` with the result parked for attachment on session creation). Works fully offline — the attached payload rides the outbox (Task 13).
4. Also append the result to the local records cache (Task 14) so `records.tsx` can list past cough results (§7).
5. The recorded audio file stays in the app cache and is **deleted after analysis** (`FileSystem.deleteAsync(uri, {idempotent:true})`) — nothing to upload, minimizes residue (D5-adjacent hygiene).

**Verification:**
- Manual (device — emulator mics are unreliable): record 7 s of coughing → meter animates → Analyze → flat 0.1 indicators + DEMO badge + disclaimer (stub state); tap Attach → open triage, conclude → inspect POSTed payload in Django logs: `cough_result` present, **no audio field**; repeat in airplane mode → result attaches, session lands in outbox, syncs when back online.
- `cd app && npx jest src/models/__tests__/cough.test.ts` (already Task 8) plus `app/app/(patient)/__tests__/cough.screen.test.tsx`: analyze disabled <5 s; auto-stop at 10 s (fake timers); attach builds payload with uuid and no `audioUri` key.

**Edge cases:** mic permission denied; recording interrupted by phone call (`Recording` error callback → discard + retry hint); <5 s recording blocked; attach with no session (parked-result path); double-tap analyze (disabled while running); offline attach (outbox).

---

### Task 13 — Offline outbox (expo-sqlite): enqueue, flush, backoff, 409, Settings counter

**Files:**
- Create `app/src/sync/db.ts` (SQLite open + migrations for `outbox`, `kv`, `cache` tables)
- Create `app/src/sync/outbox.ts`
- Create `app/src/sync/__tests__/outbox.test.ts`
- Modify `app/app/settings.tsx` (unsynced counter + retry)
- Modify Job 2's triage conclusion persistence: replace direct-POST-or-drop with `persistTriageSession(result)` from this module

**Steps:**
1. `db.ts`: `openDatabaseSync('arogya.db')`; migration v1 creates:
   ```sql
   CREATE TABLE IF NOT EXISTS outbox (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     endpoint TEXT NOT NULL,          -- e.g. '/api/triage-sessions/'
     payloadJson TEXT NOT NULL,
     createdAt TEXT NOT NULL,
     attempts INTEGER NOT NULL DEFAULT 0,
     nextAttemptAt TEXT NOT NULL DEFAULT ''
   );
   CREATE TABLE IF NOT EXISTS kv (key TEXT PRIMARY KEY, value TEXT NOT NULL);
   CREATE TABLE IF NOT EXISTS cache (key TEXT PRIMARY KEY, valueJson TEXT NOT NULL, fetchedAt TEXT NOT NULL);
   ```
   (`nextAttemptAt` is an additive column beyond the PRD's five — backoff must survive restarts; see Open questions #5.)
2. `outbox.ts` API:
   - `persistTriageSession(result: TriageResult)`: online → direct `POST {DJANGO}/api/triage-sessions/` with Clerk JWT; on network failure or offline → `enqueue('/api/triage-sessions/', payload)`. Payload carries `sessionUuid` (= `result.sessionId`) — the server upsert key (§11.2), which is what makes retries idempotent. Cough results ride inside this payload (§14).
   - `enqueue(endpoint, payload)`: INSERT row; fire-and-forget `flush()` attempt (cheap no-op if offline).
   - `flush()`: **single-flight** — module-level `flushing` promise; concurrent calls await the in-progress one. Algorithm: `SELECT * FROM outbox WHERE attempts < 10 AND nextAttemptAt <= now ORDER BY id LIMIT 50` **snapshotting max(id) first**; rows enqueued during a flush have higher ids and are simply picked up by the next flush — that plus SQLite's serialized access makes **flush racing new enqueue** safe (no row is processed twice, none is skipped forever). Per row: POST with fresh Clerk JWT; **2xx OR (409 with duplicate semantics) → DELETE row** (§14: "2xx or 409-duplicate → delete"); any other status/exception → `attempts++`, `nextAttemptAt = now + min(30s * 2^attempts, 1h)`. Rows at `attempts >= 10` are retained and surfaced only in Settings.
   - Triggers: `Network.addNetworkStateListener` → on transition to connected, `flush()`; `AppState.addEventListener('change', 'active')` → `flush()`. Both registered once in the root layout.
   - `getUnsyncedCount()` (all rows) + `getFailedCount()` (`attempts >= 10`) + `retryFailed()` (reset `attempts=0, nextAttemptAt=''` then `flush()`).
3. Settings: "Unsynced records: N — Retry" row (§14 exact copy), visible when N > 0; Retry calls `retryFailed()`; row live-updates via a subscription on outbox mutations.
4. 409 nuance: `POST /api/triage-sessions/` is an upsert so it should 2xx on replays, but 409 from any enqueued endpoint is still treated as "already there" per §14 — asserted in tests.

**Verification:**
- `cd app && npx jest src/sync/__tests__/outbox.test.ts` → pass:
  - enqueue offline → row exists; flush online with mocked 201 → row deleted;
  - mocked 409 → row deleted (idempotent retry — the §18 stage-5 gate test);
  - mocked 500 → attempts=1, nextAttemptAt ≈ now+60s, row retained; not retried before nextAttemptAt;
  - 10 consecutive failures → row retained, excluded from flush, `getFailedCount()===1`, `retryFailed()` re-flushes;
  - **race:** start `flush()` (slow mocked POST), `enqueue` a second row mid-flight, await both → both rows eventually gone, first-row POST fired exactly once;
  - two concurrent `flush()` calls → POST fired once per row.
- Manual: airplane mode → conclude a triage → Settings shows "Unsynced records: 1" → disable airplane mode (or foreground the app) → counter clears within seconds; Django admin shows the TriageSession with correct `session_uuid`.

**Edge cases:** **outbox flush racing new enqueue** (single-flight + id snapshot); duplicate replay (server upsert + 409-as-success); token expired during flush (fresh `getToken()` per row; 401 counts as retryable failure); app killed mid-flush (rows only deleted after 2xx/409, so at-least-once with idempotent server = safe); clock skew (backoff uses device monotonic-enough `Date.now`; worst case is an early retry, harmless).

---

### Task 14 — Read caches with staleness banner; disable online-only actions

**Files:**
- Create `app/src/sync/cache.ts`
- Create `app/src/components/StaleBanner.tsx`
- Create `app/src/sync/__tests__/cache.test.ts`
- Modify `app/app/(patient)/doctors.tsx` and `app/app/(patient)/records.tsx` (Job 4/Job 2 screens): wrap their fetches with `cachedFetch`, render `StaleBanner`, disable actions offline
- i18n keys: `offline.staleBanner` ("Offline — data from {time}"), `offline.actionDisabled`

**Steps:**
1. `cache.ts`: `cachedFetch<T>(key: string, fetcher: () => Promise<T>): Promise<{data: T; fetchedAt: string; fromCache: boolean}>` — online: run fetcher, upsert into `cache` table with `fetchedAt = now`, return fresh; fetcher failure or offline: read `cache` row; hit → return with `fromCache: true`; miss → throw typed `OfflineNoCacheError` (screens render an empty-state "You're offline and this data hasn't been loaded yet").
2. Cache keys per §14 scope: `doctors:match:{speciality}:{city}:{pincode}`, `records:triage-sessions:{userId}`, `records:cough:{userId}` (local-only list from Task 12), `models:index` (Task 1's index cache reuses this table).
3. `StaleBanner`: shown when `fromCache === true`; renders `offline.staleBanner` with `fetchedAt` formatted as relative time ("2 h ago").
4. **Online-only actions** (§14: booking/prescribing/stock): export `useIsOnline()` from `useConnectivity`; the Book / Video-call / Prescribe / stock-check buttons render disabled with `offline.actionDisabled` hint when offline. (Applied here to `doctors.tsx` + `doctor/[id].tsx` book button; prescribe screen belongs to Job 4 — file a one-line follow-up if unmerged.)

**Verification:**
- `cd app && npx jest src/sync/__tests__/cache.test.ts` → pass (online populates + returns fresh; offline returns cached with `fromCache:true`; offline+empty throws `OfflineNoCacheError`; fetcher error with warm cache falls back to cache).
- Manual: load doctors list online → airplane mode → reopen list → same data + "Offline — data from just now" banner + Book disabled; records screen shows past triage sessions offline.

**Edge cases:** offline with cold cache (typed error → friendly empty state, no spinner-forever); cache rows growing unbounded (DELETE rows older than 30 days on db open — housekeeping); connectivity flip while screen open (banner and buttons react live via `useConnectivity` listener).

---

### Task 15 — D5 enforcement: absence tests (no image/audio ever uploaded)

**Files:**
- Create `app/src/__tests__/privacy-d5.test.ts`
- Create `app/src/__tests__/privacy-d5-static.test.ts`

**Steps:**
1. **Runtime absence test** (`privacy-d5.test.ts`): install a global `fetch` spy (and mock `XMLHttpRequest`/`FileSystem.uploadAsync` to throw if ever touched). Then exercise every network-adjacent flow this job ships:
   - xray predict + "save to record" happy path,
   - cough predict + attach + triage conclusion → `persistTriageSession` (online mode),
   - outbox `flush()` of an enqueued triage session with attached cough result.
   Assertions on EVERY captured request: body is JSON (never `FormData`, never `multipart/form-data` content-type); body contains none of the keys `image`, `imageUri`, `audio`, `audioUri`, `file`, `pcm`, `base64`; body contains no `data:image` / `data:audio` prefixes and no base64 blob ≥ 10 KB; the only payload fields for xray-save are `{patientId, label, probabilities, modelVersion}` and for triage `cough_result` contains only `{coughResultId, riskIndicators, modelVersion, stub, createdAt}`.
2. **Static absence test** (`privacy-d5-static.test.ts`): read all `.ts`/`.tsx` under `app/src` and `app/app` (Node `fs` in the test); assert zero occurrences of `new FormData(`, `uploadAsync(`, and `multipart/form-data` outside an explicit allowlist array (initially empty). This catches future regressions at the cheapest layer; the server-side "no endpoint accepts image/audio" absence tests are owned by the Django/gateway jobs (§17.5 spans both sides).

**Verification:**
- `cd app && npx jest src/__tests__/privacy-d5.test.ts src/__tests__/privacy-d5-static.test.ts` → pass. Mutation check (manual, once): temporarily add `imageBase64` to the xray save payload → runtime test fails; revert.

**Edge cases:** future dev adds an upload path (static test trips); payload smuggling via huge base64 string in an innocent key (size heuristic trips); D5 holds even in stub mode (stubs never see network at all).

---

### Task 16 — models-registry fixtures, dev hosting, zero-code-change drop-in drill

**Files:**
- Create `models-registry/index.json`
- Create `models-registry/manifests/triage-tree.json`, `xray-swin.json`, `cough-hear.json`, `llm-medgemma.json`
- Create `models-registry/README.md` (manifest authoring guide: field semantics, encodings shape from Task 6, cough file-order convention encoder-then-head, how to publish a new artifact = upload files + update manifest + bump version — no app change)
- Create `scripts/serve-models.mjs` (20-line static server for `models-registry/` on :8090 — dev alternative until Django `/static/models/` hosting lands)
- Modify `app/.env.example`: `EXPO_PUBLIC_MODELS_BASE_URL=http://10.0.2.2:8090`

**Steps:**
1. Author the four sample manifests exactly to §9.1 with realistic values: tree `minRamMb: 0`, `bytes: 480000`; xray `input: {size: 224, mean: [0.485,0.456,0.406], std: [0.229,0.224,0.225]}`, `minRamMb: 2048`; cough two files + `input: {windowSeconds: 2, sampleRate: 16000}`, `minRamMb: 2048`; medgemma one `.gguf`, `minRamMb: 6144`. `index.json` = array of the four. Real sha256/urls are placeholders until artifacts arrive; for the drill below, generate tiny real files.
2. **Drop-in drill (acceptance criterion 9, §18 stage-5 manual gate):** produce a trivially small real ONNX tree (e.g. sklearn `DecisionTreeClassifier` on 3 features exported via `skl2onnx`, committed as `models-registry/dev-artifacts/triage_tree_dev.onnx` with a build script `models-registry/dev-artifacts/make_dev_tree.py`), compute its sha256 into the manifest, serve, launch the app: the tree slot must go `stub → downloaded → loaded` and L2 must return real probabilities **without a single app code change**. Document the drill in the README as the acceptance procedure for each future artifact (xray/cough/medgemma follow identically).
3. Negative drills documented + scripted: (a) corrupt one byte of the served file → app shows sha-mismatch toast and stays `not-downloaded`; (b) set `minRamMb: 999999` in the manifest → slot shows `unsupported`; (c) add a bogus fifth entry `slot: "future-model"` to index.json → app ignores it, no crash, other slots unaffected (unknown-manifest edge case, Task 1).

**Verification:**
- `node scripts/serve-models.mjs` + `cd app && npx expo run:android` → Settings shows tree auto-downloaded; run drills (2) and (3): observed results match the three negative expectations and the positive swap.
- `python models-registry/dev-artifacts/make_dev_tree.py && cd app && npx jest src/models/__tests__/tree.test.ts` still green (dev artifact conforms to adapter contract).

**Edge cases:** manifest schema drift by artifact author (README freezes field shapes; validation rejects loudly into Settings, not a crash); registry URL unreachable (all slots stub — app fully usable in demo mode).

---

## 5. Edge-case catalog

| # | Case | Expected behavior | Covered by task |
|---|---|---|---|
| 1 | Download interrupted mid-file (network drop) | Resumable snapshot persisted; next attempt `resumeAsync()`; if resume fails, delete partial + clean restart from 0 | 2 |
| 2 | App killed during download | Snapshot in SQLite kv; resume on next download tap / next tree auto-attempt | 2, 3 |
| 3 | sha256 mismatch after download | Delete file + snapshot; toast "Download corrupted — try again"; state `not-downloaded` | 2 |
| 4 | Device below `minRamMb` | State `unsupported`; download disabled; reason "Needs ≥X MB RAM" shown | 3, 4 |
| 5 | Model file corrupted after successful download (load fails) | sha re-check → delete → `lastError:'corrupted'` → re-download prompt in owning screen | 3, 9 |
| 6 | Storage full | Pre-download free-space check (bytes×1.1) + mid-write catch → "Not enough storage" error; no partial install | 2 |
| 7 | User declines LLM consent offline | L1+L2-only: tree may still conclude; else "connect to internet for full analysis" message with `levelFloor` applied and shown; `llmMode:'none'` | 10 |
| 8 | Airplane mode toggled mid-triage (either direction) | L3 provider re-resolved per call; consent prompt may appear mid-conversation; transcript/floor/question-count preserved; conclusion persists via direct POST or outbox accordingly | 10, 13 |
| 9 | Manifest schema version unknown / unrecognized slot / missing fields | Entry rejected in validation; slot stays `stub`; Settings shows "Unsupported manifest"; no crash | 1, 16 |
| 10 | Outbox flush racing new enqueue | Single-flight flush + id snapshot; new row picked up next flush; no double-POST, no lost row | 13 |
| 11 | Outbox row replayed (retry after unknown outcome) | Server upsert by `sessionUuid`; 2xx or 409 both delete the row | 13 |
| 12 | 10 failed sync attempts | Row retained, excluded from auto-flush, surfaces as "Unsynced records: N — Retry" in Settings | 13 |
| 13 | Offline read with cold cache | Typed `OfflineNoCacheError` → friendly empty state | 14 |
| 14 | Offline read with warm cache | Data served + "Offline — data from <time>" banner; online-only buttons disabled | 14 |
| 15 | Stub result rendered anywhere | DEMO MODE badge always visible; `usedStub` persisted on TriageSession | 5, 10–12 |
| 16 | Recording < 5 s / > 10 s | Analyze disabled below 5 s; auto-stop at 10 s | 12 |
| 17 | Recording < one 2 s window / stereo / partial tail window | Zero-pad (≥50%) or drop (<50%); stereo averaged to mono | 8 |
| 18 | Image decode failure / permission denials | Typed error → inline retry hint; no crash | 7, 11, 12 |
| 19 | MedGemma load OOM despite passing RAM gate | Caught → toast → behave exactly as consent-declined (L1/L2-only) | 9, 10 |
| 20 | Any attempt to upload image/audio | Impossible by construction; runtime + static absence tests fail CI if introduced | 15 |

---

## 6. Test plan

### Unit / integration tests (Jest, `jest-expo` preset; run all: `cd app && npx jest`)

| Test file | Test name | Asserts |
|---|---|---|
| `app/src/models/__tests__/manifest.test.ts` | parses valid manifests for all four slots | fixtures round-trip into typed `Manifest` |
| | rejects unknown slot | `{ok:false}`, slot remains stub |
| | rejects missing files/sha256/minRamMb | `{ok:false}` with reason per field |
| | rejects tree manifest missing featureOrder/encodings/questionText/synonyms | `{ok:false}` |
| | keeps highest semver on duplicate slots | dedup rule |
| | offline index fetch returns cached/empty, never throws | resilience |
| `app/src/models/__tests__/sha256.test.ts` | chunked hash matches known vector | sha256("abc") via 1-byte chunks = `ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad` |
| `app/src/models/__tests__/download.test.ts` | sha mismatch deletes file and returns sha-mismatch | Task 2 step 3f |
| | zero free space returns no-space without network | pre-check |
| | resume snapshot used when present | `resumeAsync` called |
| | resume failure falls back to clean restart | partial deleted, fresh download |
| | multi-file: install record only after all files verify | cough two-file rule |
| `app/src/models/__tests__/manager.test.ts` | RAM gate: totalMemory 3 GB vs minRamMb 4096 → unsupported | §9.3 gate |
| | tree auto-downloads once when online, not when offline | §9.3 exception |
| | load failure → not-downloaded + lastError corrupted | re-download path |
| | missing file with install record → not-downloaded | disk drift |
| `app/src/models/__tests__/stubs.test.ts` | all four stubs schema-valid with stub:true and §9.2 placeholder values | tree conf 0; xray stub-normal flat; cough flat 0.1; LLM canned YELLOW JSON parses |
| `app/src/components/__tests__/DemoBadge.test.tsx` | badge renders DEMO MODE text; result card shows badge iff stub:true | §17.4 stub badge rendering (stage-5 gate) |
| `app/src/components/__tests__/ModelSlotRow.test.tsx` | six states render distinct UI; >100 MB shows Wi-Fi warning | Task 4 |
| `app/src/models/__tests__/tree.test.ts` | feature vector exact for featureOrder/encodings fixture incl. missing sentinel | frozen contract |
| | levelProbs mapping + softmax fallback | output handling |
| | followUpFeature = first unanswered, null when complete | §8.2 hook |
| `app/src/models/__tests__/xray.test.ts` | normalize math + CHW layout exact on 2×2 fixture | preprocess per manifest |
| | argmax label + probabilities keyed by all conditions | output contract |
| `app/src/models/__tests__/cough.test.ts` | windowize 5 s → 2 full + 1 padded; 33000 samples → tail dropped | 2 s window + 50% rule |
| | mean-pool and sigmoid math exact | pipeline |
| `app/src/models/__tests__/medgemma.test.ts` | initLlama n_ctx 2048; completion temp 0.2, n_predict 256, grammar includes level enum | §9.2 frozen params |
| | unload releases context; init failure routes to corrupted path | lifecycle |
| | concurrent chat calls serialized | single-flight |
| `app/src/models/__tests__/llmProvider.test.ts` | provider matrix (online/offline × downloaded × consent) | Task 10 table |
| | provider re-resolves when connectivity flips between calls | airplane mid-triage |
| | mode none + tree inconclusive → connect-for-full message with floor preserved | consent-decline path |
| `app/app/(patient)/__tests__/cough.screen.test.tsx` | analyze gated 5–10 s; attach payload = uuid + indicators only, no audio key | Task 12 |
| `app/src/sync/__tests__/outbox.test.ts` | offline enqueue → row; 201 flush → deleted | happy path |
| | 409 → deleted (idempotent retry) | §14 + stage-5 gate |
| | 500 → attempts+backoff, respected before retry | backoff |
| | 10 fails → parked; retryFailed() revives | Settings counter |
| | enqueue during in-flight flush → both delivered, no double-POST | race |
| | concurrent flush() single-flight | race |
| `app/src/sync/__tests__/cache.test.ts` | fresh online / cached offline / cold-cache error / fetcher-error fallback | Task 14 |
| `app/src/__tests__/privacy-d5.test.ts` | every captured request JSON-only, no image/audio keys, no big base64 | §17.5 absence (runtime) |
| `app/src/__tests__/privacy-d5-static.test.ts` | no FormData/uploadAsync/multipart in app source | §17.5 absence (static) |

### Manual test script (emulator + one real Android device ≥6 GB RAM; dev registry served via `node scripts/serve-models.mjs`)

1. Fresh install, online → open Settings → "AI Models" lists 4 slots; within ~10 s `triage-tree` reads **downloaded** with no prompt shown. Expected: other three read `not-downloaded` (or `unsupported` on low-RAM device for medgemma).
2. Tap MedGemma download → dialog shows size, min-RAM, Wi-Fi warning → confirm → progress bar advances.
3. Kill the app at ~30% → relaunch → Settings → download resumes from ≥30%, completes, state `downloaded`.
4. Corrupt drill (Task 16b): serve tampered file → download → toast "Download corrupted — try again", state back to `not-downloaded`.
5. Enable airplane mode → open chat triage → type "fever and sore throat for two days" → tree question(s) asked → concludes GREEN (or stub-tree falls through: consent prompt appears since medgemma downloaded). Expected: color card renders; if any stub used, DEMO badge visible; Settings shows "Unsynced records: 1".
6. Still offline, new session → consent prompt → **Decline** → answer tree questions; if tree can't conclude, message "connect to internet for full analysis" with current floor shown, no crash.
7. Same session → toggle airplane OFF → send another message → concludes via Gemini; outbox counter drains to 0; Django admin shows both sessions with correct `session_uuid`, `llm_mode`, `used_stub`.
8. Type "crushing chest pain spreading to my arm" offline → instant RED emergency screen (L1, no model involved) — proves the safety spine never depends on this job's downloads.
9. Cough: record 7 s → meter animates → Analyze → indicators + disclaimer (+ DEMO badge in stub state) → Attach to my triage → conclude a session → verify `cough_result` in payload and **no audio anywhere** (Django request log).
10. Doctor role → X-ray screen → pick a photo in airplane mode → result renders on-device; Save disabled offline; online → Save → record visible per backend; request payload metadata-only.
11. Records + doctors screens offline → cached data + "Offline — data from <time>" banner; Book button disabled with hint.
12. Zero-code drop-in drill (Task 16 step 2): swap dev tree artifact in registry → app picks it up, L2 concludes with real confidences, no rebuild.

---

## 7. Done checklist

- [ ] All four slot states visible and correct in Settings (`stub` / `not-downloaded` / `downloading(pct)` / `downloaded` / `loaded` / `unsupported`).
- [ ] Tree auto-downloads silently on first online launch; all other slots download only via consented Settings tap with size + min-RAM (+ Wi-Fi warning >100 MB).
- [ ] sha256 verified on every download; mismatch deletes and surfaces error; resume works across app kill; storage-full handled pre- and mid-download.
- [ ] Frozen §9.2 contracts implemented for tree / xray / cough / medgemma; stubs return §9.2 placeholder values with `stub:true`; `getAdapter()` is the single swap point.
- [ ] MedGemma: GBNF-constrained §8.4 JSON, ctx 2048, temp 0.2, 256 max tokens; loads only after per-session consent; unloads on leaving triage; ONNX sessions stay resident.
- [ ] Consent decline → L1/L2-only path with graceful floor-preserving message; airplane toggles mid-triage handled both directions.
- [ ] `xray.tsx` and `cough.tsx` shipped with disclaimers, DEMO badge on stubs, attach-to-triage (cough) and metadata-only save (xray).
- [ ] Outbox: enqueue offline, flush on connectivity + foreground, exponential backoff, max 10 attempts, 409 = success, "Unsynced records: N — Retry" in Settings; flush/enqueue race-safe.
- [ ] Read caches with "Offline — data from <time>" banner; book/prescribe/stock buttons disabled offline.
- [ ] D5 runtime + static absence tests green; no request anywhere carries image/audio bytes.
- [ ] All Jest suites in §6 pass (`cd app && npx jest`); `npx tsc --noEmit` clean.
- [ ] §18 Stage-5 gates pass: unit (manifest parsing, sha256 reject, RAM gate, stub badge rendering, outbox idempotent retry) + manual (airplane-mode triage concludes; drop-in drill zero code change).
- [ ] New i18n keys present in ALL language objects (English fallback verified).
- [ ] `models-registry/` fixtures + README + serve script committed; negative drills documented.

## 8. Risks & rollback notes

| Risk | Mitigation / rollback |
|---|---|
| `llama.rn` + `onnxruntime-react-native` + webrtc + agora native clash in one dev-client | Stage 1 spike already pinned versions (PRD §19). If a regression appears, this job's modules are additive — revert to stubs by removing artifacts from `index.json` (slots degrade to `stub`, app fully functional in demo mode). That IS the rollback lever for every model feature. |
| JS chunked sha256 too slow on 2.4 GB GGUF | Isolated behind `sha256File()`; swap to `react-native-quick-crypto` native hash without touching callers. Progress callback keeps UX honest meanwhile. |
| `react-native-audio-api` decode unsupported for a device's AAC variant | Fallback documented: switch recorder to `@siteed/expo-audio-studio` WAV/PCM recording (one screen change, adapter untouched — it takes a URI + PRD's PCM contract). |
| MedGemma load kills low-mid devices even past the RAM gate | Load failure degrades to consent-declined behavior (L1/L2 spine intact, PRD §19 row 1). Demo on the ≥6 GB device only. |
| Backend `POST /api/xray-screenings/` not yet defined (see Open questions #1) | Screen ships with the save button feature-flagged on a 404 probe; on-device analysis (the core of the feature) is unaffected. |
| Outbox delivering stale/duplicate sessions after long offline periods | Server-side `sessionUuid` upsert is the safety net; rows carry `createdAt` so the server can preserve original timestamps. Worst case rollback: outbox table can be dropped and recreated — it holds only unsynced rows. |
| Manifest shape drift when real artifacts arrive | Contracts frozen in `types.ts` + validated loudly; registry README is the authoring contract; the Task 16 drop-in drill is rerun per artifact before accepting it. |

## 9. Open questions (PRD gaps — flagged, not silently invented)

1. **X-ray save endpoint missing from §11.2.** §11.1 defines `clinical.XrayScreening` and §7 says "save result to patient record", but §11.2's endpoint table has no route for it. Plan assumes `POST /api/xray-screenings/` (metadata only, D5) to be added by the Django job; the app gates the button on its availability.
2. **expo-av cannot record WAV/PCM on Android**, but the HeAR contract (§9.2) requires 16 kHz mono PCM. PRD names expo-av for recording and is silent on decode. Plan records AAC/m4a at 16 kHz via expo-av and decodes with `react-native-audio-api` (`decodeAudioDataSource`); alternative (recorder swap to `@siteed/expo-audio-studio` for direct WAV) documented as fallback.
3. **Manifest has no explicit schema-version field** (§9.1 `version` is the artifact version). "Manifest schema version unknown" is handled as: any structurally unrecognizable entry → rejected → slot stays `stub` with a Settings notice.
4. **`followUpFeature` selection mechanism is unspecified** — a pure ONNX classifier cannot emit a feature name. Plan: adapter returns the first unanswered key in `manifest.input.featureOrder` (priority order owned by the artifact author); confirm with the tree-artifact owner before fine-tuning.
5. **§14 outbox schema lacks backoff persistence**; plan adds an additive `nextAttemptAt` column so backoff survives restarts.
6. **Exact `encodings` shape for the tree manifest is not defined in the PRD**; plan freezes `{type: 'binary'|'numeric'|'categorical', values?, min?, max?, missing?}` in `types.ts` and the registry README — the artifact author must conform (or the shape is renegotiated before artifact delivery, still zero app-code change if conformant).
7. **X-ray/cough label containers** (`manifest.labels`) are slot-specific but unspecified; plan freezes `labels.conditions: string[]` (index-aligned with model outputs) and `labels.levelOrder` for the tree.
8. **Cough result wire format:** §8.5 has `coughResultId?: string` while §11.1 stores `cough_result JSONField`. Plan embeds the full cough result object (including its client-generated `coughResultId` uuid) in the triage-session payload; the id also appears on `TriageResult.coughResultId`.
9. **"Attach to my triage" when no session is active** is undefined; plan parks the result and attaches it to the next session started this app-session.
10. **Partial final audio window** (recording not a multiple of 2 s): zero-pad if ≥50% filled else drop — needs confirmation against how HeAR was trained.
