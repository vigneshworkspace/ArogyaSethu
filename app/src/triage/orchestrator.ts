// Triage orchestrator implementing the §8.2 turn algorithm.
//
// Per turn: append the utterance, then run the three layers in order and stop
// at the first that concludes.
//   L1  on-device red-flag match  → concludes RED with NO network.
//   L2  tree stub                 → confidence 0, always falls through.
//   L3  gateway/hybrid LLM        → asks a clarifying question or concludes.
//
// L3 SCHEMA — ONE TRUE SHAPE (§8.4). Every producer emits the same JSON object:
//   {"level": "RED|YELLOW|GREEN|BLUE",
//    "rationale": "<one sentence>",
//    "followUpQuestion": "<string or null>",
//    "specialtyHint": "<specialty or null>"}
// …the gateway system prompt (gateway/triage/prompts.py), the Gemini response
// schema + pydantic model (gateway/triage/llm.py, schemas.py), the gateway's
// terminal `result` frame, and the on-device MedGemma GBNF grammar and stub
// (src/models/manager.ts). "Ask vs conclude" is DERIVED from whether
// followUpQuestion is present — this parser used to look for `action`/`question`,
// which nothing has ever emitted, so followUpQuestion was always dropped and the
// clarifying-question loop could never fire.
//
// Invariants:
//   * level floor only rises — once RED, always RED; the floor is passed to L3.
//   * at most MAX_QUESTIONS clarifying questions, then it is forced to conclude.
//   * L3 output is fence-stripped + JSON-parsed with a single reprompt; if it
//     is still unparseable it falls back to a YELLOW conclusion flagged
//     usedStub — a canned verdict must never be logged as a model verdict.
//   * a gateway failure rolls the whole turn back so Retry can resend cleanly.

import {
  L3_PARSE_RETRIES,
  MAX_QUESTIONS,
  MAX_UTTERANCE_CHARS,
  TREE_CONFIDENCE_THRESHOLD,
} from './constants';
import { extractFeatures, type TriageManifest } from './manifest';
import { matchRedFlag, type RedFlagRule } from './redflags';
import type { TreeAdapter } from './tree';
import type {
  ChatRequest,
  FeatureMap,
  L3Decision,
  L3Engine,
  LayerUsed,
  LlmMode,
  TriageMessage,
  TriageResult,
  TurnReply,
  UrgencyLevel,
} from './types';

/** Injected, already-localized rationale strings (§8.5). */
export interface OrchestratorText {
  redRationale: string;
  fallbackRationale: string;
}

/**
 * Context the patient produced on ANOTHER screen and carried into this session
 * (§8.5): a cough screening result, points marked on the 3D body model. Both
 * used to be read only when the session was persisted, so the model that decided
 * the urgency never saw them.
 *
 * Two channels, because the gateway uses both: `features` is dumped into the
 * system prompt as "Known structured findings so far" (gateway/triage/prompts.py)
 * and `summary` is one plain-language line prepended to the transcript, which is
 * what the model actually reads well.
 */
export interface TriageAttachments {
  /** Flat findings merged into the L3 `features` map. Reuse manifest feature
   *  names (e.g. `pain_severity`, `cough`) rather than inventing parallel ones. */
  features: FeatureMap;
  /** One short patient-voiced line, or null when nothing is attached. */
  summary: string | null;
}

export interface OrchestratorConfig {
  rules: RedFlagRule[];
  manifest: TriageManifest;
  tree: TreeAdapter;
  l3: L3Engine;
  sessionId: string;
  text: OrchestratorText;
  /** Specialty suggested on an L1 RED conclusion (defaults to null). */
  emergencySpecialtyHint?: string | null;
  /** Read fresh on every L3 turn, so an attachment added mid-session (the screen
   *  stays mounted while the user visits the cough / pain screens) still lands. */
  getAttachments?: () => TriageAttachments | null;
}

export interface OrchestratorState {
  messages: TriageMessage[];
  features: FeatureMap;
  levelFloor: UrgencyLevel | null;
  questionsAsked: number;
  concluded: boolean;
  result: TriageResult | null;
}

/** Urgency severity for the level-floor comparison (higher = more urgent). */
const SEVERITY: Record<UrgencyLevel, number> = { BLUE: 0, GREEN: 1, YELLOW: 2, RED: 3 };

function raiseLevel(floor: UrgencyLevel | null, next: UrgencyLevel): UrgencyLevel {
  if (floor === null) return next;
  return SEVERITY[next] > SEVERITY[floor] ? next : floor;
}

function isUrgencyLevel(s: string): s is UrgencyLevel {
  return s === 'RED' || s === 'YELLOW' || s === 'GREEN' || s === 'BLUE';
}

/** Strip a leading/trailing ```json … ``` (or plain ```) fence. */
function stripFences(raw: string): string {
  const s = raw.trim();
  const m = s.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return m ? m[1].trim() : s;
}

