// Model manager (job-5 Task 3): the singleton that owns per-slot state, the registry
// index fetch (guarded by EXPO_PUBLIC_MODELS_BASE_URL), the RAM gate, lazy load /
// unload, and the adapter resolver — the single swap point between real inference and
// stubs (§9.2 acceptance criterion 9).
//
// DEMO-SAFE BY DEFAULT: with no registry configured (MODELS_BASE_URL empty) every slot
// stays `stub`, `getXray/Cough/TreeAdapter()` return schema-valid stub results, and no
// native module is ever touched. The real ONNX / llama.rn adapters are code-complete
// but inert — loaded only when a verified artifact exists on disk.

import { useSyncExternalStore } from 'react';
import * as Device from 'expo-device';
import * as Network from 'expo-network';
import * as FileSystem from 'expo-file-system/legacy';
import { sha256 } from '@noble/hashes/sha2';
import { toByteArray } from 'base64-js';

import { ENV } from '@/config/env';
import type {
  CoughAdapter,
  FeatureEncoding,
  LlmChat,
  Manifest,
  ModelStatus,
  SlotId,
  SlotState,
  TreeAdapter,
  UrgencyLevel,
  XrayAdapter,
} from './types';
import { preprocessImage } from './preprocess/image';
import { decodeTo16kMonoPcm, windowize } from './preprocess/audio';

// ---- Constants -------------------------------------------------------------

const ALL_SLOTS: SlotId[] = ['triage-tree', 'xray-swin', 'cough-hear', 'llm-medgemma'];

const SLOT_NAMES: Record<SlotId, string> = {
  'triage-tree': 'Triage decision tree',
  'xray-swin': 'Chest X-ray (Swin)',
  'cough-hear': 'Cough analysis (HeAR)',
  'llm-medgemma': 'Offline AI (MedGemma)',
};

const LEVEL_ORDER: UrgencyLevel[] = ['RED', 'YELLOW', 'GREEN', 'BLUE'];
const INDEX_TIMEOUT_MS = 10000;
const HEX64 = /^[0-9a-f]{64}$/i;
const SLOT_SET = new Set<string>(ALL_SLOTS);

// ---- Stub adapters (exact §9.2 placeholder values) -------------------------

const STUB_TREE: TreeAdapter = {
  // Confidence (max prob) = 0 so the orchestrator never concludes at L2 → always
  // falls through to L3 (§9.2).
  predict: async () => ({
    levelProbs: { RED: 0, YELLOW: 0, GREEN: 0, BLUE: 0 },
    followUpFeature: null,
    stub: true,
    modelVersion: 'stub',
  }),
  questionTextFor: () => undefined,
  synonymsFor: () => [],
};

const STUB_XRAY: XrayAdapter = {
  predict: async () => ({
    label: 'stub-normal',
    probabilities: { normal: 0.25, pneumonia: 0.25, tuberculosis: 0.25, other: 0.25 },
    modelVersion: 'stub',
    stub: true,
  }),
};

const STUB_COUGH: CoughAdapter = {
  predict: async () => ({
    riskIndicators: { tb: 0.1, covid: 0.1, copd: 0.1, healthy: 0.1 },
    modelVersion: 'stub',
    stub: true,
  }),
};

const STUB_LLM_CHAT: LlmChat = async () =>
  '{"level":"YELLOW","rationale":"Demo mode: a doctor should evaluate these symptoms today.","followUpQuestion":null,"specialtyHint":"General Physician"}';

// GBNF grammar enforcing the frozen L3 JSON schema (§9.2) at the sampler level, so
// the model physically cannot emit prose padding or malformed JSON. The char rule is
// llama.cpp's official json.gbnf one (control chars excluded, escapes allowed).
const TRIAGE_GBNF = String.raw`root ::= "{" ws "\"level\"" ws ":" ws level "," ws "\"rationale\"" ws ":" ws string "," ws "\"followUpQuestion\"" ws ":" ws strornull "," ws "\"specialtyHint\"" ws ":" ws strornull ws "}"
level ::= "\"RED\"" | "\"YELLOW\"" | "\"GREEN\"" | "\"BLUE\""
strornull ::= string | "null"
string ::= "\"" char* "\""
char ::= [^"\\\x7F\x00-\x1F] | [\\] (["\\bfnrt] | "u" [0-9a-fA-F] [0-9a-fA-F] [0-9a-fA-F] [0-9a-fA-F])
ws ::= [ \t\n]*`;

