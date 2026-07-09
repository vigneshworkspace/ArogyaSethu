"""L2 tree adapter (frozen §9.2 contract) + manifest loading + feature
extraction.

``extract_features`` mirrors app/src/triage/features.ts::extractFeatures
(Task 4) exactly — same synonym pass, same naive negation guard, same
numeric-answer parsing (digits + spelled-out one-ten), same truncation
constant — so the two orchestrators behave identically on the shared parity
vectors.
"""

import json
import os
import re
from pathlib import Path
from typing import Protocol, TypedDict

# Mirrors app/src/triage/constants.ts::MAX_UTTERANCE_CHARS. L1 (redflags.py)
# already ran on the full untruncated text before this module ever sees the
# utterance; this cap only bounds feature extraction / L3 token budget.
MAX_UTTERANCE_CHARS = 1000

DEFAULT_MANIFEST_PATH = Path(__file__).parent.parent / "rules" / "triage-tree.stub-manifest.v1.json"


# --------------------------------------------------------------------------
# §9.1 manifest shape
# --------------------------------------------------------------------------


class ManifestInput(TypedDict):
    featureOrder: list[str]
    encodings: dict[str, str]


class TreeManifest(TypedDict, total=False):
    slot: str
    name: str
    version: str
    files: list
    minRamMb: int
    input: ManifestInput
    labels: dict
    questionText: dict[str, str]
    synonyms: dict[str, list[str]]


def load_manifest(path: str | Path = DEFAULT_MANIFEST_PATH) -> TreeManifest:
    """Load and shape-validate the tree manifest (the §9.1 fields that
    feature extraction / question lookup actually consume).

    Raises ``ValueError`` on malformed content. Job 5's model manager passes
    real manifests through this identical function — extraction code just
    reads whatever manifest is loaded, no code change needed when the stub is
    replaced.
    """
    with open(path, "r", encoding="utf-8") as fh:
        data = json.load(fh)

    if not isinstance(data, dict):
        raise ValueError(f"tree manifest must be a JSON object ({path})")

    input_section = data.get("input")
    if not isinstance(input_section, dict):
        raise ValueError(f"tree manifest missing 'input' object ({path})")

    feature_order = input_section.get("featureOrder")
    if not isinstance(feature_order, list) or not all(isinstance(f, str) for f in feature_order):
        raise ValueError(f"tree manifest 'input.featureOrder' must be a list of strings ({path})")

    encodings = input_section.get("encodings")
    if not isinstance(encodings, dict):
        raise ValueError(f"tree manifest 'input.encodings' must be an object ({path})")

    if not isinstance(data.get("questionText", {}), dict):
        raise ValueError(f"tree manifest 'questionText' must be an object ({path})")

    if not isinstance(data.get("synonyms", {}), dict):
        raise ValueError(f"tree manifest 'synonyms' must be an object ({path})")

    return data


# --------------------------------------------------------------------------
# §9.2 frozen adapter contract
# --------------------------------------------------------------------------


class TreePrediction(TypedDict):
    level_probs: dict[str, float]
    follow_up_feature: str | None


class TreeAdapter(Protocol):
    is_stub: bool
    version: str

    def predict(self, features: dict) -> TreePrediction: ...


class StubTreeAdapter:
    """§9.2/§13 stub behavior: confidence 0 on every prediction, so the
    orchestrator always falls through to L3. A stub never moves the level
    floor and can never be mistaken for a real result (usedStub=True on any
    conclusion it contributes to)."""

    is_stub: bool = True
    version: str = "0.0.0-stub"

    def predict(self, features: dict) -> TreePrediction:
        return {
            "level_probs": {"RED": 0.0, "YELLOW": 0.0, "GREEN": 0.0, "BLUE": 0.0},
            "follow_up_feature": None,
        }


class OnnxTreeAdapter:
    """Routing target for the real onnxruntime-backed tree (§9.2).

    The real artifact + manifest-driven feature-vector construction and
    output decoding are wired in Job 5/6 alongside the trained model and
    model manager. Task 8 only owns the create_tree_adapter() routing
    decision so callers never need to change when the real adapter lands.
    TREE_MODEL_PATH is unset by default (§13), so in this job this class is
    never constructed, and ``predict`` deliberately fails loudly rather than
    guessing an undocumented model input/output contract.
    """

    is_stub: bool = False

    def __init__(self, model_path: str) -> None:
        self.version = f"onnx:{Path(model_path).name}"
        self._model_path = model_path

    def predict(self, features: dict) -> TreePrediction:
        raise NotImplementedError(
            "ONNX tree inference is wired in Job 5/6; unset TREE_MODEL_PATH "
            "to use StubTreeAdapter."
        )