function parseJsonLoose(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    // Salvage the first {...} block if the model wrapped it in prose.
    const start = text.indexOf('{');
    const end = text.lastIndexOf('}');
    if (start === -1 || end <= start) return undefined;
    try {
      return JSON.parse(text.slice(start, end + 1));
    } catch {
      return undefined;
    }
  }
}

/**
 * A parsed L3 decision plus the honesty flag that rides on the gateway's result
 * frame. `usedStub` is not part of the frozen L3Decision type, so it is carried
 * as a local extension rather than by widening a shared contract.
 */
type ParsedDecision = L3Decision & { usedStub: boolean };

/** Fence-strip + parse one L3 response into a decision, or null if unusable. */
function parseDecision(raw: string): ParsedDecision | null {
  const parsed = parseJsonLoose(stripFences(raw));
  if (!parsed || typeof parsed !== 'object') return null;
  const obj = parsed as Record<string, unknown>;

  const followUpQuestion =
    typeof obj.followUpQuestion === 'string' && obj.followUpQuestion.trim()
      ? obj.followUpQuestion.trim()
      : null;
  const levelRaw = typeof obj.level === 'string' ? obj.level.toUpperCase() : null;
  const level: UrgencyLevel | null = levelRaw && isUrgencyLevel(levelRaw) ? levelRaw : null;
  const specialtyHint = typeof obj.specialtyHint === 'string' ? obj.specialtyHint : null;
  const rationale =
    typeof obj.rationale === 'string' && obj.rationale.trim() ? obj.rationale.trim() : null;
  // Only the producer may claim a real model answered (§17.4). Absent → false.
  const usedStub = obj.usedStub === true;

  // Ask vs conclude is derived, not declared: a follow-up question means the
  // model wants another turn. Note a MedGemma "ask" also carries a level — it is
  // still applied to the floor by the caller, it just does not conclude yet.
  if (followUpQuestion) {
    return { action: 'ask', question: followUpQuestion, level, specialtyHint, rationale, usedStub };
  }
  if (level) {
    return { action: 'conclude', question: null, level, specialtyHint, rationale, usedStub };
  }
  return null; // neither a question nor a level — nothing usable
}

/**
 * Attachment findings + findings extracted from the conversation.
 *
 * The conversation wins on collision, EXCEPT `pain_severity`, where the higher
 * value wins: a marker placed on the 3D body and a number typed into chat are
 * both real reports, and urgency must never drop (§8.2 rule 1).
 */
function mergeFeatures(attached: FeatureMap, extracted: FeatureMap): FeatureMap {
  const out: FeatureMap = { ...attached, ...extracted };
  const a = attached.pain_severity;
  const e = extracted.pain_severity;
  if (typeof a === 'number' && typeof e === 'number') out.pain_severity = Math.max(a, e);
  return out;
}

export class TriageOrchestrator {
  readonly state: OrchestratorState;
  private readonly cfg: OrchestratorConfig;

  constructor(cfg: OrchestratorConfig) {
    this.cfg = cfg;
    this.state = {
      messages: [],
      features: {},
      levelFloor: null,
      questionsAsked: 0,
      concluded: false,
      result: null,
    };
  }

