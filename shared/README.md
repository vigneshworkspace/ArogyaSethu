# `shared/`

Cross-language fixtures consumed by BOTH the TypeScript triage orchestrator
(`app/src/triage/`, tested by `app/src/triage/__tests__/parity.test.ts`) and the
Python triage orchestrator (`gateway/triage/`, tested by
`gateway/tests/test_parity.py`). Anything in this directory is a parity contract:
if you change it, both test suites must go green again with no per-language
special-casing.

## `triage-vectors.v1.json`

One shared set of turn-by-turn scenarios that both orchestrators replay through
injected fakes. The point of this file is to make behavioral drift between the
TS and Python implementations of the §8.2 turn algorithm fail a test on at
least one side — neither runner is the "reference"; the vectors are.

### Top-level shape

```jsonc
{
  "version": 1,        // bump this if the SCHEMA below changes incompatibly;
                        // both runners must be updated together in that PR
  "vectors": [ /* Vector[] */ ]
}
```

### `Vector`

```jsonc
{
  "id": "l1-chest-pain-radiating",   // unique, kebab-case, stable (used in test names)
  "description": "human-readable summary of what this vector proves",
  "turns": [ /* Turn[] */ ]          // played in order against ONE fresh orchestrator instance
}
```

Each vector gets a **fresh** orchestrator (fresh `TriageState`: `levelFloor:
null`, `questionsAsked: 0`, `status: 'active'`, empty `messages`/`features`).
Multi-turn vectors exist specifically to exercise state that carries over
between turns (the level floor, the question counter) — see
`floor-never-lowered` and `five-question-cap`.

### `Turn`

```jsonc
{
  "utterance": "patient text for this turn (raw, untrimmed, as the user typed it)",
  "mocks": {
    "l2": {                                    // OPTIONAL
      "levelProbs": {"RED": 0, "YELLOW": 0, "GREEN": 0, "BLUE": 0},
      "followUpFeature": "duration_days",      // string | null
      "isStub": false
    },
    "l3Raw": ["<raw string, 1st attempt>", "<raw string, retry>"]   // OPTIONAL
  },
  "expect": { /* Expect, see below */ }
}
```

`mocks` is always present on a turn (possibly `{}`), but its two keys are each
independently optional:

- **`mocks.l2` absent** means "use the stub tree this turn": `isStub: true`,
  `levelProbs` all zero, `followUpFeature: null`. Confidence is 0, so the stub
  always falls through to L3 and never proposes a level (a stub can never move
  the floor — see `l2-concludes-high-confidence` vs. the vectors with no `l2`
  key at all).
- **`mocks.l2` present** configures the fake `TreeAdapter` for exactly this
  turn. The orchestrator derives `level = argmax(levelProbs)` (ties broken
  toward the more urgent level: RED > YELLOW > GREEN > BLUE) and
  `confidence = max(levelProbs values)` itself — the mock only supplies the
  raw probabilities, never the derived level/confidence.
- **`mocks.l3Raw` absent** means L3 must NOT be called this turn. The fake
  raw-string L3 engine must throw loudly if the orchestrator asks it for a
  string anyway — this is both how `l2-concludes-high-confidence` proves "the
  L3 fake was NOT called" and how the drift detector in the edge-cases section
  works.
- **`mocks.l3Raw` present** is a queue consumed strictly in order: index 0 is
  the first attempt, index 1 (if the orchestrator retries after a JSON parse
  failure) is the retry. A well-behaved fake throws loudly if the orchestrator
  asks for a third string (over-consumption = a real behavioral bug, not
  something to silently tolerate) — this is the "drift detector" the task
  brief calls out.

### `Expect`

```jsonc
{
  "action": "conclude" | "ask" | "noop",
  "level": "RED" | "YELLOW" | "GREEN" | "BLUE",   // present ONLY when action == "conclude"
  "layerUsed": "L1" | "L2" | "L3" | "fallback",   // present ONLY when action == "conclude"
  "redFlagHit": "<rule id>" | null,               // ALWAYS present
  "questionContains": "<substring>",              // present ONLY when action == "ask"
  "levelFloorAfter": "RED"|"YELLOW"|"GREEN"|"BLUE"|null,  // ALWAYS present
  "questionsAskedAfter": 0                        // ALWAYS present
}
```

Field presence is meaningful, not incidental:

- `action`, `redFlagHit`, `levelFloorAfter`, `questionsAskedAfter` are set on
  **every** turn's `expect`, regardless of action.
- `level` and `layerUsed` appear **only** when `action == "conclude"`.
- `questionContains` appears **only** when `action == "ask"`. It is a
  substring check against the assistant-facing question text (the manifest's
  `questionText[featureKey]` for an L2-driven question, or the LLM's own
  `followUpQuestion` string for an L3-driven question) — not an equality
  check, so vectors can pin just the interesting fragment.
