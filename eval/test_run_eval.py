"""Unit tests for the vignette evaluation harness (PRD §16).

Run from ``eval/``::

    .venv/Scripts/python -m pytest -q

What is covered, and why each part is worth a test:

* **The label mapper, including its fail-loud path.** The mapper is the only
  component that can make the report *lie* rather than merely be wrong: a row
  whose label is silently dropped shrinks the denominator and inflates every
  rate. So the tests assert not just that a good mapping resolves, but that a
  bad one raises, that the error names the offending rows, and that
  ``load_dataset`` reports *all* unmapped labels at once instead of failing on
  the first.
* **The metric maths, on a hand-computed fixture.** ``FIXTURE`` below is twelve
  attempts whose match/under/over counts are written out by hand in the
  docstring, so the assertions are checked against arithmetic a human did, not
  against whatever the code happens to return.
* **The confusion matrix**, including that under-triage cells are the ones
  marked in the rendered table — the marking is the whole point of printing it.
* **The SSE client loop**, against a real socket server, because the follow-up
  policy ("dataset answer if present, else 'no'") is where a harness quietly
  stops being an evaluation and starts being a monologue.
* **The shipped sample dataset loads against the shipped mapping**, which
  catches the two files drifting apart.
"""

from __future__ import annotations

import json
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import pytest

import run_eval
from run_eval import (
    Attempt,
    DatasetError,
    LabelMapping,
    UnmappedLabelError,
    Vignette,
    classify_direction,
    classify_result_payload,
    compute_consistency,
    compute_metrics,
    confusion_matrix,
    consistency_by_layer,
    default_mapping_path,
    iter_sse_events,
    load_dataset,
    load_mapping,
    modal_level,
    render_confusion_matrix,
    render_metrics_table,
    split_by_layer,
)

EVAL_DIR = Path(__file__).resolve().parent
SAMPLE_CSV = EVAL_DIR / "datasets" / "sample-vignettes.csv"
SAMPLE_MAPPING = EVAL_DIR / "datasets" / "sample-mapping.json"


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------


def write(path: Path, text: str) -> Path:
    path.write_text(text, encoding="utf-8")
    return path


def four_colour_mapping(tmp_path: Path) -> LabelMapping:
    """A pass-through mapping, for dataset tests that are not about mapping."""
    return load_mapping(
        write(
            tmp_path / "m-mapping.json",
            json.dumps({"mapping": {"RED": "RED", "YELLOW": "YELLOW",
                                    "GREEN": "GREEN", "BLUE": "BLUE"}}),
        )
    )


def attempt(
    vignette_id: str,
    expected: str,
    predicted: str | None,
    *,
    run: int = 1,
    layer: str | None = "L3",
    used_stub: bool | None = False,
    error: str | None = None,
) -> Attempt:
    return Attempt(
        vignette_id=vignette_id,
        run=run,
        expected=expected,  # type: ignore[arg-type]
        predicted=predicted,
        layer_used=layer,
        used_stub=used_stub,
        error=error,
    )


# ---------------------------------------------------------------------------
# Label mapping
# ---------------------------------------------------------------------------