  /** Process one patient utterance (§8.2). */
  async turn(utterance: string): Promise<TurnReply> {
    if (this.state.concluded) return { kind: 'noop' };
    const text = utterance.trim().slice(0, MAX_UTTERANCE_CHARS);
    if (!text) return { kind: 'noop' };

    // Snapshot so an L3 gateway failure can restore the pre-turn state exactly.
    const snapshot = this.snapshot();
    this.state.messages.push({ role: 'patient', text });

    // ---- L1: red flags (on-device, NO network) ----
    const redFlagHit = matchRedFlag(text, this.cfg.rules);
    if (redFlagHit) {
      this.state.levelFloor = raiseLevel(this.state.levelFloor, 'RED');
      return {
        kind: 'result',
        result: this.conclude({
          level: 'RED',
          rationale: this.cfg.text.redRationale,
          specialtyHint: this.cfg.emergencySpecialtyHint ?? null,
          layerUsed: 'L1',
          redFlagHit,
          usedStub: false,
          llmMode: 'none',
        }),
      };
    }

    // ---- feature extraction (feeds L2 + L3) ----
    this.state.features = extractFeatures(this.cfg.manifest, text, this.state.features);
    // Attachments are read ONCE per turn so L2, L3 and the L3 reprompt all judge
    // the same evidence.
    const attached = this.cfg.getAttachments?.() ?? null;
    const features = mergeFeatures(attached?.features ?? {}, this.state.features);

    // ---- L2: tree stub (confidence 0 → falls through) ----
    const pred = this.cfg.tree.classify(features);
    if (pred.confidence >= TREE_CONFIDENCE_THRESHOLD && pred.level) {
      const level = raiseLevel(this.state.levelFloor, pred.level);
      this.state.levelFloor = level;
      return {
        kind: 'result',
        result: this.conclude({
          level,
          rationale: this.cfg.text.fallbackRationale,
          specialtyHint: pred.specialtyHint,
          layerUsed: 'L2',
          redFlagHit: null,
          usedStub: pred.stub,
          llmMode: 'none',
        }),
      };
    }

    // ---- L3: gateway / hybrid LLM (parse + single retry) ----
    let decision: ParsedDecision | null = null;
    let mode: LlmMode = 'none';
    try {
      for (let attempt = 0; attempt <= L3_PARSE_RETRIES; attempt++) {
        const resp = await this.cfg.l3.classify(this.buildRequest(features, attached?.summary));
        mode = resp.mode;
        decision = parseDecision(resp.text);
        if (decision) break;
      }
    } catch (err) {
      // Gateway unavailable (or any L3 throw) → roll the whole turn back.
      this.restore(snapshot);
      return { kind: 'error', message: err instanceof Error ? err.message : String(err) };
    }

    if (!decision) {
      // Unparseable after the retry → safe YELLOW fallback conclusion. It is a
      // CANNED verdict, so it is flagged usedStub: the urgency card badges it and
      // the admin log stops reporting it as a model answer (§17.4).
      const level = raiseLevel(this.state.levelFloor, 'YELLOW');
      this.state.levelFloor = level;
      return {
        kind: 'result',
        result: this.conclude({
          level,
          rationale: this.cfg.text.fallbackRationale,
          specialtyHint: null,
          layerUsed: 'L3',
          redFlagHit: null,
          usedStub: true,
          llmMode: mode,
        }),
      };
    }

    // A model-proposed level can only raise the floor, never lower it.
    if (decision.level) {
      this.state.levelFloor = raiseLevel(this.state.levelFloor, decision.level);
    }

    const capReached = this.state.questionsAsked >= MAX_QUESTIONS;
    if (decision.action === 'ask' && decision.question && !capReached) {
      this.state.questionsAsked += 1;
      this.state.messages.push({ role: 'assistant', text: decision.question });
      return { kind: 'question', question: decision.question };
    }

    // Conclude (the model concluded, or the question cap forced it).
    const level = this.state.levelFloor ?? decision.level ?? 'YELLOW';
    return {
      kind: 'result',
      result: this.conclude({
        level,
        rationale: decision.rationale ?? this.cfg.text.fallbackRationale,
        specialtyHint: decision.specialtyHint,
        layerUsed: 'L3',
        redFlagHit: null,
        // Straight from the producer: the gateway sets it when its own canned
        // fallback answered, MedGemma's stub sets it when no model is installed.
        usedStub: decision.usedStub,
        llmMode: mode,
      }),
    };
  }

  /**
   * Build one L3 request. `features` is the already-merged map and
   * `attachmentSummary` the plain-language line for anything the patient brought
   * in from another screen — both supplied by the caller so a turn's two attempts
   * see identical input.
   */
  private buildRequest(features: FeatureMap, attachmentSummary?: string | null): ChatRequest {
    const messages = this.state.messages.map((m) => ({ ...m }));
    const summary = attachmentSummary?.trim();
    if (summary) {
      // Prepended as a PATIENT turn on purpose: the gateway budgets follow-up
      // questions by counting assistant turns (gateway/main.py), so framing this
      // as the assistant would silently spend one of the three.
      messages.unshift({ role: 'patient', text: summary });
    }
    return {
      sessionId: this.cfg.sessionId,
      messages,
      features: { ...features },
      levelFloor: this.state.levelFloor,
    };
  }

  private conclude(parts: {
    level: UrgencyLevel;
    rationale: string;
    specialtyHint: string | null;
    layerUsed: LayerUsed;
    redFlagHit: string | null;
    usedStub: boolean;
    llmMode: LlmMode;
  }): TriageResult {
    const result: TriageResult = {
      sessionId: this.cfg.sessionId,
      level: parts.level,
      rationale: parts.rationale,
      specialtyHint: parts.specialtyHint,
      layerUsed: parts.layerUsed,
      redFlagHit: parts.redFlagHit,
      usedStub: parts.usedStub,
      llmMode: parts.llmMode,
      transcript: this.state.messages.map((m) => ({ ...m })),
    };
    this.state.concluded = true;
    this.state.result = result;
    return result;
  }

  private snapshot(): OrchestratorState {
    return {
      messages: this.state.messages.map((m) => ({ ...m })),
      features: { ...this.state.features },
      levelFloor: this.state.levelFloor,
      questionsAsked: this.state.questionsAsked,
      concluded: this.state.concluded,
      result: this.state.result,
    };
  }

  private restore(snap: OrchestratorState): void {
    this.state.messages = snap.messages;
    this.state.features = snap.features;
    this.state.levelFloor = snap.levelFloor;
    this.state.questionsAsked = snap.questionsAsked;
    this.state.concluded = snap.concluded;
    this.state.result = snap.result;
  }
}
