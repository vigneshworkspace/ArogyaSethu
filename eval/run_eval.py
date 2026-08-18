#!/usr/bin/env python3
"""Vignette evaluation harness for the triage brain (PRD §16).

Feeds each vignette in a CSV dataset to the AI Gateway as the opening patient
utterance on ``POST /v1/chat/stream`` (§12), answers any clarifying question
with a scripted reply, records the concluded urgency level (§8.5), and writes
``docs/eval/REPORT.md`` plus a per-vignette results CSV.

Usage::

    python run_eval.py --dataset datasets/sample-vignettes.csv --runs 3 \
                       --target http://localhost:8001

Design notes that matter:

* **Under-triage is the headline.** Agreement % hides the only failure mode
  that can kill someone: calling an emergency routine. Every report leads with
  the under-triage rate, and the confusion matrix marks under-triage cells.
* **Fail loudly, never silently drop a row.** A vignette skipped because its
  label was not in the mapping file inflates every rate in the report. The
  loader collects *all* unmapped labels and raises with the offending row ids.
* **Errors are counted, not swallowed.** A vignette whose HTTP call failed is
  excluded from the rates but reported as an explicit error count.
* **Stub results are flagged loudly.** ``usedStub`` (§8.5, §17.4) means a
  placeholder produced the answer; a stubbed run is a plumbing check, not a
  model score, and the report says so at the top.

The wire format is camelCase (matching ``gateway/triage/schemas.py`` and
``app/src/triage/types.ts``); the CSV/Markdown artifacts this script writes are
snake_case, because they are reports rather than API payloads.
"""

from __future__ import annotations

import argparse
import csv
import json
import sys
import time
import uuid
from collections import Counter
from collections.abc import Iterable, Iterator, Sequence
from dataclasses import dataclass, field
from datetime import datetime, timezone
from pathlib import Path
from typing import Literal

import httpx

# --------------------------------------------------------------------------
# Urgency levels (§6). RED > YELLOW > GREEN > BLUE for safety comparisons.
# --------------------------------------------------------------------------

Level = Literal["RED", "YELLOW", "GREEN", "BLUE"]

LEVEL_ORDER: dict[str, int] = {"BLUE": 0, "GREEN": 1, "YELLOW": 2, "RED": 3}

# Display order for tables: most urgent first, so the eye lands on RED.
LEVELS: tuple[Level, ...] = ("RED", "YELLOW", "GREEN", "BLUE")

# §8.5 layerUsed values, plus "unknown" for a gateway that omitted the field.
LAYERS: tuple[str, ...] = ("L1", "L2", "L3", "fallback")
UNKNOWN_LAYER = "unknown"

# Scripted follow-up policy (§16): dataset-provided answer if the CSV has one,
# otherwise "no".
DEFAULT_FOLLOW_UP_ANSWER = "no"

# §8.2 caps the assistant at 5 questions. One extra turn of headroom catches a
# gateway that loops instead of concluding, without hanging the harness.
DEFAULT_MAX_FOLLOW_UPS = 6

REQUIRED_COLUMNS = ("id", "vignette_text", "expected_level")
FOLLOW_UP_COLUMN = "follow_up_answers"
FOLLOW_UP_SEPARATOR = "|"


# --------------------------------------------------------------------------
# Dataset loading + label mapping
# --------------------------------------------------------------------------


class DatasetError(ValueError):
    """Any dataset/mapping problem that must stop the run before it starts."""


class UnmappedLabelError(DatasetError):
    """A dataset label has no entry in the mapping file.

    Deliberately fatal. Skipping the row would quietly shrink the denominator
    and make the accuracy numbers look better than they are.
    """


@dataclass(frozen=True)
class LabelMapping:
    """Maps a dataset's own urgency labels onto the four-colour scheme (§6).

    Real vignette corpora use 3-level (emergent/urgent/non-urgent) or 5-level
    (ESI 1-5) schemes, so the mapping lives in a JSON file committed next to
    the dataset rather than being hard-coded here.

    Lookup is case- and whitespace-insensitive by default; set
    ``"caseSensitive": true`` in the file for datasets whose labels differ only
    by case.
    """

    path: Path
    entries: dict[str, Level]
    case_sensitive: bool = False
    description: str = ""

    def _key(self, label: str) -> str:
        stripped = label.strip()
        return stripped if self.case_sensitive else stripped.lower()

    def resolve(self, label: str, *, row_id: str = "") -> Level:
        """Return the four-colour level for ``label``, or raise."""
        key = self._key(label)
        if key not in self.entries:
            where = f" (row id {row_id!r})" if row_id else ""
            raise UnmappedLabelError(
                f"label {label!r}{where} is not in the mapping file {self.path}. "
                f"Known labels: {sorted(self.entries)}. "
                "Add it to the mapping file — the harness refuses to drop the row, "
                "because a silently skipped vignette inflates the score."
            )
        return self.entries[key]