def create_tree_adapter() -> TreeAdapter:
    """Factory (§9.2/§13): TREE_MODEL_PATH set and pointing at an existing
    file -> ONNX-backed adapter (Job 5/6); unset (the default) ->
    StubTreeAdapter."""
    model_path = os.environ.get("TREE_MODEL_PATH")
    if model_path and Path(model_path).is_file():
        return OnnxTreeAdapter(model_path)
    return StubTreeAdapter()


# --------------------------------------------------------------------------
# Feature extraction (mirrors app/src/triage/features.ts, Task 4, exactly)
# --------------------------------------------------------------------------

_NEGATION_WORDS = {"no", "not", "don't", "without"}

_NUMBER_WORD_VALUES = {
    "one": 1,
    "two": 2,
    "three": 3,
    "four": 4,
    "five": 5,
    "six": 6,
    "seven": 7,
    "eight": 8,
    "nine": 9,
    "ten": 10,
}

# First digit run OR spelled-out one-ten word, whichever occurs first in the
# text. \b around the word alternatives stops "tennis"/"tenant" from
# matching "ten".
_NUMBER_PATTERN = re.compile(
    r"(?P<digit>-?\d+(?:\.\d+)?)|\b(?P<word>one|two|three|four|five|six|seven|eight|nine|ten)\b",
    re.IGNORECASE,
)


def _normalize(text: str) -> str:
    """Same normalization as L1 (redflags.py): lowercase + curly apostrophe fold."""
    return text.lower().replace("’", "'")


def _is_negated(normalized_text: str, match_start: int) -> bool:
    """Naive negation guard: do any of the (up to) 3 words immediately
    preceding the match equal no/not/don't/without? A hit skips the match
    entirely — it never sets the feature to False, since absence of evidence
    is not evidence of absence; anything unmapped is left to L3 (§8.2)."""
    preceding_words = normalized_text[:match_start].split()
    return any(word in _NEGATION_WORDS for word in preceding_words[-3:])


def _parse_first_number(text: str) -> float | int | None:
    """Parse the first number in text: a digit run (``-?\\d+(\\.\\d+)?``) or a
    spelled-out English one-ten word, whichever appears first. None if
    neither is present."""
    match = _NUMBER_PATTERN.search(text)
    if not match:
        return None
    digit = match.group("digit")
    if digit is not None:
        return float(digit) if "." in digit else int(digit)
    return _NUMBER_WORD_VALUES[match.group("word").lower()]


def extract_features(
    utterance: str,
    manifest: TreeManifest,
    pending_feature: str | None,
) -> dict[str, bool | int | float]:
    """Map an utterance onto the manifest's declared feature keys.

    Returns ONLY newly-extracted keys — the orchestrator merges the result
    into accumulated state and never deletes existing keys (answers
    accumulate, §8.1).

    Synonym pass (§8.2 step 2): for each bool-encoded feature, a lowercase
    substring match against one of its manifest synonyms sets it to True,
    unless the 3 words immediately preceding the match are a negation (naive
    negation guard — see ``_is_negated``).

    Numeric direct-answer pass: when ``pending_feature`` is set (the feature
    key of the question the orchestrator just asked) and its encoding is
    "number", the first number in the utterance is parsed and assigned to
    it. No number found -> left unset; the raw text still reaches L3 via
    history.

    Both passes run on the utterance truncated to MAX_UTTERANCE_CHARS — L1
    already scanned the full text for red flags before this ever runs.
    """
    truncated = utterance[:MAX_UTTERANCE_CHARS]
    normalized = _normalize(truncated)
    encodings = manifest.get("input", {}).get("encodings", {})
    synonyms = manifest.get("synonyms", {})

    new_features: dict[str, bool | int | float] = {}

    for feature_key, phrases in synonyms.items():
        if encodings.get(feature_key) != "bool":
            # The synonym pass only ever sets bool-encoded features; a
            # manifest pairing synonyms with a non-bool feature is outside
            # this pass's contract and is left to L3.
            continue
        for phrase in phrases:
            phrase_normalized = str(phrase).lower()
            if not phrase_normalized:
                continue
            match_index = normalized.find(phrase_normalized)
            if match_index == -1:
                continue
            if _is_negated(normalized, match_index):
                continue
            new_features[feature_key] = True
            break

    if pending_feature is not None and encodings.get(pending_feature) == "number":
        parsed = _parse_first_number(normalized)
        if parsed is not None:
            new_features[pending_feature] = parsed

    return new_features