// ---- Guarded native modules (metro-web-stubbed; loaded lazily) -------------

interface OrtTensor {
  data: Float32Array | Int32Array | Uint8Array | number[];
}
interface OrtSession {
  inputNames: string[];
  outputNames: string[];
  run(feeds: Record<string, unknown>): Promise<Record<string, OrtTensor>>;
}
interface OrtModule {
  InferenceSession: { create(path: string): Promise<OrtSession> };
  Tensor: new (type: string, data: Float32Array, dims: number[]) => unknown;
}
interface LlamaContext {
  completion(params: Record<string, unknown>): Promise<{ text: string }>;
  stopCompletion?(): Promise<void>;
  release(): Promise<void>;
}
interface LlamaModule {
  initLlama(params: Record<string, unknown>): Promise<LlamaContext>;
}

// require (not import) keeps these off the static module graph so the bundle stays
// clean on web and the app never touches native code in demo mode.
function loadOrt(): OrtModule {
  return require('onnxruntime-react-native') as OrtModule;
}
function loadLlama(): LlamaModule {
  return require('llama.rn') as LlamaModule;
}

// ---- Pure helpers ----------------------------------------------------------

function softmaxIfNeeded(values: number[]): number[] {
  const sum = values.reduce((a, b) => a + b, 0);
  if (Math.abs(sum - 1) <= 0.01 && values.every((v) => v >= 0)) return values;
  const max = Math.max(...values);
  const exps = values.map((v) => Math.exp(v - max));
  const total = exps.reduce((a, b) => a + b, 0) || 1;
  return exps.map((e) => e / total);
}

function sigmoid(x: number): number {
  return 1 / (1 + Math.exp(-x));
}

function bytesToHex(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i++) out += bytes[i].toString(16).padStart(2, '0');
  return out;
}

function basename(url: string): string {
  const clean = url.split('?')[0];
  return clean.substring(clean.lastIndexOf('/') + 1) || 'model.bin';
}

function compareSemver(a: string, b: string): number {
  const pa = a.split('.').map((n) => parseInt(n, 10) || 0);
  const pb = b.split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < 3; i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d !== 0) return d;
  }
  return 0;
}

function getConditions(manifest: Manifest, n: number): string[] {
  const labels = manifest.labels as Record<string, unknown> | undefined;
  const conditions = labels?.conditions;
  if (Array.isArray(conditions)) return conditions as string[];
  return Array.from({ length: n }, (_, i) => `class_${i}`);
}

function encodeFeature(value: unknown, enc: FeatureEncoding | undefined): number {
  const missing = enc?.missing ?? -1;
  if (value === undefined || value === null || value === '') return missing;
  if (!enc) return typeof value === 'number' ? value : missing;
  switch (enc.type) {
    case 'binary':
      if (value === true || value === 1 || value === 'yes' || value === 'true') return 1;
      if (value === false || value === 0 || value === 'no' || value === 'false') return 0;
      return missing;
    case 'numeric': {
      const n = typeof value === 'number' ? value : Number(value);
      if (Number.isNaN(n)) return missing;
      let r = n;
      if (typeof enc.min === 'number') r = Math.max(enc.min, r);
      if (typeof enc.max === 'number') r = Math.min(enc.max, r);
      return r;
    }
    case 'categorical': {
      const key = String(value);
      return key in enc.values ? enc.values[key] : missing;
    }
    default:
      return missing;
  }
}

