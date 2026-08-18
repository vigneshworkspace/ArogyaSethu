"""Tabular disease-risk prediction — deterministic heuristic STUB.

This is the single source of truth for the tabular risk screener that backs
`POST /api/predict/<disease>/` (RiskScreener on the frontend). Like
``ai/services.py`` it is transport-agnostic: it knows nothing about HTTP,
Clerk, or who is calling, so the same logic can serve a REST view today and,
say, a batch job or SMS flow later.

Design (D7-style stub, real model is a future drop-in):

  * ``predict_risk(disease, features)`` is the FROZEN public entry point. Its
    signature and return shape are the contract the frontend depends on and
    MUST NOT change when a real ML model replaces the heuristic — a trained
    model simply implements ``_predict_real`` and is switched on via the
    ``USE_REAL_RISK_MODEL`` env flag (default: off -> stub).
  * The stub normalizes each provided numeric/boolean feature to 0..1 using
    sensible clinical thresholds, weight-sums the normalized values into a
    single risk score, maps that to a low/moderate/high band, and reports the
    2-3 highest-contributing inputs as ``top_factors``.
  * It never hard-requires specific feature keys: unknown keys are ignored and
    only the features it recognizes contribute to the score. Keys are matched
    case-/separator-insensitively so ``fastingGlucose``, ``fasting_glucose``
    and ``Fasting Glucose`` all resolve to the same factor.

Return shape (snake_case; the DRF camelCase renderer turns these into
``topFactors`` / ``modelVersion`` on the wire)::

    {
        "disease": "diabetes",
        "risk": 0.72,            # float in [0, 1]
        "level": "high",         # "low" | "moderate" | "high"
        "top_factors": ["Fasting glucose", "BMI"],
        "model_version": "heuristic-stub-v1",
        "stub": True,
    }
"""
from __future__ import annotations

import re
from dataclasses import dataclass
from typing import Any, Mapping

from django.conf import settings

# Diseases the screener accepts. The view validates the URL segment against
# this set, but keep it here too so the module is usable standalone.
SUPPORTED_DISEASES = ("diabetes", "heart", "liver", "kidney", "lungs")

# Bumped whenever the heuristic weights/thresholds change. A real model would
# report its own version (e.g. "xgb-diabetes-2026.03"). Surfaced to the client
# so predictions are traceable to the logic that produced them.
MODEL_VERSION = "heuristic-stub-v1"

# Risk-band thresholds (per the endpoint contract).
_LOW_MAX = 0.34
_MODERATE_MAX = 0.67


@dataclass(frozen=True)
class _Feature:
    """One clinical input the heuristic knows how to score.

    ``low``/``high`` bracket the clinically meaningful range: a value at/below
    ``low`` contributes 0, at/above ``high`` contributes 1, linear in between.
    ``invert=True`` flips that (used for protective markers like hemoglobin,
    where a *low* value is the risky one). Boolean flags use low=0/high=1.
    ``aliases`` are canonicalized accepted spellings; the first entry doubles
    as nothing special — matching is purely by the canonical form.
    """

    label: str
    aliases: tuple[str, ...]
    low: float
    high: float
    weight: float = 1.0
    invert: bool = False

    def contribution(self, value: float) -> float:
        """Normalize ``value`` into [0, 1] for this feature."""
        span = self.high - self.low
        norm = 0.0 if span == 0 else (value - self.low) / span
        norm = min(1.0, max(0.0, norm))
        return 1.0 - norm if self.invert else norm


def _canon(key: str) -> str:
    """Collapse a feature key to a comparison form.

    Lowercases and strips every non-alphanumeric character so that
    ``fastingGlucose``, ``fasting_glucose``, ``Fasting-Glucose`` and
    ``fasting glucose`` all become ``fastingglucose``.
    """
    return re.sub(r"[^a-z0-9]", "", str(key).lower())