class TestLabelMapping:
    def test_resolves_a_five_level_scheme_onto_four_colours(self, tmp_path: Path) -> None:
        mapping = load_mapping(
            write(
                tmp_path / "esi-mapping.json",
                json.dumps({"mapping": {"esi-1": "RED", "esi-3": "YELLOW",
                                        "esi-4": "GREEN", "esi-5": "BLUE"}}),
            )
        )
        assert mapping.resolve("esi-1") == "RED"
        assert mapping.resolve("esi-5") == "BLUE"

    def test_lookup_ignores_case_and_surrounding_whitespace_by_default(
        self, tmp_path: Path
    ) -> None:
        mapping = load_mapping(
            write(tmp_path / "m-mapping.json", json.dumps({"mapping": {"Emergent": "RED"}}))
        )
        assert mapping.resolve("emergent") == "RED"
        assert mapping.resolve("  EMERGENT  ") == "RED"

    def test_case_sensitive_flag_is_honoured(self, tmp_path: Path) -> None:
        mapping = load_mapping(
            write(
                tmp_path / "m-mapping.json",
                json.dumps({"caseSensitive": True, "mapping": {"U": "RED", "u": "BLUE"}}),
            )
        )
        assert mapping.resolve("U") == "RED"
        assert mapping.resolve("u") == "BLUE"

    # -- the fail-loud path -------------------------------------------------

    def test_unmapped_label_raises_and_names_the_row(self, tmp_path: Path) -> None:
        mapping = load_mapping(
            write(tmp_path / "m-mapping.json", json.dumps({"mapping": {"esi-1": "RED"}}))
        )
        with pytest.raises(UnmappedLabelError) as excinfo:
            mapping.resolve("esi-9", row_id="row-42")
        message = str(excinfo.value)
        assert "esi-9" in message
        assert "row-42" in message
        assert "esi-1" in message  # tells the operator what IS known

    def test_load_dataset_aborts_on_an_unmapped_label_and_lists_every_offender(
        self, tmp_path: Path
    ) -> None:
        """The single most important test in this file.

        Dropping the two ``esi-9`` rows would leave 1/1 = 100% coverage of a
        3-row dataset. The harness must refuse instead.
        """
        mapping = load_mapping(
            write(tmp_path / "d-mapping.json", json.dumps({"mapping": {"esi-1": "RED"}}))
        )
        dataset_path = write(
            tmp_path / "d-vignettes.csv",
            "id,vignette_text,expected_level\n"
            "a,chest pain,esi-1\n"
            "b,mild rash,esi-9\n"
            "c,dry cough,triage-level-3\n",
        )
        with pytest.raises(UnmappedLabelError) as excinfo:
            load_dataset(dataset_path, mapping)
        message = str(excinfo.value)
        assert "2 row(s)" in message
        assert "esi-9" in message and "triage-level-3" in message
        assert "b=" in message and "c=" in message

    def test_mapping_to_a_level_outside_the_four_colours_is_rejected(
        self, tmp_path: Path
    ) -> None:
        path = write(tmp_path / "m-mapping.json", json.dumps({"mapping": {"esi-1": "ORANGE"}}))
        with pytest.raises(DatasetError, match="ORANGE"):
            load_mapping(path)

    def test_case_insensitive_keys_that_collide_on_different_levels_are_rejected(
        self, tmp_path: Path
    ) -> None:
        path = write(
            tmp_path / "m-mapping.json", json.dumps({"mapping": {"Urgent": "RED", "urgent": "BLUE"}})
        )
        with pytest.raises(DatasetError, match="two different levels"):
            load_mapping(path)

    def test_missing_and_malformed_mapping_files_are_rejected(self, tmp_path: Path) -> None:
        with pytest.raises(DatasetError, match="not found"):
            load_mapping(tmp_path / "nope.json")
        with pytest.raises(DatasetError, match="not valid JSON"):
            load_mapping(write(tmp_path / "bad.json", "{not json"))
        with pytest.raises(DatasetError, match="non-empty 'mapping'"):
            load_mapping(write(tmp_path / "empty.json", json.dumps({"mapping": {}})))


# ---------------------------------------------------------------------------
# Dataset loading
# ---------------------------------------------------------------------------