- On `"noop"`, none of `level` / `layerUsed` / `questionContains` are present.

**Runner contract:** a runner should assert every key that IS present in a
turn's `expect` object, and should treat an `expect` key it does not recognize
as a hard failure (schema drift must never silently pass — see Task 7/11).
Do not infer missing keys (e.g. don't assume `level` is `null` when absent on
an `"ask"` turn); their absence means "not applicable to this action", not
"expected to be null/empty".

### Coverage requirement

Every rule id in `redflags.v1.yaml` must appear as the `redFlagHit` value of
at least one turn somewhere in this file. Both parity runners assert this
coverage as a set-equality check (vector `redFlagHit` values vs. rule ids
loaded from the YAML), so adding a 9th rule to the YAML without adding a
vector for it fails CI on both sides. Current rule ids (v1):

`chest-pain-radiating`, `breathing-difficulty`, `stroke-signs`,
`severe-bleeding`, `unresponsive`, `suicidal`, `anaphylaxis`, `seizure-now`.

### Design notes / resolved ambiguities

- **`chest-pain-radiating` needs two phrases, not one.** That rule alone has a
  `with_any` clause, so its vector's utterance must contain both an `any`
  phrase ("chest pain") and a `with_any` phrase ("crushing", "spreading",
  "arm", ...) — see `l1-chest-pain-radiating`. `l1-with-any-not-satisfied` is
  the negative case: an `any` phrase with no `with_any` phrase must NOT fire.
- **`empty-utterance` is one vector with two turns**, not two vectors: an
  entirely empty string (`""`) followed by a whitespace-only string (`"   "`).
  Both must guard to `noop` with the state completely unchanged
  (`levelFloorAfter`/`questionsAskedAfter` identical to the pre-turn state).
  Modeling it as two turns of one vector (rather than two separate
  single-turn vectors) additionally proves that a `noop` turn doesn't corrupt
  state for whatever comes after it, which two independent vectors wouldn't
  demonstrate.
- **Does a "fallback" conclusion (JSON parse failed twice) raise
  `levelFloor`?** The PRD's turn algorithm explicitly says only that a
  *successful* L3 parse raises the floor (§8.2 step 5, "whenever any layer
  proposes a level"); it does not separately spell out the fallback case. This
  vector file resolves the ambiguity as: **yes** — a fallback conclusion's
  level (`max('YELLOW', levelFloor)`) also becomes the new `levelFloorAfter`.
  Rationale: every other conclusion path (L1's explicit `levelFloor='RED'`,
  L2's unconditional floor-proposal step that runs before its
  conclude/ask/fall-through branch, L3's explicit
  `levelFloor = maxLevel(levelFloor, parsed.level)` on success) already
  guarantees `levelFloor >= the level just concluded`. Treating fallback the
  same way keeps "the floor is always >= every level any layer has ever
  produced, including fallback's own degraded default" true uniformly across
  all four conclusion paths (L1/L2/L3/fallback), which is the simplest
  invariant for two independent implementations to agree on byte-for-byte.
  See `json-fallback-yellow` (floor starts `null`, ends `YELLOW`) — this is
  the one vector where the two possible interpretations actually diverge;
  `json-fallback-respects-floor` starts from an already-`YELLOW` floor so
  both interpretations happen to agree there. **Flagged for the Task 6 (TS)
  and Task 9 (Python) implementers to confirm** — if you disagree, this is a
  one-line change to `json-fallback-yellow`'s `levelFloorAfter`, not a
  redesign.
- **File is pure ASCII.** `hindi-no-rule-match`'s utterance is Devanagari text,
  stored `\uXXXX`-escaped rather than as raw UTF-8 bytes. This is deliberate:
  a bare `open("shared/triage-vectors.v1.json")` on a non-UTF-8-locale Python
  (e.g. Windows with a cp1252 default) fails to decode raw UTF-8 in this file
  otherwise. `\uXXXX` escapes are still fully valid JSON and decode back to
  the correct Unicode string in both `JSON.parse` and `json.load` regardless
  of the reader's default encoding — so please keep regenerating with
  `ensure_ascii=True` (or equivalent) if you add more non-ASCII vectors rather
  than switching back to raw UTF-8.

### Regenerating / validating

There's no build step — the file is committed, hand-authored JSON (no
comments; this README is the annotated version). To sanity-check it after an
edit:

```bash
python -c "import json; d=json.load(open('shared/triage-vectors.v1.json')); print(len(d['vectors']))"
```

Structural/behavioral correctness (every `expect` field, rule coverage, fake
over-consumption) is verified by the real test runners, not by this file
alone: `app/src/triage/__tests__/parity.test.ts` (Task 7) and
`gateway/tests/test_parity.py` (Task 11).