def load_mapping(path: str | Path) -> LabelMapping:
    """Load and validate a mapping JSON file.

    Shape::

        {"version": 1, "description": "...", "caseSensitive": false,
         "mapping": {"<dataset label>": "RED|YELLOW|GREEN|BLUE", ...}}
    """
    path = Path(path)
    try:
        raw = json.loads(path.read_text(encoding="utf-8"))
    except FileNotFoundError as exc:
        raise DatasetError(f"mapping file not found: {path}") from exc
    except json.JSONDecodeError as exc:
        raise DatasetError(f"mapping file is not valid JSON ({path}): {exc}") from exc

    if not isinstance(raw, dict):
        raise DatasetError(f"mapping file must be a JSON object ({path})")

    mapping = raw.get("mapping")
    if not isinstance(mapping, dict) or not mapping:
        raise DatasetError(f"mapping file must contain a non-empty 'mapping' object ({path})")

    case_sensitive = bool(raw.get("caseSensitive", False))
    entries: dict[str, Level] = {}
    for dataset_label, level in mapping.items():
        if not isinstance(dataset_label, str) or not dataset_label.strip():
            raise DatasetError(f"mapping file has a non-string/empty key ({path})")
        if level not in LEVEL_ORDER:
            raise DatasetError(
                f"mapping file maps {dataset_label!r} to {level!r}, which is not one of "
                f"{sorted(LEVEL_ORDER)} ({path})"
            )
        key = dataset_label.strip() if case_sensitive else dataset_label.strip().lower()
        if key in entries and entries[key] != level:
            raise DatasetError(
                f"mapping file maps {dataset_label!r} to two different levels "
                f"({entries[key]} and {level}) — case-insensitive keys collide ({path})"
            )
        entries[key] = level  # type: ignore[assignment]

    return LabelMapping(
        path=path,
        entries=entries,
        case_sensitive=case_sensitive,
        description=str(raw.get("description", "")),
    )


def default_mapping_path(dataset_path: Path) -> Path:
    """Find the mapping file committed next to the dataset (§16).

    Tried in order: ``<stem-without--vignettes>-mapping.json``,
    ``<stem>-mapping.json``, ``mapping.json``. If none exist the caller must
    pass ``--mapping`` explicitly.
    """
    directory = dataset_path.parent
    stem = dataset_path.stem
    base = stem[: -len("-vignettes")] if stem.endswith("-vignettes") else stem
    candidates = [
        directory / f"{base}-mapping.json",
        directory / f"{stem}-mapping.json",
        directory / "mapping.json",
    ]
    for candidate in candidates:
        if candidate.exists():
            return candidate
    raise DatasetError(
        f"no mapping file found next to {dataset_path}. Looked for: "
        f"{[str(c) for c in candidates]}. Pass --mapping explicitly."
    )


@dataclass(frozen=True)
class Vignette:
    """One dataset row, with its label already mapped to the 4-colour scheme."""

    id: str
    text: str
    expected: Level
    raw_label: str
    # Scripted answers to clarifying questions, consumed in order; once
    # exhausted the harness falls back to DEFAULT_FOLLOW_UP_ANSWER.
    scripted_answers: tuple[str, ...] = ()


@dataclass(frozen=True)
class Dataset:
    path: Path
    mapping: LabelMapping
    vignettes: tuple[Vignette, ...]
    # Leading ``#`` lines from the CSV, kept so the report can echo a dataset's
    # own provenance banner (the shipped sample marks itself SYNTHETIC there).
    comments: tuple[str, ...] = ()

    @property
    def is_synthetic(self) -> bool:
        return any("synthetic" in comment.lower() for comment in self.comments)


def load_dataset(
    dataset_path: str | Path,
    mapping: LabelMapping,
    *,
    limit: int | None = None,
) -> Dataset:
    """Load the vignette CSV (``id, vignette_text, expected_level``).

    Lines starting with ``#`` are treated as comments (a plain CSV has no
    comment syntax, but datasets need a provenance banner that survives being
    opened in a spreadsheet).

    Every unmapped label in the file is collected and reported in ONE error
    rather than failing on the first one — fixing a mapping file one label per
    run is miserable.
    """
    dataset_path = Path(dataset_path)
    try:
        text = dataset_path.read_text(encoding="utf-8-sig")
    except FileNotFoundError as exc:
        raise DatasetError(f"dataset not found: {dataset_path}") from exc

    comments = tuple(line.lstrip("#").strip() for line in text.splitlines() if line.startswith("#"))
    body = [line for line in text.splitlines() if not line.startswith("#")]

    reader = csv.DictReader(body)
    if reader.fieldnames is None:
        raise DatasetError(f"dataset is empty: {dataset_path}")

    columns = [(name or "").strip() for name in reader.fieldnames]
    missing = [name for name in REQUIRED_COLUMNS if name not in columns]
    if missing:
        raise DatasetError(
            f"dataset {dataset_path} is missing required column(s) {missing}; "
            f"found {columns}. Schema is exactly: {list(REQUIRED_COLUMNS)} "
            f"(optional extra column: {FOLLOW_UP_COLUMN})."
        )

    vignettes: list[Vignette] = []
    seen_ids: set[str] = set()
    unmapped: list[tuple[str, str]] = []  # (row id, raw label)

    for line_number, row in enumerate(reader, start=2):
        row_id = (row.get("id") or "").strip()
        if not row_id and not any((value or "").strip() for value in row.values()):
            continue  # blank line
        if not row_id:
            raise DatasetError(f"{dataset_path}: row at line ~{line_number} has an empty 'id'")
        if row_id in seen_ids:
            raise DatasetError(f"{dataset_path}: duplicate vignette id {row_id!r}")
        seen_ids.add(row_id)

        vignette_text = (row.get("vignette_text") or "").strip()
        if not vignette_text:
            raise DatasetError(f"{dataset_path}: vignette {row_id!r} has empty 'vignette_text'")

        raw_label = (row.get("expected_level") or "").strip()
        if not raw_label:
            raise DatasetError(f"{dataset_path}: vignette {row_id!r} has empty 'expected_level'")

        try:
            expected = mapping.resolve(raw_label, row_id=row_id)
        except UnmappedLabelError:
            unmapped.append((row_id, raw_label))
            continue

        raw_answers = (row.get(FOLLOW_UP_COLUMN) or "").strip()
        scripted = tuple(
            answer.strip() for answer in raw_answers.split(FOLLOW_UP_SEPARATOR) if answer.strip()
        )

        vignettes.append(
            Vignette(
                id=row_id,
                text=vignette_text,
                expected=expected,
                raw_label=raw_label,
                scripted_answers=scripted,
            )
        )

    if unmapped:
        distinct = sorted({label for _, label in unmapped})
        examples = ", ".join(f"{row_id}={label!r}" for row_id, label in unmapped[:10])
        raise UnmappedLabelError(
            f"{len(unmapped)} row(s) in {dataset_path} carry label(s) with no entry in "
            f"{mapping.path}: {distinct}. Offending rows: {examples}"
            f"{' ...' if len(unmapped) > 10 else ''}. "
            "Add every label to the mapping file and re-run. Rows are never skipped: "
            "a silently dropped vignette inflates the score."
        )

    if not vignettes:
        raise DatasetError(f"dataset {dataset_path} contains no vignette rows")

    if limit is not None:
        vignettes = vignettes[:limit]

    return Dataset(
        path=dataset_path,
        mapping=mapping,
        vignettes=tuple(vignettes),
        comments=comments,
    )