# Per-disease feature tables. Thresholds are ordinary adult reference ranges
# (not tuned — this is a stub). Weights bias the score toward the strongest
# clinical signals. All alias tuples are stored pre-canonicalized.
FEATURE_SPECS: dict[str, tuple[_Feature, ...]] = {
    "diabetes": (
        _Feature("Fasting glucose", ("glucose", "fastingglucose", "plasmaglucose"), 70, 200, weight=2.5),
        _Feature("HbA1c", ("hba1c", "a1c"), 4.0, 12.0, weight=2.5),
        _Feature("BMI", ("bmi", "bodymassindex"), 18.5, 40.0, weight=1.5),
        _Feature("Age", ("age",), 20, 80, weight=1.0),
        _Feature("Blood pressure", ("bloodpressure", "diastolicbp", "bp"), 60, 120, weight=1.0),
        _Feature("Insulin", ("insulin",), 15, 300, weight=1.0),
        _Feature("Pregnancies", ("pregnancies",), 0, 12, weight=0.5),
        _Feature("Diabetes pedigree", ("diabetespedigree", "pedigree", "pedigreefunction"), 0.0, 2.5, weight=0.5),
    ),
    "heart": (
        _Feature("Cholesterol", ("cholesterol", "chol", "serumcholesterol"), 150, 350, weight=2.0),
        _Feature("Resting blood pressure", ("bloodpressure", "restingbp", "trestbps", "bp"), 90, 200, weight=1.8),
        _Feature("Age", ("age",), 30, 80, weight=1.5),
        _Feature("ST depression", ("oldpeak", "stdepression"), 0.0, 6.0, weight=1.5),
        _Feature("Max heart rate", ("maxheartrate", "thalach", "maxhr"), 60, 202, weight=1.2, invert=True),
        _Feature("Fasting blood sugar", ("fastingbloodsugar", "fbs"), 0, 1, weight=0.8),
        _Feature("Exercise-induced angina", ("exerciseangina", "exang"), 0, 1, weight=1.0),
    ),
    "liver": (
        _Feature("Total bilirubin", ("totalbilirubin", "bilirubin"), 0.2, 10.0, weight=2.0),
        _Feature("Direct bilirubin", ("directbilirubin",), 0.0, 5.0, weight=1.2),
        _Feature("Alkaline phosphatase", ("alkalinephosphatase", "alkphos"), 40, 300, weight=1.5),
        _Feature("Alanine aminotransferase (ALT)", ("alt", "sgpt", "alaminotransferase"), 7, 200, weight=1.5),
        _Feature("Aspartate aminotransferase (AST)", ("ast", "sgot", "asaminotransferase"), 10, 300, weight=1.5),
        _Feature("Total proteins", ("totalproteins", "proteins"), 5.5, 9.0, weight=0.8, invert=True),
        _Feature("Albumin", ("albumin",), 3.5, 5.5, weight=1.0, invert=True),
        _Feature("Age", ("age",), 20, 80, weight=0.8),
    ),
    "kidney": (
        _Feature("Serum creatinine", ("serumcreatinine", "creatinine"), 0.6, 12.0, weight=2.5),
        _Feature("Blood urea", ("bloodurea", "urea", "bun"), 10, 200, weight=2.0),
        _Feature("Hemoglobin", ("hemoglobin", "haemoglobin", "hgb"), 8.0, 17.0, weight=1.5, invert=True),
        _Feature("Albumin (urine)", ("albumin",), 0, 5, weight=1.5),
        _Feature("Blood pressure", ("bloodpressure", "bp"), 60, 180, weight=1.0),
        _Feature("Random blood glucose", ("bloodglucoserandom", "randomglucose", "glucose"), 70, 400, weight=1.0),
        _Feature("Age", ("age",), 20, 90, weight=0.8),
    ),
    "lungs": (
        _Feature("Smoking", ("smoking", "smokes", "smoker"), 0, 1, weight=2.5),
        _Feature("Pack-years", ("smokingyears", "packyears"), 0, 50, weight=1.5),
        _Feature("Age", ("age",), 30, 85, weight=1.2),
        _Feature("Shortness of breath", ("shortnessofbreath", "shortbreath", "dyspnea"), 0, 1, weight=1.2),
        _Feature("Chest pain", ("chestpain",), 0, 1, weight=1.0),
        _Feature("Coughing", ("coughing", "cough"), 0, 1, weight=1.0),
        _Feature("Wheezing", ("wheezing",), 0, 1, weight=0.8),
        _Feature("Yellow fingers", ("yellowfingers",), 0, 1, weight=0.8),
        _Feature("Chronic disease", ("chronicdisease",), 0, 1, weight=0.8),
        _Feature("Fatigue", ("fatigue",), 0, 1, weight=0.6),
    ),
}