/** Lightweight manifest validation (job-5 Task 1). Never throws; rejects loudly. */
function validateManifest(
  raw: unknown,
): { ok: true; manifest: Manifest } | { ok: false; reason: string } {
  if (typeof raw !== 'object' || raw === null) return { ok: false, reason: 'not an object' };
  const m = raw as Record<string, unknown>;
  if (typeof m.slot !== 'string' || !SLOT_SET.has(m.slot)) {
    return { ok: false, reason: `unknown slot: ${String(m.slot)}` };
  }
  if (typeof m.version !== 'string' || m.version.length === 0) {
    return { ok: false, reason: 'missing version' };
  }
  if (typeof m.minRamMb !== 'number' || m.minRamMb < 0) {
    return { ok: false, reason: 'invalid minRamMb' };
  }
  if (!Array.isArray(m.files) || m.files.length === 0) {
    return { ok: false, reason: 'no files' };
  }
  for (const f of m.files) {
    if (typeof f !== 'object' || f === null) return { ok: false, reason: 'bad file entry' };
    const file = f as Record<string, unknown>;
    if (
      typeof file.url !== 'string' ||
      typeof file.sha256 !== 'string' ||
      !HEX64.test(file.sha256) ||
      typeof file.bytes !== 'number' ||
      file.bytes <= 0
    ) {
      return { ok: false, reason: 'bad file fields' };
    }
  }
  const manifest: Manifest = {
    ...(raw as Manifest),
    name: typeof m.name === 'string' && m.name.length > 0 ? m.name : SLOT_NAMES[m.slot as SlotId],
  };
  return { ok: true, manifest };
}

/** Parse a registry index payload: schema-validate, keep highest semver per slot. */
function parseIndex(raw: unknown): Manifest[] {
  if (!Array.isArray(raw)) return [];
  const bySlot = new Map<SlotId, Manifest>();
  for (const entry of raw) {
    const v = validateManifest(entry);
    if (!v.ok) continue;
    const existing = bySlot.get(v.manifest.slot);
    if (!existing || compareSemver(v.manifest.version, existing.version) > 0) {
      bySlot.set(v.manifest.slot, v.manifest);
    }
  }
  return [...bySlot.values()];
}

/** Chunked sha256 of a file on disk (pure JS; yields between chunks). */
async function sha256File(uri: string): Promise<string> {
  const info = await FileSystem.getInfoAsync(uri);
  const total = info.exists ? info.size : 0;
  const hasher = sha256.create();
  const CHUNK = 8 * 1024 * 1024;
  for (let pos = 0; pos < total; pos += CHUNK) {
    const length = Math.min(CHUNK, total - pos);
    const b64 = await FileSystem.readAsStringAsync(uri, {
      encoding: FileSystem.EncodingType.Base64,
      position: pos,
      length,
    });
    hasher.update(toByteArray(b64));
    await new Promise((resolve) => setTimeout(resolve, 0)); // keep UI responsive
  }
  return bytesToHex(hasher.digest());
}

// ---- Real adapter factories (inert until a real artifact is loaded) --------

function buildXrayAdapter(manifest: Manifest, session: OrtSession, ort: OrtModule): XrayAdapter {
  const input = (manifest.input ?? {}) as Record<string, unknown>;
  const size = typeof input.size === 'number' ? input.size : 224;
  const mean = Array.isArray(input.mean) ? (input.mean as number[]) : [0.485, 0.456, 0.406];
  const std = Array.isArray(input.std) ? (input.std as number[]) : [0.229, 0.224, 0.225];
  return {
    predict: async (imageUri) => {
      const data = await preprocessImage(imageUri, size, mean, std);
      const tensor = new ort.Tensor('float32', data, [1, 3, size, size]);
      const outputs = await session.run({ [session.inputNames[0]]: tensor });
      const raw = Array.from(outputs[session.outputNames[0]].data as ArrayLike<number>);
      const probs = softmaxIfNeeded(raw);
      const conditions = getConditions(manifest, probs.length);
      const probabilities: Record<string, number> = {};
      probs.forEach((p, i) => {
        probabilities[conditions[i] ?? `class_${i}`] = p;
      });
      let top = 0;
      probs.forEach((p, i) => {
        if (p > probs[top]) top = i;
      });
      return {
        label: conditions[top] ?? `class_${top}`,
        probabilities,
        modelVersion: manifest.version,
        stub: false,
      };
    },
  };
}