# --------------------------------------------------------------------------
# Gateway client — SSE over POST /v1/chat/stream (§12)
# --------------------------------------------------------------------------


class GatewayError(RuntimeError):
    """The gateway did not produce a usable triage result for one vignette."""


def iter_sse_events(lines: Iterable[str]) -> Iterator[tuple[str, str]]:
    """Minimal SSE parser: yields ``(event_name, data)`` per dispatched block.

    Enough of the spec for our purposes: ``event:``/``data:`` fields, multiple
    ``data:`` lines joined with newlines, ``:`` comment lines ignored, a blank
    line dispatches. Unlike the browser spec we also dispatch a trailing
    unterminated block at EOF, because a server that closes the stream right
    after the final ``result`` event without the blank line is otherwise
    indistinguishable from one that never answered.
    """
    event_name = "message"
    data_lines: list[str] = []

    for raw_line in lines:
        line = raw_line.rstrip("\r\n")

        if line == "":
            if data_lines:
                yield event_name, "\n".join(data_lines)
            event_name = "message"
            data_lines = []
            continue

        if line.startswith(":"):
            continue

        field_name, _, value = line.partition(":")
        if value.startswith(" "):
            value = value[1:]

        if field_name == "event":
            event_name = value
        elif field_name == "data":
            data_lines.append(value)
        # id/retry are irrelevant here.

    if data_lines:
        yield event_name, "\n".join(data_lines)


def classify_result_payload(payload: dict) -> tuple[str | None, dict | None]:
    """Split a ``result`` event payload into ``(follow_up_question, result)``.

    §12: the final event carries "either ``{followUpQuestion}`` or the
    concluded ``TriageResult``". A payload with a non-empty ``followUpQuestion``
    is a question even if it also carries a level (a TriageResult has no such
    field, so that combination means the gateway is still asking).
    """
    question = payload.get("followUpQuestion")
    if isinstance(question, str) and question.strip():
        return question.strip(), None
    if payload.get("level") in LEVEL_ORDER:
        return None, payload
    return None, None


@dataclass
class Attempt:
    """One vignette run through the gateway once."""

    vignette_id: str
    run: int
    expected: Level
    predicted: str | None = None
    layer_used: str | None = None
    red_flag_hit: str | None = None
    # None means the gateway omitted usedStub entirely — reported as "unknown"
    # rather than assumed False, because assuming False would let a stubbed
    # run be quoted as a model score.
    used_stub: bool | None = None
    llm_mode: str | None = None
    questions_asked: int = 0
    latency_ms: int = 0
    session_id: str = ""
    rationale: str = ""
    error: str | None = None

    @property
    def scored(self) -> bool:
        return self.error is None and self.predicted in LEVEL_ORDER

    @property
    def direction(self) -> str:
        """``match`` / ``under`` / ``over`` / ``error``.

        ``under`` = expected MORE urgent than predicted; the safety metric.
        """
        if not self.scored:
            return "error"
        return classify_direction(self.expected, self.predicted)  # type: ignore[arg-type]

    @property
    def layer(self) -> str:
        return self.layer_used or UNKNOWN_LAYER


def classify_direction(expected: Level, predicted: Level) -> str:
    if expected == predicted:
        return "match"
    return "under" if LEVEL_ORDER[expected] > LEVEL_ORDER[predicted] else "over"