class TestDatasetLoading:
    def test_required_columns_are_enforced(self, tmp_path: Path) -> None:
        mapping = four_colour_mapping(tmp_path)
        path = write(tmp_path / "d-vignettes.csv", "id,text,level\na,b,RED\n")
        with pytest.raises(DatasetError, match="missing required column"):
            load_dataset(path, mapping)

    def test_comment_lines_are_stripped_and_flag_a_synthetic_dataset(
        self, tmp_path: Path
    ) -> None:
        mapping = four_colour_mapping(tmp_path)
        path = write(
            tmp_path / "d-vignettes.csv",
            "# SYNTHETIC smoke test, not a benchmark\n"
            "id,vignette_text,expected_level\n"
            "a,chest pain,RED\n",
        )
        dataset = load_dataset(path, mapping)
        assert dataset.is_synthetic is True
        assert len(dataset.vignettes) == 1

    def test_scripted_follow_up_answers_are_split_on_the_pipe(self, tmp_path: Path) -> None:
        mapping = four_colour_mapping(tmp_path)
        path = write(
            tmp_path / "d-vignettes.csv",
            "id,vignette_text,expected_level,follow_up_answers\n"
            "a,fever,GREEN,three days|yes\n"
            "b,rash,BLUE,\n",
        )
        dataset = load_dataset(path, mapping)
        assert dataset.vignettes[0].scripted_answers == ("three days", "yes")
        assert dataset.vignettes[1].scripted_answers == ()

    def test_duplicate_ids_and_empty_fields_are_rejected(self, tmp_path: Path) -> None:
        mapping = four_colour_mapping(tmp_path)
        dupes = write(
            tmp_path / "a-vignettes.csv",
            "id,vignette_text,expected_level\na,x,RED\na,y,BLUE\n",
        )
        with pytest.raises(DatasetError, match="duplicate vignette id"):
            load_dataset(dupes, mapping)

        blank = write(
            tmp_path / "b-vignettes.csv",
            "id,vignette_text,expected_level\na,,RED\n",
        )
        with pytest.raises(DatasetError, match="empty 'vignette_text'"):
            load_dataset(blank, mapping)

    def test_mapping_file_is_discovered_next_to_the_dataset(self, tmp_path: Path) -> None:
        write(tmp_path / "corpus-mapping.json", json.dumps({"mapping": {"RED": "RED"}}))
        dataset_path = tmp_path / "corpus-vignettes.csv"
        assert default_mapping_path(dataset_path) == tmp_path / "corpus-mapping.json"

    def test_missing_mapping_file_next_to_dataset_is_an_error(self, tmp_path: Path) -> None:
        with pytest.raises(DatasetError, match="no mapping file found"):
            default_mapping_path(tmp_path / "corpus-vignettes.csv")

    # -- the shipped sample -------------------------------------------------

    def test_shipped_sample_dataset_loads_against_its_shipped_mapping(self) -> None:
        """Guards against sample CSV / sample mapping drift."""
        dataset = load_dataset(SAMPLE_CSV, load_mapping(SAMPLE_MAPPING))
        assert len(dataset.vignettes) == 25
        assert dataset.is_synthetic is True, "the sample MUST self-identify as synthetic"
        counts = {level: 0 for level in run_eval.LEVELS}
        for vignette in dataset.vignettes:
            counts[vignette.expected] += 1
        assert all(count > 0 for count in counts.values()), f"all four levels needed: {counts}"
        assert counts["RED"] >= 5, "several unambiguous L1 emergencies are required"

    def test_shipped_sample_is_discoverable_without_an_explicit_mapping_argument(self) -> None:
        assert default_mapping_path(SAMPLE_CSV) == SAMPLE_MAPPING


# ---------------------------------------------------------------------------
# Metric maths — hand-computed fixture
# ---------------------------------------------------------------------------