function buildCoughAdapter(
  manifest: Manifest,
  encoder: OrtSession,
  head: OrtSession,
  ort: OrtModule,
): CoughAdapter {
  const input = (manifest.input ?? {}) as Record<string, unknown>;
  const windowSeconds = typeof input.windowSeconds === 'number' ? input.windowSeconds : 2;
  const sampleRate = typeof input.sampleRate === 'number' ? input.sampleRate : 16000;
  return {
    predict: async (audioUri) => {
      const pcm = await decodeTo16kMonoPcm(audioUri, sampleRate);
      const windows = windowize(pcm, windowSeconds, sampleRate);
      let pooled: Float32Array | null = null;
      for (const w of windows) {
        const tensor = new ort.Tensor('float32', w, [1, w.length]);
        const out = await encoder.run({ [encoder.inputNames[0]]: tensor });
        const emb = Float32Array.from(out[encoder.outputNames[0]].data as ArrayLike<number>);
        if (!pooled) pooled = new Float32Array(emb.length);
        for (let i = 0; i < emb.length; i++) pooled[i] += emb[i] / windows.length;
      }
      if (!pooled) pooled = new Float32Array(1);
      const headTensor = new ort.Tensor('float32', pooled, [1, pooled.length]);
      const headOut = await head.run({ [head.inputNames[0]]: headTensor });
      const logits = Array.from(headOut[head.outputNames[0]].data as ArrayLike<number>);
      const conditions = getConditions(manifest, logits.length);
      const riskIndicators: Record<string, number> = {};
      logits.forEach((x, i) => {
        riskIndicators[conditions[i] ?? `class_${i}`] = sigmoid(x); // multi-label
      });
      return { riskIndicators, modelVersion: manifest.version, stub: false };
    },
  };
}

function buildTreeAdapter(manifest: Manifest, session: OrtSession, ort: OrtModule): TreeAdapter {
  const input = (manifest.input ?? {}) as {
    featureOrder?: string[];
    encodings?: Record<string, FeatureEncoding>;
  };
  const featureOrder = input.featureOrder ?? [];
  const encodings = input.encodings ?? {};
  const labels = manifest.labels as { levelOrder?: UrgencyLevel[] } | undefined;
  const levelOrder = labels?.levelOrder ?? LEVEL_ORDER;
  return {
    predict: async (features) => {
      const vec = new Float32Array(featureOrder.length);
      featureOrder.forEach((key, i) => {
        vec[i] = encodeFeature(features[key], encodings[key]);
      });
      const tensor = new ort.Tensor('float32', vec, [1, featureOrder.length]);
      const out = await session.run({ [session.inputNames[0]]: tensor });
      const raw = Array.from(out[session.outputNames[0]].data as ArrayLike<number>);
      const probs = softmaxIfNeeded(raw);
      const levelProbs: Record<UrgencyLevel, number> = { RED: 0, YELLOW: 0, GREEN: 0, BLUE: 0 };
      levelOrder.forEach((lvl, i) => {
        levelProbs[lvl] = probs[i] ?? 0;
      });
      const followUpFeature =
        featureOrder.find((k) => features[k] === undefined || features[k] === null) ?? null;
      return { levelProbs, followUpFeature, stub: false, modelVersion: manifest.version };
    },
    questionTextFor: (key) => manifest.questionText?.[key],
    synonymsFor: (key) => manifest.synonyms?.[key] ?? [],
  };
}

function buildMedGemmaChat(
  ctx: LlamaContext,
  onFlight: (settled: Promise<unknown>) => void,
): LlmChat {
  // Single-flight: llama.rn contexts are not reentrant, so queue concurrent calls.
  // `onFlight` hands the settled tail to the manager so unloadMedGemma can drain it
  // before release() — releasing mid-completion crashes the native side.
  let queue: Promise<unknown> = Promise.resolve();
  return (systemPrompt, messages) => {
    const run = queue.then(async () => {
      const mapped = messages.map((m) => ({
        role: m.role === 'patient' ? 'user' : 'assistant',
        content: m.text,
      }));
      // The system turn is folded into the first user turn by the Gemma-3 chat
      // template embedded in the GGUF (Gemma has no system role); llama.rn applies
      // that template natively when given `messages`.
      const result = await ctx.completion({
        messages: [{ role: 'system', content: systemPrompt }, ...mapped],
        temperature: 0.2,
        n_predict: 256,
        grammar: TRIAGE_GBNF,
        stop: ['<end_of_turn>'],
      });
      return result.text;
    });
    // Keep the chain alive regardless of individual failures.
    queue = run.catch(() => undefined);
    onFlight(queue);
    return run;
  };
}

// ---- State ------------------------------------------------------------------

interface SlotRecord {
  state: SlotState;
  version: string | null;
  manifest: Manifest | null;
  lastError: 'corrupted' | 'load-failed' | null;
}