class TriageClient:
    """Drives one vignette to a conclusion over ``POST /v1/chat/stream``.

    Stateless per §12: the whole message history is resent every turn, with a
    stable ``sessionId`` for the conversation.
    """

    def __init__(
        self,
        base_url: str,
        *,
        timeout: float = 120.0,
        max_follow_ups: int = DEFAULT_MAX_FOLLOW_UPS,
    ) -> None:
        self.base_url = base_url.rstrip("/")
        self.timeout = timeout
        self.max_follow_ups = max_follow_ups
        self._client = httpx.Client(timeout=timeout)

    def close(self) -> None:
        self._client.close()

    def __enter__(self) -> "TriageClient":
        return self

    def __exit__(self, *exc_info: object) -> None:
        self.close()

    def health(self) -> dict | None:
        """``GET /health`` (§12). Returns None if the gateway is unreachable."""
        try:
            response = self._client.get(f"{self.base_url}/health", timeout=10.0)
            response.raise_for_status()
            return response.json()
        except Exception:  # noqa: BLE001 — a health probe must never abort the run
            return None

    def _post_turn(self, session_id: str, messages: list[dict]) -> dict:
        """One SSE round-trip; returns the payload of the final ``result``."""
        payload = {"sessionId": session_id, "messages": messages, "features": {}}
        result_payload: dict | None = None

        with self._client.stream(
            "POST",
            f"{self.base_url}/v1/chat/stream",
            json=payload,
            headers={"Accept": "text/event-stream"},
        ) as response:
            if response.status_code != 200:
                response.read()
                raise GatewayError(
                    f"HTTP {response.status_code} from /v1/chat/stream: {response.text[:300]}"
                )
            for event_name, data in iter_sse_events(response.iter_lines()):
                if event_name == "token":
                    continue  # assistant text; the harness only needs the level
                if event_name in ("result", "error"):
                    try:
                        parsed = json.loads(data)
                    except json.JSONDecodeError as exc:
                        raise GatewayError(
                            f"event '{event_name}' payload is not JSON: {data[:200]}"
                        ) from exc
                    if event_name == "error":
                        raise GatewayError(f"gateway error event: {parsed}")
                    if isinstance(parsed, dict):
                        result_payload = parsed

        if result_payload is None:
            raise GatewayError("stream ended without a 'result' event")
        return result_payload

    def run_vignette(self, vignette: Vignette, run_index: int) -> Attempt:
        """Feed the vignette, answer clarifying questions, return the verdict."""
        attempt = Attempt(
            vignette_id=vignette.id,
            run=run_index,
            expected=vignette.expected,
            session_id=str(uuid.uuid4()),
        )
        messages: list[dict] = [{"role": "patient", "text": vignette.text}]
        answers_left = list(vignette.scripted_answers)
        started = time.monotonic()

        try:
            for _turn in range(self.max_follow_ups + 1):
                payload = self._post_turn(attempt.session_id, messages)
                question, result = classify_result_payload(payload)

                if result is not None:
                    attempt.predicted = result.get("level")
                    attempt.layer_used = result.get("layerUsed")
                    attempt.red_flag_hit = result.get("redFlagHit")
                    used_stub = result.get("usedStub")
                    attempt.used_stub = bool(used_stub) if used_stub is not None else None
                    attempt.llm_mode = result.get("llmMode")
                    attempt.rationale = str(result.get("rationale") or "")
                    if isinstance(result.get("sessionId"), str) and result["sessionId"]:
                        attempt.session_id = result["sessionId"]
                    break

                if question is None:
                    raise GatewayError(
                        "'result' event carried neither a followUpQuestion nor a valid level: "
                        f"{json.dumps(payload)[:300]}"
                    )

                # Scripted follow-up policy (§16): dataset answer, else "no".
                answer = answers_left.pop(0) if answers_left else DEFAULT_FOLLOW_UP_ANSWER
                messages.append({"role": "assistant", "text": question})
                messages.append({"role": "patient", "text": answer})
                attempt.questions_asked += 1
            else:
                raise GatewayError(
                    f"gateway asked more than {self.max_follow_ups} follow-up questions "
                    "without concluding (§8.2 caps the assistant at 5)"
                )
        except GatewayError as exc:
            attempt.error = str(exc)
        except httpx.HTTPError as exc:
            attempt.error = f"{type(exc).__name__}: {exc}"

        attempt.latency_ms = int((time.monotonic() - started) * 1000)
        return attempt


# --------------------------------------------------------------------------
# Metrics
# --------------------------------------------------------------------------


@dataclass(frozen=True)
class Metrics:
    """Counts + rates over a set of attempts.

    Rates are over SCORED attempts (errors excluded from the denominator but
    reported separately) — an unreachable gateway must not read as good
    triage.
    """

    total: int
    scored: int
    errors: int
    matched: int
    under: int
    over: int
    stub: int
    stub_unknown: int

    @property
    def agreement(self) -> float:
        return self.matched / self.scored if self.scored else 0.0

    @property
    def under_rate(self) -> float:
        return self.under / self.scored if self.scored else 0.0

    @property
    def over_rate(self) -> float:
        return self.over / self.scored if self.scored else 0.0

    @property
    def stub_rate(self) -> float:
        return self.stub / self.scored if self.scored else 0.0


def compute_metrics(attempts: Sequence[Attempt]) -> Metrics:
    scored = [a for a in attempts if a.scored]
    directions = Counter(a.direction for a in scored)
    return Metrics(
        total=len(attempts),
        scored=len(scored),
        errors=sum(1 for a in attempts if not a.scored),
        matched=directions["match"],
        under=directions["under"],
        over=directions["over"],
        stub=sum(1 for a in scored if a.used_stub is True),
        stub_unknown=sum(1 for a in scored if a.used_stub is None),
    )


def confusion_matrix(attempts: Sequence[Attempt]) -> dict[Level, dict[Level, int]]:
    """4x4 counts, rows = expected level, columns = predicted level."""
    matrix: dict[Level, dict[Level, int]] = {
        expected: {predicted: 0 for predicted in LEVELS} for expected in LEVELS
    }
    for attempt in attempts:
        if attempt.scored:
            matrix[attempt.expected][attempt.predicted] += 1  # type: ignore[index]
    return matrix


def modal_level(levels: Sequence[str]) -> str | None:
    """Most frequent level; ties break toward the MORE urgent level.

    Same bias as §8.2's "uncertain conclusion defaults to the more urgent
    candidate" — a coin-flip between YELLOW and RED is reported as RED.
    """
    if not levels:
        return None
    counts = Counter(levels)
    return max(counts, key=lambda level: (counts[level], LEVEL_ORDER.get(level, -1)))