def _coerce_number(value: Any) -> float | None:
    """Best-effort convert a JSON scalar to a float, or None if not numeric.

    Accepts bools (True->1.0, False->0.0), ints/floats, and numeric strings
    (e.g. "126", "1.4"). Anything else (None, dicts, non-numeric text) yields
    None so the feature is simply skipped rather than crashing the request.
    """
    if isinstance(value, bool):
        return 1.0 if value else 0.0
    if isinstance(value, (int, float)):
        return float(value)
    if isinstance(value, str):
        try:
            return float(value.strip())
        except ValueError:
            return None
    return None


def _level_for(risk: float) -> str:
    if risk < _LOW_MAX:
        return "low"
    if risk < _MODERATE_MAX:
        return "moderate"
    return "high"


def _predict_stub(disease: str, features: Mapping[str, Any]) -> dict[str, Any]:
    """Deterministic heuristic predictor (see module docstring)."""
    specs = FEATURE_SPECS[disease]
    # Canonicalize the incoming feature keys once for lookup.
    provided = {_canon(k): v for k, v in features.items()}

    total_weight = 0.0
    weighted_sum = 0.0
    scored: list[tuple[float, str]] = []  # (contribution*weight, label)

    for spec in specs:
        raw = None
        for alias in spec.aliases:
            if alias in provided:
                raw = provided[alias]
                break
        if raw is None:
            continue
        num = _coerce_number(raw)
        if num is None:
            continue
        contribution = spec.contribution(num)
        total_weight += spec.weight
        weighted_sum += spec.weight * contribution
        scored.append((spec.weight * contribution, spec.label))

    risk = round(weighted_sum / total_weight, 4) if total_weight else 0.0

    # Top 2-3 contributing inputs, strongest first; only those that actually
    # push risk up (contribution > 0).
    scored.sort(key=lambda pair: pair[0], reverse=True)
    top_factors = [label for score, label in scored if score > 0][:3]

    return {
        "disease": disease,
        "risk": risk,
        "level": _level_for(risk),
        "top_factors": top_factors,
        "model_version": MODEL_VERSION,
        "stub": True,
    }


def _predict_real(disease: str, features: Mapping[str, Any]) -> dict[str, Any]:
    """Future drop-in for a trained model. Guarded behind USE_REAL_RISK_MODEL.

    Kept as an explicit seam so swapping in real inference is a localized
    change: implement this to load the per-disease model, run inference, and
    return the SAME dict shape as ``_predict_stub`` (with ``"stub": False``).
    """
    raise NotImplementedError(
        "Real risk model not configured; unset USE_REAL_RISK_MODEL to use the stub."
    )


def predict_risk(disease: str, features: Mapping[str, Any]) -> dict[str, Any]:
    """FROZEN entry point — predict tabular disease risk.

    Args:
        disease: one of ``SUPPORTED_DISEASES`` (callers should validate first).
        features: mapping of clinical input name -> numeric/boolean value.
            Keys are matched flexibly; unrecognized keys are ignored.

    Returns:
        A dict with keys ``disease``, ``risk`` (float 0..1), ``level``
        ("low"/"moderate"/"high"), ``top_factors`` (list[str]),
        ``model_version`` (str) and ``stub`` (bool).

    Raises:
        KeyError: if ``disease`` is not in ``SUPPORTED_DISEASES``.
    """
    if disease not in FEATURE_SPECS:
        raise KeyError(disease)
    if getattr(settings, "USE_REAL_RISK_MODEL", False):
        return _predict_real(disease, features)
    return _predict_stub(disease, features)