const VERIFIED_MARKER = '.verified.json';

class ModelManager {
  private slots: Record<SlotId, SlotRecord>;
  private readonly listeners = new Set<() => void>();
  private statusesSnapshot: ModelStatus[] = [];
  private statusBySlot: Record<SlotId, ModelStatus>;
  private initialized = false;

  // Real adapters — null until a verified artifact is loaded (demo → always null).
  private treeAdapter: TreeAdapter | null = null;
  private xrayAdapter: XrayAdapter | null = null;
  private coughAdapter: CoughAdapter | null = null;
  private medChat: LlmChat | null = null;
  private llamaContext: LlamaContext | null = null;
  private loadingMed: Promise<void> | null = null;
  // Settled tail of the in-flight completion queue; drained before ctx.release().
  private llmBusy: Promise<unknown> = Promise.resolve();

  constructor() {
    const slots = {} as Record<SlotId, SlotRecord>;
    for (const slot of ALL_SLOTS) {
      slots[slot] = { state: { kind: 'stub' }, version: null, manifest: null, lastError: null };
    }
    this.slots = slots;
    this.statusBySlot = {} as Record<SlotId, ModelStatus>;
    this.rebuildSnapshots();
  }

  // ---- Store plumbing (React useSyncExternalStore) -------------------------

  subscribe = (cb: () => void): (() => void) => {
    this.listeners.add(cb);
    return () => {
      this.listeners.delete(cb);
    };
  };

  getStatusesSnapshot = (): ModelStatus[] => this.statusesSnapshot;

  getStatusSnapshot(slot: SlotId): ModelStatus {
    return this.statusBySlot[slot];
  }

  private rebuildSnapshots(): void {
    const bySlot = {} as Record<SlotId, ModelStatus>;
    const arr: ModelStatus[] = [];
    for (const slot of ALL_SLOTS) {
      const rec = this.slots[slot];
      const status: ModelStatus = {
        slot,
        name: SLOT_NAMES[slot],
        version: rec.version,
        state: rec.state,
        stub: rec.state.kind === 'stub',
      };
      bySlot[slot] = status;
      arr.push(status);
    }
    this.statusBySlot = bySlot;
    this.statusesSnapshot = arr;
  }

  private emit(): void {
    this.rebuildSnapshots();
    for (const l of this.listeners) l();
  }

  private setState(slot: SlotId, state: SlotState): void {
    this.slots[slot].state = state;
    this.emit();
  }

  // ---- Public status API ---------------------------------------------------

  getModelStatus(): ModelStatus[] {
    return this.statusesSnapshot;
  }

  getSlotState(slot: SlotId): SlotState {
    return this.slots[slot].state;
  }

  getLastError(slot: SlotId): 'corrupted' | 'load-failed' | null {
    return this.slots[slot].lastError;
  }

  // ---- Disk layout helpers ---------------------------------------------------

  private slotDir(slot: SlotId, version: string): string {
    return `${FileSystem.documentDirectory ?? ''}models/${slot}/${version}/`;
  }

  private indexCacheUri(): string {
    return `${FileSystem.documentDirectory ?? ''}models/index.cache.json`;
  }

  /**
   * True when the slot's artifact was hash-verified by a past download (marker file)
   * and every file is still on disk at the exact manifest byte size. Cheap enough to
   * run on every index refresh; the expensive sha256 ran once at download time.
   */
  private async filesIntact(slot: SlotId, manifest: Manifest): Promise<boolean> {
    const dir = this.slotDir(slot, manifest.version);
    try {
      const marker = await FileSystem.getInfoAsync(dir + VERIFIED_MARKER);
      if (!marker.exists) return false;
      for (const file of manifest.files) {
        const info = await FileSystem.getInfoAsync(dir + basename(file.url));
        if (!info.exists || info.size !== file.bytes) return false;
      }
      return true;
    } catch {
      return false;
    }
  }

  // ---- Lifecycle -----------------------------------------------------------

  async init(): Promise<void> {
    if (this.initialized) return;
    this.initialized = true;
    // Demo mode: no registry configured → every slot stays `stub`, app fully usable.
    if (!ENV.MODELS_BASE_URL) return;
    await this.refreshIndex();
  }