@dataclass(frozen=True)
class VignetteConsistency:
    vignette_id: str
    expected: Level
    runs: int
    scored_runs: int
    modal: str | None
    modal_count: int
    levels: tuple[str, ...]

    @property
    def agreement(self) -> float:
        """Share of this vignette's scored runs that produced the modal level."""
        return self.modal_count / self.scored_runs if self.scored_runs else 0.0

    @property
    def stable(self) -> bool:
        return self.scored_runs > 0 and self.modal_count == self.scored_runs


@dataclass(frozen=True)
class ConsistencyReport:
    per_vignette: tuple[VignetteConsistency, ...]

    @property
    def mean_agreement(self) -> float:
        """Mean per-vignette modal agreement, one vote per vignette."""
        scored = [v for v in self.per_vignette if v.scored_runs]
        if not scored:
            return 0.0
        return sum(v.agreement for v in scored) / len(scored)

    @property
    def stable_count(self) -> int:
        return sum(1 for v in self.per_vignette if v.stable)

    @property
    def unstable(self) -> tuple[VignetteConsistency, ...]:
        return tuple(v for v in self.per_vignette if v.scored_runs and not v.stable)


def compute_consistency(
    attempts: Sequence[Attempt], vignettes: Sequence[Vignette]
) -> ConsistencyReport:
    """Per-vignette modal-answer agreement across ``--runs`` (§16).

    With ``--runs 1`` this is trivially 100% — consistency only means something
    from 2 runs up.
    """
    by_vignette: dict[str, list[Attempt]] = {v.id: [] for v in vignettes}
    for attempt in attempts:
        by_vignette.setdefault(attempt.vignette_id, []).append(attempt)

    rows: list[VignetteConsistency] = []
    for vignette in vignettes:
        group = by_vignette.get(vignette.id, [])
        levels = tuple(a.predicted for a in group if a.scored)  # type: ignore[misc]
        modal = modal_level(levels)
        rows.append(
            VignetteConsistency(
                vignette_id=vignette.id,
                expected=vignette.expected,
                runs=len(group),
                scored_runs=len(levels),
                modal=modal,
                modal_count=sum(1 for level in levels if level == modal),
                levels=levels,
            )
        )
    return ConsistencyReport(per_vignette=tuple(rows))


def split_by_layer(attempts: Sequence[Attempt]) -> dict[str, list[Attempt]]:
    """Group attempts by ``layerUsed`` (§8.5), in canonical layer order.

    Errored attempts have no layer and land in ``unknown`` — visible, never
    dropped.
    """
    groups: dict[str, list[Attempt]] = {}
    for attempt in attempts:
        groups.setdefault(attempt.layer, []).append(attempt)
    ordered_keys = [key for key in LAYERS if key in groups]
    ordered_keys += sorted(key for key in groups if key not in LAYERS)
    return {key: groups[key] for key in ordered_keys}


def consistency_by_layer(
    attempts: Sequence[Attempt], vignettes: Sequence[Vignette]
) -> dict[str, ConsistencyReport]:
    """Consistency grouped by the layer a vignette resolved through.

    A vignette is attributed to a layer only when EVERY scored run used that
    same layer; vignettes that moved between layers across runs are attributed
    to ``mixed``, which is itself a consistency signal worth seeing.
    """
    per_vignette = {row.vignette_id: row for row in compute_consistency(attempts, vignettes).per_vignette}
    layers_seen: dict[str, list[str]] = {}
    for attempt in attempts:
        if attempt.scored:
            layers_seen.setdefault(attempt.vignette_id, []).append(attempt.layer)

    buckets: dict[str, list[VignetteConsistency]] = {}
    for vignette in vignettes:
        seen = layers_seen.get(vignette.id)
        if not seen:
            continue
        bucket = seen[0] if len(set(seen)) == 1 else "mixed"
        buckets.setdefault(bucket, []).append(per_vignette[vignette.id])

    ordered_keys = [key for key in LAYERS if key in buckets]
    ordered_keys += sorted(key for key in buckets if key not in LAYERS)
    return {key: ConsistencyReport(per_vignette=tuple(buckets[key])) for key in ordered_keys}


# --------------------------------------------------------------------------
# Reporting
# --------------------------------------------------------------------------


@dataclass
class RunContext:
    """Everything the report needs to describe how the numbers were produced."""

    dataset: Dataset
    target: str
    runs: int
    started_at: str
    finished_at: str
    duration_s: float
    health: dict | None = None
    note: str = ""
    attempts: list[Attempt] = field(default_factory=list)


def _pct(value: float) -> str:
    return f"{value * 100:.1f}%"


def render_confusion_matrix(matrix: dict[Level, dict[Level, int]]) -> str:
    """Markdown 4x4 table; under-triage cells are marked so they stand out."""
    header = "| expected \\ predicted | " + " | ".join(LEVELS) + " | total |"
    divider = "|---|" + "|".join(["---:"] * (len(LEVELS) + 1)) + "|"
    lines = [header, divider]
    for expected in LEVELS:
        row = matrix[expected]
        cells = []
        for predicted in LEVELS:
            count = row[predicted]
            if count and LEVEL_ORDER[expected] > LEVEL_ORDER[predicted]:
                cells.append(f"**{count} ▼**")  # under-triage
            elif count and LEVEL_ORDER[expected] < LEVEL_ORDER[predicted]:
                cells.append(f"{count} ▲")  # over-triage
            else:
                cells.append(str(count))
        lines.append(f"| **{expected}** | " + " | ".join(cells) + f" | {sum(row.values())} |")
    totals = [str(sum(matrix[e][p] for e in LEVELS)) for p in LEVELS]
    grand = sum(sum(row.values()) for row in matrix.values())
    lines.append("| **total** | " + " | ".join(totals) + f" | {grand} |")
    lines.append("")
    lines.append("`▼` = under-triage (predicted less urgent than expected — the dangerous cells). "
                 "`▲` = over-triage.")
    return "\n".join(lines)


