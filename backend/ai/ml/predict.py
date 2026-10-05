"""Serve the trained risk models to /api/ai/predict/<disease>/.

`ai/ml_mocks.predict_risk` calls `predict()` here first and falls back to its
canned demo output when no trained bundle is present — so a fresh clone with no
`models/*.joblib` still runs, exactly like before.

Bundles are produced by `ai/ml/train.py`; each carries its own feature order,
calibration method and decision threshold, so nothing about a specific disease
is hardcoded here.
"""
from __future__ import annotations

import logging
import threading
from pathlib import Path
from typing import Any

logger = logging.getLogger(__name__)

MODELS = Path(__file__).resolve().parent / "models"

_cache: dict[str, dict | None] = {}
_lock = threading.Lock()

_DISCLAIMER = (
    "Statistical screening only, not a diagnosis. This model estimates risk from "
    "population data and cannot see your full clinical picture — always follow up "
    "with a licensed clinician."
)


def load_bundle(disease: str) -> dict | None:
    """Load and memoize one disease bundle. Returns None when unavailable."""
    if disease in _cache:
        return _cache[disease]
    with _lock:
        if disease in _cache:  # another thread won the race
            return _cache[disease]
        path = MODELS / f"{disease}.joblib"
        bundle = None
        if path.exists():
            try:
                import joblib

                bundle = joblib.load(path)
            except Exception as exc:  # noqa: BLE001 — missing sklearn/xgboost, bad pickle
                logger.warning("risk model %s failed to load, using fallback: %s", disease, exc)
        _cache[disease] = bundle
        return bundle


def available() -> list[str]:
    """Disease keys with a loadable trained model."""
    return [p.stem for p in MODELS.glob("*.joblib") if load_bundle(p.stem)]


def _risk_level(probability: float, threshold: float) -> tuple[str, str]:
    """Band the calibrated probability against the model's own referral threshold.

    The threshold is the max-F2 operating point chosen during training, i.e. the
    point at which this model would refer a patient onward. "Moderate" is the
    shoulder below it, where the signal is real but weaker than a referral.
    """
    if probability >= threshold:
        return "High", "Elevated risk indicators detected"
    if probability >= threshold * 0.6:
        return "Moderate", "Some risk indicators present"
    return "Low", "No strong risk indicators"


def predict(disease: str, features: dict[str, float]) -> dict[str, Any] | None:
    """Score one patient. Returns the API response dict, or None if no model.

    Unknown/absent features become NaN rather than an error: the pipeline either
    imputes them (median, fit on training data) or routes them down a missing
    branch, so a partially filled form still scores. A payload with no
    recognized feature at all is rejected — that is a client bug, not a gap.
    """
    bundle = load_bundle(disease)
    if bundle is None:
        return None

    import numpy as np

    names: list[str] = bundle["features"]
    supplied = 0
    row = []
    for name in names:
        value = features.get(name)
        # bool is a subclass of int, so True/False coerce to 1.0/0.0; NaN != NaN.
        if isinstance(value, (int, float)) and value == value:
            row.append(float(value))
            supplied += 1
        else:
            row.append(np.nan)
    if supplied == 0:
        raise ValueError(f"no recognized features for '{disease}'; expected any of {names}")

    probability = float(bundle["pipeline"].predict_proba(np.array([row], dtype=float))[0, 1])
    threshold = float(bundle["threshold"])
    level, verdict = _risk_level(probability, threshold)
    held_out = bundle.get("metrics", {}).get("held_out", {})

    return {
        "prediction": f"{verdict} for {bundle.get('label', disease).lower()}",
        "raw": round(probability, 4),
        "confidence": round(probability * 100, 1),
        "risk_level": level,
        "disclaimer": _DISCLAIMER,
        "model": {
            "name": bundle.get("model"),
            "calibration": bundle.get("calibration"),
            "threshold": round(threshold, 3),
            "trained_rows": bundle.get("trained_rows"),
            "roc_auc": round(held_out["roc_auc"], 3) if "roc_auc" in held_out else None,
            "pr_auc": round(held_out["pr_auc"], 3) if "pr_auc" in held_out else None,
            "source": bundle.get("source"),
            "caveat": bundle.get("caveat"),
        },
        "featuresUsed": supplied,
        "featuresExpected": len(names),
    }