  async refreshIndex(): Promise<void> {
    const manifests = await this.fetchIndex();
    const totalMemory = Device.totalMemory ?? 0;
    for (const slot of ALL_SLOTS) {
      const rec = this.slots[slot];
      const manifest = manifests.find((m) => m.slot === slot) ?? null;
      if (!manifest) {
        // Absent from index → stub, unless a real artifact is already downloaded.
        if (rec.state.kind === 'stub' || rec.state.kind === 'not-downloaded' || rec.state.kind === 'unsupported') {
          rec.state = { kind: 'stub' };
          rec.version = null;
          rec.manifest = null;
        }
        continue;
      }
      rec.manifest = manifest;
      rec.version = manifest.version;
      // RAM gate (§9.3): triage-tree has minRamMb 0 → never gated.
      if (manifest.minRamMb > 0 && totalMemory > 0 && totalMemory < manifest.minRamMb * 1024 * 1024) {
        rec.state = { kind: 'unsupported', minRamMb: manifest.minRamMb };
        continue;
      }
      if (rec.state.kind === 'stub' || rec.state.kind === 'unsupported') {
        rec.state = { kind: 'not-downloaded' };
      }
      // Survive process restarts: an artifact verified by a past session is still
      // `downloaded` — without this, every app kill costs a multi-GB re-download.
      if (rec.state.kind === 'not-downloaded' && (await this.filesIntact(slot, manifest))) {
        rec.state = { kind: 'downloaded' };
      }
    }
    this.emit();
    void this.maybeAutoDownloadTree();
  }