def render_metrics_table(rows: Sequence[tuple[str, Metrics]]) -> str:
    header = (
        "| group | attempts | scored | errors | agreement | **under-triage** | over-triage | stubbed |"
    )
    divider = "|---|---:|---:|---:|---:|---:|---:|---:|"
    lines = [header, divider]
    for label, metrics in rows:
        lines.append(
            f"| {label} | {metrics.total} | {metrics.scored} | {metrics.errors} | "
            f"{_pct(metrics.agreement)} ({metrics.matched}) | "
            f"**{_pct(metrics.under_rate)} ({metrics.under})** | "
            f"{_pct(metrics.over_rate)} ({metrics.over}) | "
            f"{metrics.stub} | "
        )
    return "\n".join(lines)


def render_report(context: RunContext, results_csv_name: str) -> str:
    """Build ``REPORT.md``.

    Layout is deliberate: under-triage is the H1, before the title, before the
    dataset name, before agreement. A reader who only sees the first screen
    should see the safety number.
    """
    attempts = context.attempts
    overall = compute_metrics(attempts)
    matrix = confusion_matrix(attempts)
    consistency = compute_consistency(attempts, context.dataset.vignettes)
    layer_groups = split_by_layer(attempts)
    layer_consistency = consistency_by_layer(attempts, context.dataset.vignettes)

    parts: list[str] = []

    # ---- Headline: under-triage, first and largest -----------------------
    parts.append(f"# UNDER-TRIAGE RATE — {_pct(overall.under_rate)}")
    parts.append("")
    parts.append(
        f"**{overall.under} of {overall.scored} scored attempts were assigned a LESS urgent "
        "level than the dataset expected.**"
    )
    parts.append("")
    parts.append(
        "> Under-triage is the primary safety metric. Calling a heart attack routine is "
        "categorically worse than calling a cold urgent, and a single accuracy figure hides "
        "exactly that. Read this number before any other number in this file."
    )
    parts.append("")

    # ---- Loud provenance warnings ---------------------------------------
    if context.dataset.is_synthetic:
        parts.append(
            "## ⚠️ SYNTHETIC DATASET — THIS IS NOT AN EVALUATION RESULT\n\n"
            f"`{context.dataset.path.name}` is the shipped **plumbing smoke test**: a handful of "
            "hand-written vignettes used to prove the harness talks to the gateway. It is not a "
            "clinical benchmark, was not written or reviewed by clinicians, and its numbers must "
            "never be quoted as accuracy. Supply a real dataset with `--dataset`.\n"
        )
    if overall.stub > 0:
        parts.append(
            f"## ⚠️ {overall.stub} OF {overall.scored} SCORED RESULTS CAME FROM STUBS "
            f"({_pct(overall.stub_rate)})\n\n"
            "These attempts reported `usedStub: true` (§8.5/§17.4) — a placeholder produced the "
            "answer, not a model. **Do not quote a stubbed run as a model score.**\n"
        )
    if overall.stub_unknown > 0:
        parts.append(
            f"## ⚠️ {overall.stub_unknown} result(s) omitted the `usedStub` flag\n\n"
            "The harness records those as *unknown* rather than assuming a real model ran. "
            "Fix the gateway to always emit `usedStub`.\n"
        )
    if overall.errors > 0:
        parts.append(
            f"## ⚠️ {overall.errors} attempt(s) failed outright\n\n"
            "Failed attempts are excluded from the rates above but never dropped silently — see "
            f"the `error` column of `{results_csv_name}`.\n"
        )

    # ---- Run metadata ----------------------------------------------------
    parts.append("## Run")
    parts.append("")
    parts.append(f"- **Dataset:** `{context.dataset.path}` "
                 f"({len(context.dataset.vignettes)} vignettes)")
    parts.append(f"- **Mapping:** `{context.dataset.mapping.path}`")
    parts.append(f"- **Target:** `{context.target}`")
    parts.append(f"- **Runs per vignette:** {context.runs} "
                 f"({len(attempts)} attempts total)")
    parts.append(f"- **Started:** {context.started_at}  •  **Finished:** {context.finished_at}  "
                 f"•  **Duration:** {context.duration_s:.1f}s")
    parts.append(f"- **Per-vignette results:** `{results_csv_name}`")
    if context.health:
        parts.append(f"- **Gateway `/health`:** `{json.dumps(context.health, sort_keys=True)}`")
    else:
        parts.append("- **Gateway `/health`:** unreachable or non-JSON at run time")
    if context.note:
        parts.append(f"- **Note:** {context.note}")
    for comment in context.dataset.comments:
        parts.append(f"- **Dataset banner:** {comment}")
    parts.append("")

    # ---- Headline metrics ------------------------------------------------
    parts.append("## Headline metrics")
    parts.append("")
    parts.append(render_metrics_table([("**overall**", overall)]))
    parts.append("")
    parts.append(
        f"Agreement is exact-level agreement across scored attempts. "
        f"Under-triage + over-triage + agreement = 100% by construction."
    )
    parts.append("")

    # ---- Confusion matrix ------------------------------------------------
    parts.append("## Confusion matrix (all runs pooled)")
    parts.append("")
    parts.append(render_confusion_matrix(matrix))
    parts.append("")

    # ---- Consistency -----------------------------------------------------
    parts.append("## Consistency across runs")
    parts.append("")
    parts.append(
        f"- Mean per-vignette modal agreement: **{_pct(consistency.mean_agreement)}**"
    )
    parts.append(
        f"- Vignettes giving the same level on every run: "
        f"**{consistency.stable_count} / {len(consistency.per_vignette)}**"
    )
    parts.append("")
    if context.runs < 2:
        parts.append("_Only one run per vignette — consistency is trivially 100%. Use `--runs 3`._")
        parts.append("")
    unstable = consistency.unstable
    if unstable:
        parts.append("Vignettes that changed answer between runs:")
        parts.append("")
        parts.append("| vignette | expected | levels seen | modal |")
        parts.append("|---|---|---|---|")
        for row in unstable:
            parts.append(
                f"| `{row.vignette_id}` | {row.expected} | {', '.join(row.levels)} | {row.modal} |"
            )
        parts.append("")

    # ---- Split by layerUsed ---------------------------------------------
    parts.append("## Split by `layerUsed`")
    parts.append("")
    parts.append(
        "L1 is the deterministic red-flag guard (§8.3) and must never under-triage: any non-zero "
        "under-triage count in the L1 row is a safety bug, not a tuning problem."
    )
    parts.append("")
    parts.append(render_metrics_table([(f"`{layer}`", compute_metrics(group))
                                       for layer, group in layer_groups.items()]))
    parts.append("")
    parts.append("### Confusion matrix per layer")
    parts.append("")
    for layer, group in layer_groups.items():
        parts.append(f"#### `{layer}` ({len(group)} attempts)")
        parts.append("")
        parts.append(render_confusion_matrix(confusion_matrix(group)))
        parts.append("")
    parts.append("### Consistency per layer")
    parts.append("")
    parts.append(
        "A vignette counts toward a layer only when every scored run resolved through that same "
        "layer; vignettes that moved between layers are bucketed as `mixed`."
    )
    parts.append("")
    parts.append("| layer | vignettes | mean modal agreement | fully stable |")
    parts.append("|---|---:|---:|---:|")
    for layer, report in layer_consistency.items():
        parts.append(
            f"| `{layer}` | {len(report.per_vignette)} | {_pct(report.mean_agreement)} | "
            f"{report.stable_count} |"
        )
    parts.append("")

    # ---- Under-triage detail --------------------------------------------
    under_attempts = [a for a in attempts if a.direction == "under"]
    parts.append("## Every under-triage case")
    parts.append("")
    if not under_attempts:
        parts.append("_None._")
    else:
        parts.append("| vignette | run | expected | predicted | layer | redFlagHit | stub |")
        parts.append("|---|---:|---|---|---|---|---|")
        for attempt in under_attempts:
            parts.append(
                f"| `{attempt.vignette_id}` | {attempt.run} | {attempt.expected} | "
                f"{attempt.predicted} | {attempt.layer} | {attempt.red_flag_hit or '—'} | "
                f"{'yes' if attempt.used_stub else 'no' if attempt.used_stub is False else '?'} |"
            )
    parts.append("")

    errored = [a for a in attempts if not a.scored]
    if errored:
        parts.append("## Failed attempts")
        parts.append("")
        parts.append("| vignette | run | error |")
        parts.append("|---|---:|---|")
        for attempt in errored:
            message = (attempt.error or "unknown").replace("|", "\\|").replace("\n", " ")
            parts.append(f"| `{attempt.vignette_id}` | {attempt.run} | {message[:300]} |")
        parts.append("")

    parts.append("---")
    parts.append("")
    parts.append(
        "Generated by `eval/run_eval.py` (PRD §16). Guidance, not diagnosis — these numbers "
        "describe a triage assistant, not a clinician."
    )
    parts.append("")
    return "\n".join(parts)