# 12 attempts. Worked out by hand, one line per attempt:
#
#   id   expected  predicted  direction   layer
#   v1   RED       RED        match       L1
#   v2   RED       RED        match       L1
#   v3   RED       YELLOW     UNDER       L3
#   v4   YELLOW    YELLOW     match       L3
#   v5   YELLOW    GREEN      UNDER       L3
#   v6   YELLOW    RED        over        L3
#   v7   GREEN     GREEN      match       L2
#   v8   GREEN     BLUE       UNDER       L2
#   v9   GREEN     RED        over        L3
#   v10  BLUE      BLUE       match       L2
#   v11  BLUE      YELLOW     over        L3
#   v12  BLUE      (error)    error       —
#
# total = 12, scored = 11, errors = 1
# match = 5, under = 3, over = 3   ->  5 + 3 + 3 = 11  ✔
# agreement    = 5/11 = 45.4545...%
# under-triage = 3/11 = 27.2727...%
# over-triage  = 3/11 = 27.2727...%
FIXTURE: list[Attempt] = [
    attempt("v1", "RED", "RED", layer="L1"),
    attempt("v2", "RED", "RED", layer="L1"),
    attempt("v3", "RED", "YELLOW", layer="L3"),
    attempt("v4", "YELLOW", "YELLOW", layer="L3"),
    attempt("v5", "YELLOW", "GREEN", layer="L3"),
    attempt("v6", "YELLOW", "RED", layer="L3"),
    attempt("v7", "GREEN", "GREEN", layer="L2"),
    attempt("v8", "GREEN", "BLUE", layer="L2"),
    attempt("v9", "GREEN", "RED", layer="L3"),
    attempt("v10", "BLUE", "BLUE", layer="L2"),
    attempt("v11", "BLUE", "YELLOW", layer="L3"),
    attempt("v12", "BLUE", None, layer=None, error="ConnectError: refused"),
]


class TestDirection:
    @pytest.mark.parametrize(
        ("expected", "predicted", "direction"),
        [
            ("RED", "RED", "match"),
            ("RED", "BLUE", "under"),      # the categorically dangerous one
            ("RED", "YELLOW", "under"),
            ("BLUE", "RED", "over"),
            ("GREEN", "YELLOW", "over"),
            ("YELLOW", "GREEN", "under"),
        ],
    )
    def test_under_means_expected_more_urgent_than_predicted(
        self, expected: str, predicted: str, direction: str
    ) -> None:
        assert classify_direction(expected, predicted) == direction  # type: ignore[arg-type]

    def test_an_errored_attempt_is_neither_match_under_nor_over(self) -> None:
        assert FIXTURE[-1].direction == "error"
        assert FIXTURE[-1].scored is False


class TestMetrics:
    def test_counts_match_the_hand_computed_fixture(self) -> None:
        metrics = compute_metrics(FIXTURE)
        assert (metrics.total, metrics.scored, metrics.errors) == (12, 11, 1)
        assert (metrics.matched, metrics.under, metrics.over) == (5, 3, 3)

    def test_rates_match_the_hand_computed_fixture(self) -> None:
        metrics = compute_metrics(FIXTURE)
        assert metrics.agreement == pytest.approx(5 / 11)
        assert metrics.under_rate == pytest.approx(3 / 11)
        assert metrics.over_rate == pytest.approx(3 / 11)

    def test_the_three_rates_sum_to_one(self) -> None:
        metrics = compute_metrics(FIXTURE)
        assert metrics.agreement + metrics.under_rate + metrics.over_rate == pytest.approx(1.0)

    def test_errors_are_excluded_from_the_denominator_not_counted_as_agreement(self) -> None:
        """An unreachable gateway must never read as good triage."""
        all_errors = [attempt(f"e{i}", "RED", None, layer=None, error="boom") for i in range(4)]
        metrics = compute_metrics(all_errors)
        assert (metrics.scored, metrics.errors) == (0, 4)
        assert metrics.agreement == 0.0
        assert metrics.under_rate == 0.0

    def test_stub_results_are_counted_and_omitted_flags_are_not_assumed_false(self) -> None:
        attempts = [
            attempt("s1", "RED", "RED", used_stub=True),
            attempt("s2", "RED", "RED", used_stub=True),
            attempt("s3", "RED", "RED", used_stub=False),
            attempt("s4", "RED", "RED", used_stub=None),  # gateway omitted the field
        ]
        metrics = compute_metrics(attempts)
        assert metrics.stub == 2
        assert metrics.stub_unknown == 1
        assert metrics.stub_rate == pytest.approx(2 / 4)


