"""Mock ML inference — TODO(user): replace each function body with the real model.

These are the single swap points for the owner's upcoming models (X-ray CNN /
Swin transformer, cough audio classifier, XGBoost risk models). Signatures and
return shapes are stable: the chat tool layer (ai/tools.py) and the REST
endpoints (ai/views.py) call these and nothing else, so dropping in real
inference later touches only this file.

All outputs are deterministic for a given input (no randomness) so demos and
tests are reproducible.
"""
from __future__ import annotations

import hashlib
from typing import Any

_MOCK_NOTE = "Demo result from a mock model — not a medical device output."


def _stable_pct(seed: str, lo: int = 55, hi: int = 97) -> int:
    """Deterministic pseudo-confidence in [lo, hi] derived from the input."""
    digest = hashlib.sha256(seed.encode("utf-8")).digest()
    return lo + digest[0] % (hi - lo + 1)


def analyze_xray(filename: str, size: int) -> dict[str, Any]:
    """TODO(user): swap in the real X-ray CNN / Swin transformer."""
    confidence = _stable_pct(f"xray:{filename}:{size}")
    return {
        "model": "xray-swin-mock",
        "kind": "xray",
        "filename": filename,
        "findings": [
            "Lung fields appear clear (mock)",
            "No focal consolidation detected (mock)",
            "Cardiac silhouette within normal limits (mock)",
        ],
        "impression": "No acute abnormality detected by the demo model.",
        "confidence": confidence,
        "note": _MOCK_NOTE,
    }


def analyze_cough(filename: str, size: int) -> dict[str, Any]:
    """TODO(user): swap in the real cough audio classifier."""
    confidence = _stable_pct(f"cough:{filename}:{size}")
    return {
        "model": "cough-audio-mock",
        "kind": "cough",
        "filename": filename,
        "findings": [
            "Cough pattern: dry, non-productive (mock)",
            "No wheeze signature detected (mock)",
        ],
        "impression": "Sound profile consistent with a mild upper-respiratory irritation (demo).",
        "confidence": confidence,
        "note": _MOCK_NOTE,
    }


# Shown to the user under every mock risk result.
_RISK_DISCLAIMER = (
    "Demo prediction from a mock model. Statistical screening only — "
    "always follow up with a licensed clinician."
)


def predict_risk(disease: str, features: dict[str, float]) -> dict[str, Any]:
    """Score a risk-screener submission.

    Uses the trained per-disease model in `ai/ml/models/<disease>.joblib` when one
    is present (see ai/ml/train.py), and falls back to the deterministic demo
    output below when it is not — so a fresh clone with no trained models still
    runs. Either way the response shape is the same:
    prediction / raw / confidence / risk_level / disclaimer.
    """
    from .ml import predict as ml_predict

    real = ml_predict.predict(disease, features)
    if real is not None:
        return real

    seed = disease + "|" + "|".join(f"{k}={features[k]}" for k in sorted(features))
    confidence = _stable_pct(seed, lo=52, hi=96)
    raw = round(confidence / 100, 4)
    if confidence >= 80:
        level, verdict = "High", "Elevated risk indicators detected"
    elif confidence >= 65:
        level, verdict = "Moderate", "Some risk indicators present"
    else:
        level, verdict = "Low", "No strong risk indicators"
    return {
        "prediction": f"{verdict} for {disease} (demo)",
        "raw": raw,
        "confidence": confidence,
        "risk_level": level,
        "disclaimer": _RISK_DISCLAIMER,
    }