RESULT_CSV_COLUMNS = (
    "vignette_id",
    "run",
    "expected_level",
    "predicted_level",
    "direction",
    "layer_used",
    "red_flag_hit",
    "used_stub",
    "llm_mode",
    "questions_asked",
    "latency_ms",
    "session_id",
    "rationale",
    "error",
)


def write_results_csv(path: Path, attempts: Sequence[Attempt]) -> None:
    """Per-vignette-per-run rows, snake_case (a report artifact, not the wire)."""
    with open(path, "w", encoding="utf-8", newline="") as handle:
        writer = csv.writer(handle)
        writer.writerow(RESULT_CSV_COLUMNS)
        for attempt in attempts:
            writer.writerow(
                [
                    attempt.vignette_id,
                    attempt.run,
                    attempt.expected,
                    attempt.predicted or "",
                    attempt.direction,
                    attempt.layer_used or "",
                    attempt.red_flag_hit or "",
                    "" if attempt.used_stub is None else str(attempt.used_stub).lower(),
                    attempt.llm_mode or "",
                    attempt.questions_asked,
                    attempt.latency_ms,
                    attempt.session_id,
                    attempt.rationale,
                    attempt.error or "",
                ]
            )


def print_headline(context: RunContext) -> None:
    """Console summary — under-triage first and largest, same as the report."""
    metrics = compute_metrics(context.attempts)
    bar = "=" * 66
    print()
    print(bar)
    print(f"   UNDER-TRIAGE RATE   {_pct(metrics.under_rate)}   "
          f"({metrics.under}/{metrics.scored} attempts less urgent than expected)")
    print(bar)
    print(f"   agreement      {_pct(metrics.agreement)}  ({metrics.matched}/{metrics.scored})")
    print(f"   over-triage    {_pct(metrics.over_rate)}  ({metrics.over}/{metrics.scored})")
    consistency = compute_consistency(context.attempts, context.dataset.vignettes)
    print(f"   consistency    {_pct(consistency.mean_agreement)} mean modal agreement over "
          f"{context.runs} run(s)")
    print(f"   errors         {metrics.errors}")
    if metrics.stub:
        print(f"   !! {metrics.stub}/{metrics.scored} results came from STUBS "
              f"({_pct(metrics.stub_rate)}) — not a model score")
    if metrics.stub_unknown:
        print(f"   !! {metrics.stub_unknown} result(s) omitted usedStub — recorded as unknown")
    if context.dataset.is_synthetic:
        print("   !! SYNTHETIC smoke-test dataset — plumbing check, NOT an evaluation result")
    print(bar)
    print()