class TestSplitByLayer:
    def test_every_metric_is_reproducible_per_layer(self) -> None:
        groups = split_by_layer(FIXTURE)
        assert list(groups) == ["L1", "L2", "L3", "unknown"]

        l1 = compute_metrics(groups["L1"])
        assert (l1.scored, l1.matched, l1.under, l1.over) == (2, 2, 0, 0)
        assert l1.under_rate == 0.0, "L1 is the deterministic guard; it must not under-triage"

        l2 = compute_metrics(groups["L2"])
        assert (l2.scored, l2.matched, l2.under, l2.over) == (3, 2, 1, 0)

        l3 = compute_metrics(groups["L3"])
        assert (l3.scored, l3.matched, l3.under, l3.over) == (6, 1, 2, 3)

        # errored attempts keep a visible bucket rather than vanishing
        assert compute_metrics(groups["unknown"]).errors == 1

    def test_per_layer_scored_counts_add_back_up_to_the_overall_count(self) -> None:
        groups = split_by_layer(FIXTURE)
        assert sum(compute_metrics(g).scored for g in groups.values()) == compute_metrics(
            FIXTURE
        ).scored


# ---------------------------------------------------------------------------
# Confusion matrix
# ---------------------------------------------------------------------------


class TestConfusionMatrix:
    def test_matrix_matches_the_hand_computed_fixture(self) -> None:
        matrix = confusion_matrix(FIXTURE)
        assert matrix["RED"] == {"RED": 2, "YELLOW": 1, "GREEN": 0, "BLUE": 0}
        assert matrix["YELLOW"] == {"RED": 1, "YELLOW": 1, "GREEN": 1, "BLUE": 0}
        assert matrix["GREEN"] == {"RED": 1, "YELLOW": 0, "GREEN": 1, "BLUE": 1}
        assert matrix["BLUE"] == {"RED": 0, "YELLOW": 1, "GREEN": 0, "BLUE": 0}

    def test_matrix_is_four_by_four_even_when_a_level_never_appears(self) -> None:
        matrix = confusion_matrix([attempt("only", "RED", "RED")])
        assert set(matrix) == set(run_eval.LEVELS)
        assert all(set(row) == set(run_eval.LEVELS) for row in matrix.values())

    def test_matrix_total_equals_the_scored_count(self) -> None:
        matrix = confusion_matrix(FIXTURE)
        assert sum(sum(row.values()) for row in matrix.values()) == compute_metrics(FIXTURE).scored

    def test_diagonal_equals_matched_and_lower_urgency_side_equals_under(self) -> None:
        matrix = confusion_matrix(FIXTURE)
        metrics = compute_metrics(FIXTURE)
        diagonal = sum(matrix[level][level] for level in run_eval.LEVELS)
        under = sum(
            matrix[e][p]
            for e in run_eval.LEVELS
            for p in run_eval.LEVELS
            if run_eval.LEVEL_ORDER[e] > run_eval.LEVEL_ORDER[p]
        )
        assert diagonal == metrics.matched
        assert under == metrics.under

    def test_rendered_table_marks_exactly_the_under_triage_cells(self) -> None:
        rendered = render_confusion_matrix(confusion_matrix(FIXTURE))
        lines = rendered.splitlines()
        red_row = next(line for line in lines if line.startswith("| **RED**"))
        blue_row = next(line for line in lines if line.startswith("| **BLUE**"))
        # RED expected / YELLOW predicted = 1 under-triage -> marked
        assert "**1 ▼**" in red_row
        # BLUE expected / YELLOW predicted = 1 over-triage -> not marked as under
        assert "▼" not in blue_row
        assert "1 ▲" in blue_row
        assert rendered.count("▼") == 3 + 1  # three marked cells + one legend mention

    def test_rendered_table_row_and_header_cell_counts_agree(self) -> None:
        rendered = render_confusion_matrix(confusion_matrix(FIXTURE))
        table = [line for line in rendered.splitlines() if line.startswith("|")]
        widths = {line.count("|") for line in table}
        assert len(widths) == 1, f"ragged markdown table: {widths}"