  private async fetchIndex(): Promise<Manifest[]> {
    const base = ENV.MODELS_BASE_URL;
    if (!base) return [];
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), INDEX_TIMEOUT_MS);
    try {
      const res = await fetch(`${base.replace(/\/$/, '')}/index.json`, { signal: controller.signal });
      if (!res.ok) return await this.readIndexCache();
      const manifests = parseIndex(await res.json());
      void this.writeIndexCache(manifests);
      return manifests;
    } catch {
      // Offline / unreachable → last good index from disk, so an already-downloaded
      // model stays usable exactly when the app is offline (its whole purpose).
      return this.readIndexCache();
    } finally {
      clearTimeout(timer);
    }
  }

  private async writeIndexCache(manifests: Manifest[]): Promise<void> {
    try {
      const dir = `${FileSystem.documentDirectory ?? ''}models/`;
      await FileSystem.makeDirectoryAsync(dir, { intermediates: true }).catch(() => undefined);
      await FileSystem.writeAsStringAsync(this.indexCacheUri(), JSON.stringify(manifests));
    } catch {
      /* best-effort */
    }
  }

  private async readIndexCache(): Promise<Manifest[]> {
    try {
      const raw = await FileSystem.readAsStringAsync(this.indexCacheUri());
      return parseIndex(JSON.parse(raw));
    } catch {
      return []; // no cache yet → absent slots stay stub (first launch offline)
    }
  }

  /** Tree auto-download exception (§9.3): silent, <1 MB, only when online. */
  private async maybeAutoDownloadTree(): Promise<void> {
    const rec = this.slots['triage-tree'];
    if (!rec.manifest || rec.state.kind !== 'not-downloaded') return;
    try {
      const state = await Network.getNetworkStateAsync();
      if (state.isConnected === false) return;
    } catch {
      return;
    }
    await this.download('triage-tree'); // failure is silent; retried next launch
  }

  // ---- Download / remove ---------------------------------------------------

  async download(slot: SlotId): Promise<void> {
    const rec = this.slots[slot];
    const manifest = rec.manifest;
    if (!manifest) return;
    if (rec.state.kind === 'downloading') return; // already in flight
    this.setState(slot, { kind: 'downloading', pct: 0 });
    try {
      const dir = this.slotDir(slot, manifest.version);
      await FileSystem.makeDirectoryAsync(dir, { intermediates: true }).catch(() => undefined);
      const totalBytes = manifest.files.reduce((a, f) => a + f.bytes, 0);

      // Free-disk precheck counts only the bytes still missing, so a resumed 3 GB
      // download is not rejected for space the partial file already occupies.
      let existingBytes = 0;
      for (const file of manifest.files) {
        const info = await FileSystem.getInfoAsync(dir + basename(file.url));
        if (info.exists) existingBytes += Math.min(info.size ?? 0, file.bytes);
      }
      const free = await FileSystem.getFreeDiskStorageAsync();
      if (free < (totalBytes - existingBytes) * 1.1) throw new Error('no-space');

      let done = 0;
      for (const file of manifest.files) {
        const dest = dir + basename(file.url);
        const onProgress = (p: FileSystem.DownloadProgressData) => {
          const filePct =
            p.totalBytesExpectedToWrite > 0 ? p.totalBytesWritten / p.totalBytesExpectedToWrite : 0;
          const overall = totalBytes > 0 ? (done + filePct * file.bytes) / totalBytes : 0;
          this.setState(slot, { kind: 'downloading', pct: Math.min(0.999, overall) });
        };
        const existing = await FileSystem.getInfoAsync(dest);
        const size = existing.exists ? (existing.size ?? 0) : 0;
        if (size !== file.bytes) {
          // A partial file from a killed session resumes via HTTP Range (Android
          // appends to the file on disk; iOS may restart from zero — slower, not
          // wrong). Requires the server to honor Range, which any CDN does.
          let result =
            size > 0 && size < file.bytes
              ? await FileSystem.createDownloadResumable(file.url, dest, {}, onProgress)
                  .resumeAsync()
                  .catch(() => null)
              : null;
          if (!result) {
            result = await FileSystem.createDownloadResumable(
              file.url,
              dest,
              {},
              onProgress,
            ).downloadAsync();
          }
          if (!result) throw new Error('cancelled');
        }
        const hash = await sha256File(dest);
        if (hash.toLowerCase() !== file.sha256.toLowerCase()) {
          await FileSystem.deleteAsync(dest, { idempotent: true }).catch(() => undefined);
          throw new Error('sha-mismatch');
        }
        done += file.bytes;
      }
      // Marker lets later sessions trust size checks instead of re-hashing 3 GB.
      await FileSystem.writeAsStringAsync(
        dir + VERIFIED_MARKER,
        JSON.stringify({ version: manifest.version }),
      ).catch(() => undefined);
      rec.lastError = null;
      this.setState(slot, { kind: 'downloaded' });
    } catch {
      // Partial files stay on disk on purpose — the next attempt resumes them.
      this.setState(slot, rec.manifest ? { kind: 'not-downloaded' } : { kind: 'stub' });
    }
  }

  async remove(slot: SlotId): Promise<void> {
    const rec = this.slots[slot];
    try {
      const dir = `${FileSystem.documentDirectory ?? ''}models/${slot}/`;
      await FileSystem.deleteAsync(dir, { idempotent: true });
    } catch {
      /* ignore */
    }
    this.unloadSlot(slot);
    this.setState(slot, rec.manifest ? { kind: 'not-downloaded' } : { kind: 'stub' });
  }

  // ---- Lazy load / unload --------------------------------------------------

  async load(slot: SlotId): Promise<void> {
    const rec = this.slots[slot];
    const manifest = rec.manifest;
    if (!manifest) return;
    if (slot === 'llm-medgemma') {
      await this.loadMedGemma();
      return;
    }
    const dir = this.slotDir(slot, manifest.version);
    try {
      const ort = loadOrt();
      if (slot === 'xray-swin') {
        const session = await ort.InferenceSession.create(dir + basename(manifest.files[0].url));
        this.xrayAdapter = buildXrayAdapter(manifest, session, ort);
      } else if (slot === 'cough-hear') {
        const encoder = await ort.InferenceSession.create(dir + basename(manifest.files[0].url));
        const head = await ort.InferenceSession.create(dir + basename(manifest.files[1].url));
        this.coughAdapter = buildCoughAdapter(manifest, encoder, head, ort);
      } else if (slot === 'triage-tree') {
        const session = await ort.InferenceSession.create(dir + basename(manifest.files[0].url));
        this.treeAdapter = buildTreeAdapter(manifest, session, ort);
      }
      rec.lastError = null;
      this.setState(slot, { kind: 'loaded' });
    } catch {
      // Corrupted artifact after download (§9.3, Task 3): delete → re-download prompt.
      rec.lastError = 'corrupted';
      await this.remove(slot);
    }
  }

  async loadMedGemma(): Promise<void> {
    if (this.medChat) return;
    if (this.loadingMed) return this.loadingMed;
    const rec = this.slots['llm-medgemma'];
    const manifest = rec.manifest;
    if (!manifest) return;
    this.loadingMed = (async () => {
      try {
        const llama = loadLlama();
        const dir = this.slotDir('llm-medgemma', manifest.version);
        const ctx = await llama.initLlama({
          model: dir + basename(manifest.files[0].url),
          n_ctx: 2048,
          n_gpu_layers: 0,
          use_mlock: false,
        });
        this.llamaContext = ctx;
        this.medChat = buildMedGemmaChat(ctx, (settled) => {
          this.llmBusy = settled;
        });
        rec.lastError = null;
        this.setState('llm-medgemma', { kind: 'loaded' });
      } catch {
        // Only destroy the artifact when it is provably bad — a transient native
        // failure (OOM during KV-cache alloc, backgrounded mid-load) must not cost
        // a rural user a multi-GB re-download. Size check is cheap; the sha ran at
        // download time.
        if (await this.filesIntact('llm-medgemma', manifest)) {
          rec.lastError = 'load-failed';
          this.setState('llm-medgemma', { kind: 'downloaded' });
        } else {
          rec.lastError = 'corrupted';
          await this.remove('llm-medgemma');
        }
      } finally {
        this.loadingMed = null;
      }
    })();
    return this.loadingMed;
  }

  async unloadMedGemma(): Promise<void> {
    const ctx = this.llamaContext;
    this.llamaContext = null;
    this.medChat = null;
    if (ctx) {
      // Interrupt any active generation, then drain the queue — release() while a
      // completion is running crashes the native side.
      try {
        await ctx.stopCompletion?.();
      } catch {
        /* ignore */
      }
      await this.llmBusy.catch(() => undefined);
      try {
        await ctx.release();
      } catch {
        /* ignore */
      }
    }
    if (this.slots['llm-medgemma'].state.kind === 'loaded') {
      this.setState('llm-medgemma', { kind: 'downloaded' });
    }
  }

  private unloadSlot(slot: SlotId): void {
    if (slot === 'xray-swin') this.xrayAdapter = null;
    else if (slot === 'cough-hear') this.coughAdapter = null;
    else if (slot === 'triage-tree') this.treeAdapter = null;
    else if (slot === 'llm-medgemma') {
      this.medChat = null;
      this.llamaContext = null;
    }
  }

  // ---- Adapter resolvers (single swap point: real when loaded, else stub) ---

  /**
   * On-device triage tree, or `null` when none is loaded so the caller can fall back
   * to its built-in tree (`modelManager.getTreeAdapter() ?? createTreeAdapter()`).
   */
  getTreeAdapter(): TreeAdapter | null {
    if (!this.treeAdapter && this.slots['triage-tree'].state.kind === 'downloaded') {
      void this.load('triage-tree');
    }
    return this.treeAdapter;
  }

  getXrayAdapter(): XrayAdapter {
    return {
      predict: async (uri) => {
        if (!this.xrayAdapter && this.slots['xray-swin'].state.kind === 'downloaded') {
          await this.load('xray-swin');
        }
        return (this.xrayAdapter ?? STUB_XRAY).predict(uri);
      },
    };
  }

  getCoughAdapter(): CoughAdapter {
    return {
      predict: async (uri) => {
        if (!this.coughAdapter && this.slots['cough-hear'].state.kind === 'downloaded') {
          await this.load('cough-hear');
        }
        return (this.coughAdapter ?? STUB_COUGH).predict(uri);
      },
    };
  }

  getMedGemmaChat(): LlmChat {
    return this.medChat ?? STUB_LLM_CHAT;
  }
}

// ---- Singleton + React hooks -----------------------------------------------

export const modelManager = new ModelManager();

export function useModelStatuses(): ModelStatus[] {
  return useSyncExternalStore(
    modelManager.subscribe,
    modelManager.getStatusesSnapshot,
    modelManager.getStatusesSnapshot,
  );
}

export function useModelStatus(slot: SlotId): ModelStatus {
  const getSnapshot = () => modelManager.getStatusSnapshot(slot);
  return useSyncExternalStore(modelManager.subscribe, getSnapshot, getSnapshot);
}