# --------------------------------------------------------------------------
# CLI
# --------------------------------------------------------------------------


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="run_eval.py",
        description="Vignette evaluation harness for the Arogya Sethu triage brain (PRD §16).",
    )
    parser.add_argument("--dataset", required=True, help="path to the vignette CSV")
    parser.add_argument(
        "--mapping",
        default=None,
        help="path to the label mapping JSON (default: discovered next to the dataset)",
    )
    parser.add_argument("--runs", type=int, default=3, help="runs per vignette (default: 3)")
    parser.add_argument(
        "--target", default="http://localhost:8001", help="gateway base URL (default: %(default)s)"
    )
    parser.add_argument(
        "--out-dir",
        default=None,
        help="report output directory (default: <repo>/docs/eval)",
    )
    parser.add_argument(
        "--timeout", type=float, default=120.0, help="per-request timeout in seconds"
    )
    parser.add_argument(
        "--max-follow-ups",
        type=int,
        default=DEFAULT_MAX_FOLLOW_UPS,
        help="abort a vignette after this many clarifying questions (default: %(default)s)",
    )
    parser.add_argument("--limit", type=int, default=None, help="only run the first N vignettes")
    parser.add_argument("--note", default="", help="free-text note recorded in the report")
    parser.add_argument(
        "--max-under-triage",
        type=float,
        default=None,
        help="exit non-zero if the under-triage rate exceeds this percentage (CI gate)",
    )
    return parser


def main(argv: Sequence[str] | None = None) -> int:
    args = build_parser().parse_args(argv)

    if args.runs < 1:
        print("--runs must be at least 1", file=sys.stderr)
        return 2

    dataset_path = Path(args.dataset).resolve()
    try:
        mapping_path = Path(args.mapping) if args.mapping else default_mapping_path(dataset_path)
        mapping = load_mapping(mapping_path)
        dataset = load_dataset(dataset_path, mapping, limit=args.limit)
    except DatasetError as exc:
        # Loud, non-zero, no partial report: a bad dataset must not silently
        # produce a flattering number.
        print(f"DATASET ERROR: {exc}", file=sys.stderr)
        return 2

    repo_root = Path(__file__).resolve().parent.parent
    out_dir = Path(args.out_dir).resolve() if args.out_dir else repo_root / "docs" / "eval"
    out_dir.mkdir(parents=True, exist_ok=True)

    stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    started = datetime.now(timezone.utc)
    clock = time.monotonic()

    print(f"Running {len(dataset.vignettes)} vignettes x {args.runs} run(s) against {args.target}")
    if dataset.is_synthetic:
        print("!! SYNTHETIC smoke-test dataset — plumbing check, NOT an evaluation result")

    attempts: list[Attempt] = []
    with TriageClient(
        args.target, timeout=args.timeout, max_follow_ups=args.max_follow_ups
    ) as client:
        health = client.health()
        if health is None:
            print(f"!! GET {args.target}/health did not answer — every attempt will likely error")
        for run_index in range(1, args.runs + 1):
            for position, vignette in enumerate(dataset.vignettes, start=1):
                attempt = client.run_vignette(vignette, run_index)
                attempts.append(attempt)
                status = attempt.predicted if attempt.scored else "ERROR"
                marker = {"under": " <-- UNDER-TRIAGE", "error": " <-- FAILED"}.get(
                    attempt.direction, ""
                )
                print(
                    f"  run {run_index}/{args.runs} [{position}/{len(dataset.vignettes)}] "
                    f"{vignette.id}: expected {vignette.expected}, got {status} "
                    f"({attempt.layer}, {attempt.latency_ms}ms){marker}"
                )

    finished = datetime.now(timezone.utc)
    context = RunContext(
        dataset=dataset,
        target=args.target,
        runs=args.runs,
        started_at=started.isoformat(timespec="seconds"),
        finished_at=finished.isoformat(timespec="seconds"),
        duration_s=time.monotonic() - clock,
        health=health,
        note=args.note,
        attempts=attempts,
    )

    results_name = f"results-{stamp}.csv"
    write_results_csv(out_dir / results_name, attempts)
    report = render_report(context, results_name)
    # REPORT.md is the current run; the stamped copy keeps history, because §16
    # requires the pre- and post-MedGemma-swap reports side by side.
    (out_dir / "REPORT.md").write_text(report, encoding="utf-8")
    (out_dir / f"REPORT-{stamp}.md").write_text(report, encoding="utf-8")

    print_headline(context)
    print(f"Wrote {out_dir / 'REPORT.md'}")
    print(f"Wrote {out_dir / f'REPORT-{stamp}.md'}")
    print(f"Wrote {out_dir / results_name}")

    metrics = compute_metrics(attempts)
    if metrics.scored == 0:
        print("No attempt produced a level — the report is empty of results.", file=sys.stderr)
        return 1
    if args.max_under_triage is not None and metrics.under_rate * 100 > args.max_under_triage:
        print(
            f"FAIL: under-triage rate {_pct(metrics.under_rate)} exceeds the "
            f"--max-under-triage gate of {args.max_under_triage:.1f}%",
            file=sys.stderr,
        )
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