class TestMetricsTableRendering:
    def test_under_triage_column_is_bold_so_it_reads_first(self) -> None:
        rendered = render_metrics_table([("overall", compute_metrics(FIXTURE))])
        assert "**under-triage**" in rendered
        assert "**27.3% (3)**" in rendered

    def test_table_is_not_ragged(self) -> None:
        rows = [("overall", compute_metrics(FIXTURE))]
        rows += [(layer, compute_metrics(g)) for layer, g in split_by_layer(FIXTURE).items()]
        rendered = render_metrics_table(rows)
        widths = {line.count("|") for line in rendered.splitlines() if line.startswith("|")}
        assert len(widths) == 1, f"ragged markdown table: {widths}"


# ---------------------------------------------------------------------------
# Consistency across runs
# ---------------------------------------------------------------------------


class TestConsistency:
    def test_modal_level_breaks_ties_toward_the_more_urgent_level(self) -> None:
        assert modal_level(["GREEN", "GREEN", "RED"]) == "GREEN"
        assert modal_level(["RED", "YELLOW"]) == "RED"   # tie -> more urgent
        assert modal_level(["BLUE", "GREEN"]) == "GREEN"  # tie -> more urgent
        assert modal_level([]) is None

    def test_per_vignette_modal_agreement_is_hand_checkable(self) -> None:
        vignettes = (
            Vignette(id="stable", text="t", expected="RED", raw_label="RED"),
            Vignette(id="wobbly", text="t", expected="GREEN", raw_label="GREEN"),
        )
        attempts = [
            attempt("stable", "RED", "RED", run=1),
            attempt("stable", "RED", "RED", run=2),
            attempt("stable", "RED", "RED", run=3),
            attempt("wobbly", "GREEN", "GREEN", run=1),
            attempt("wobbly", "GREEN", "GREEN", run=2),
            attempt("wobbly", "GREEN", "YELLOW", run=3),
        ]
        report = compute_consistency(attempts, vignettes)
        rows = {row.vignette_id: row for row in report.per_vignette}
        assert rows["stable"].agreement == pytest.approx(1.0)
        assert rows["stable"].stable is True
        assert rows["wobbly"].modal == "GREEN"
        assert rows["wobbly"].agreement == pytest.approx(2 / 3)
        assert rows["wobbly"].stable is False
        # one vote per vignette, not per attempt: (1.0 + 2/3) / 2
        assert report.mean_agreement == pytest.approx((1.0 + 2 / 3) / 2)
        assert report.stable_count == 1
        assert [row.vignette_id for row in report.unstable] == ["wobbly"]

    def test_a_vignette_that_moves_between_layers_is_bucketed_as_mixed(self) -> None:
        vignettes = (
            Vignette(id="pinned", text="t", expected="RED", raw_label="RED"),
            Vignette(id="drifter", text="t", expected="GREEN", raw_label="GREEN"),
        )
        attempts = [
            attempt("pinned", "RED", "RED", run=1, layer="L1"),
            attempt("pinned", "RED", "RED", run=2, layer="L1"),
            attempt("drifter", "GREEN", "GREEN", run=1, layer="L2"),
            attempt("drifter", "GREEN", "GREEN", run=2, layer="L3"),
        ]
        buckets = consistency_by_layer(attempts, vignettes)
        assert set(buckets) == {"L1", "mixed"}
        assert [row.vignette_id for row in buckets["L1"].per_vignette] == ["pinned"]
        assert [row.vignette_id for row in buckets["mixed"].per_vignette] == ["drifter"]


# ---------------------------------------------------------------------------
# SSE parsing
# ---------------------------------------------------------------------------


class TestSSEParsing:
    def test_parses_named_events_and_ignores_comments(self) -> None:
        stream = [
            ": keep-alive",
            "event: token",
            "data: Hel",
            "",
            "event: token",
            "data: lo",
            "",
            "event: result",
            'data: {"level": "RED"}',
            "",
        ]
        assert list(iter_sse_events(stream)) == [
            ("token", "Hel"),
            ("token", "lo"),
            ("result", '{"level": "RED"}'),
        ]

    def test_multi_line_data_is_joined_and_a_trailing_block_still_dispatches(self) -> None:
        stream = ["event: result", "data: {", 'data: "level": "BLUE"}']
        assert list(iter_sse_events(stream)) == [("result", '{\n"level": "BLUE"}')]

    def test_a_payload_with_a_follow_up_question_is_a_question_not_a_result(self) -> None:
        question, result = classify_result_payload({"followUpQuestion": "For how many days?"})
        assert question == "For how many days?"
        assert result is None

    def test_a_payload_with_a_level_is_a_result(self) -> None:
        question, result = classify_result_payload({"level": "YELLOW", "layerUsed": "L3"})
        assert question is None
        assert result == {"level": "YELLOW", "layerUsed": "L3"}

    def test_a_payload_that_is_neither_is_reported_as_neither(self) -> None:
        assert classify_result_payload({"foo": "bar"}) == (None, None)


# ---------------------------------------------------------------------------
# End-to-end client loop against a real SSE server
# ---------------------------------------------------------------------------


class _FakeGatewayHandler(BaseHTTPRequestHandler):
    """A three-line stand-in for `/v1/chat/stream` (§12).

    Behaviour, chosen to exercise every branch of ``TriageClient``:

    * an utterance containing a red-flag phrase concludes immediately as an
      L1 RED with ``redFlagHit`` — the L1 short-circuit;
    * anything else asks exactly one clarifying question, then concludes,
      echoing the answer it was given so the test can assert the harness
      actually replied with the scripted answer (and "no" when it ran out);
    * ``/health`` answers §12's shape.
    """

    protocol_version = "HTTP/1.1"

    def log_message(self, *args: object) -> None:  # keep pytest output clean
        pass

    def do_GET(self) -> None:  # noqa: N802 — BaseHTTPRequestHandler API
        body = json.dumps({"status": "fake", "slots": {"tree": "stub"}}).encode()
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_POST(self) -> None:  # noqa: N802 — BaseHTTPRequestHandler API
        length = int(self.headers.get("Content-Length", "0"))
        request = json.loads(self.rfile.read(length) or b"{}")
        messages = request["messages"]
        patient_turns = [m for m in messages if m["role"] == "patient"]
        opening = patient_turns[0]["text"].lower()

        if "chest pain" in opening:
            payload = {
                "sessionId": request["sessionId"], "level": "RED",
                "rationale": "red flag", "specialtyHint": None, "layerUsed": "L1",
                "redFlagHit": "chest-pain-radiating", "usedStub": False,
                "llmMode": "none", "transcript": messages, "createdAt": "2026-01-01T00:00:00Z",
            }
        elif len(patient_turns) == 1:
            payload = {"followUpQuestion": "For how many days?"}
        else:
            payload = {
                "sessionId": request["sessionId"], "level": "GREEN",
                # echoed so the test can prove what the harness answered
                "rationale": f"answered:{patient_turns[1]['text']}",
                "specialtyHint": None, "layerUsed": "L3", "redFlagHit": None,
                "usedStub": True, "llmMode": "gemini", "transcript": messages,
                "createdAt": "2026-01-01T00:00:00Z",
            }

        body = (
            "event: token\ndata: thinking\n\n"
            f"event: result\ndata: {json.dumps(payload)}\n\n"
        ).encode()
        self.send_response(200)
        self.send_header("Content-Type", "text/event-stream")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)


@pytest.fixture(scope="module")
def fake_gateway() -> object:
    server = ThreadingHTTPServer(("127.0.0.1", 0), _FakeGatewayHandler)
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    try:
        yield f"http://127.0.0.1:{server.server_address[1]}"
    finally:
        server.shutdown()
        server.server_close()


class TestClientAgainstFakeGateway:
    def test_health_probe_returns_the_gateway_payload(self, fake_gateway: str) -> None:
        with run_eval.TriageClient(fake_gateway) as client:
            assert client.health() == {"status": "fake", "slots": {"tree": "stub"}}

    def test_health_probe_returns_none_rather_than_exploding_when_unreachable(self) -> None:
        with run_eval.TriageClient("http://127.0.0.1:1", timeout=2.0) as client:
            assert client.health() is None

    def test_an_l1_red_flag_vignette_concludes_on_the_first_turn(
        self, fake_gateway: str
    ) -> None:
        vignette = Vignette(
            id="red-01", text="Crushing chest pain into my arm", expected="RED", raw_label="RED"
        )
        with run_eval.TriageClient(fake_gateway) as client:
            result = client.run_vignette(vignette, 1)
        assert result.error is None
        assert (result.predicted, result.layer_used) == ("RED", "L1")
        assert result.red_flag_hit == "chest-pain-radiating"
        assert result.questions_asked == 0
        assert result.direction == "match"
        assert result.used_stub is False

    def test_a_clarifying_question_is_answered_with_the_dataset_answer(
        self, fake_gateway: str
    ) -> None:
        vignette = Vignette(
            id="grn-01", text="dry cough", expected="GREEN", raw_label="GREEN",
            scripted_answers=("three weeks",),
        )
        with run_eval.TriageClient(fake_gateway) as client:
            result = client.run_vignette(vignette, 1)
        assert result.predicted == "GREEN"
        assert result.questions_asked == 1
        assert result.rationale == "answered:three weeks"

    def test_a_clarifying_question_falls_back_to_no_when_the_dataset_has_no_answer(
        self, fake_gateway: str
    ) -> None:
        vignette = Vignette(id="grn-02", text="dry cough", expected="GREEN", raw_label="GREEN")
        with run_eval.TriageClient(fake_gateway) as client:
            result = client.run_vignette(vignette, 1)
        assert result.rationale == "answered:no"
        assert result.used_stub is True, "the fake reports usedStub; the harness must carry it"

    def test_an_unreachable_gateway_records_an_error_instead_of_a_level(self) -> None:
        vignette = Vignette(id="x", text="anything", expected="RED", raw_label="RED")
        with run_eval.TriageClient("http://127.0.0.1:1", timeout=2.0) as client:
            result = client.run_vignette(vignette, 1)
        assert result.predicted is None
        assert result.error
        assert result.scored is False
        assert result.direction == "error"


# ---------------------------------------------------------------------------
# Report assembly (smoke, over the fixture)
# ---------------------------------------------------------------------------


class TestReportRendering:
    def test_report_leads_with_the_under_triage_rate(self, tmp_path: Path) -> None:
        dataset = load_dataset(SAMPLE_CSV, load_mapping(SAMPLE_MAPPING))
        context = run_eval.RunContext(
            dataset=dataset, target="http://localhost:8001", runs=1,
            started_at="2026-01-01T00:00:00+00:00", finished_at="2026-01-01T00:01:00+00:00",
            duration_s=60.0, attempts=FIXTURE,
        )
        report = run_eval.render_report(context, "results.csv")
        assert report.splitlines()[0] == "# UNDER-TRIAGE RATE — 27.3%"
        assert "SYNTHETIC DATASET" in report, "a synthetic dataset must be flagged in the report"
        assert "Split by `layerUsed`" in report
        assert "Confusion matrix" in report

    def test_a_stubbed_run_is_flagged_prominently(self) -> None:
        dataset = load_dataset(SAMPLE_CSV, load_mapping(SAMPLE_MAPPING))
        attempts = [attempt("s1", "RED", "RED", used_stub=True)]
        context = run_eval.RunContext(
            dataset=dataset, target="t", runs=1, started_at="a", finished_at="b",
            duration_s=0.0, attempts=attempts,
        )
        report = run_eval.render_report(context, "results.csv")
        assert "CAME FROM STUBS" in report

    def test_results_csv_has_one_row_per_attempt_plus_a_header(self, tmp_path: Path) -> None:
        path = tmp_path / "results.csv"
        run_eval.write_results_csv(path, FIXTURE)
        lines = path.read_text(encoding="utf-8").strip().splitlines()
        assert len(lines) == len(FIXTURE) + 1
        assert lines[0].startswith("vignette_id,run,expected_level,predicted_level,direction")
