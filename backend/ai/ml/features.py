"""Derived clinical features, computed inside the model pipeline.

Each function takes the contract feature matrix — the exact keys and order the
frontend sends, see `components/patient/RiskScreener.tsx` — and appends
clinically meaningful combinations of it. They run as the FIRST pipeline step,
so the model still receives exactly the dict the API sends; the derivation
happens behind the estimator, not at the call site.

Why bother when trees can in principle learn interactions: a ratio like AST/ALT
is a single axis-aligned split once computed, but an unbounded staircase of
splits when it is not. With a few hundred training rows there is not enough data
to learn that staircase, so handing the model the ratio directly is worth real
AUC.

**This lives in its own module on purpose.** A fitted pipeline pickles its
FunctionTransformer by qualified name, so these functions must resolve to a
stable import path. Defining them in `train.py` breaks two ways: running that
file as `python -m ai.ml.train` makes them `__main__.derive_*`, which loky
worker processes re-import into a *second* module object and then refuse to
pickle ("not the same object as __main__.derive_heart"); and serving a bundle
would drag the whole training stack (scipy.stats, RandomizedSearchCV) into the
Django process just to unpickle. Keeping them here fixes both.
"""
from __future__ import annotations

from typing import Callable

import numpy as np

NAN = float("nan")


def _safe_div(a: np.ndarray, b: np.ndarray) -> np.ndarray:
    """Elementwise a/b, with division-by-zero and inf collapsed to NaN."""
    with np.errstate(divide="ignore", invalid="ignore"):
        out = np.true_divide(a, b)
    return np.where(np.isfinite(out), out, NAN)


def _flag(values: np.ndarray, threshold: float) -> np.ndarray:
    """Binary indicator that keeps NaN as NaN instead of silently becoming 0."""
    return np.where(np.isnan(values), NAN, (values >= threshold).astype(float))


def derive_liver(X: np.ndarray) -> np.ndarray:
    # NHANES layout: age, gender, total_bilirubin, alkaline_phosphotase, alt,
    # ast, total_proteins, albumin, albumin_and_globulin_ratio. No direct
    # bilirubin — NHANES BIOPRO does not measure it, so the indirect/conjugated
    # derivations from the ILPD era are gone.
    X = np.asarray(X, dtype=float)
    tb = X[:, 2]
    alkphos, alt, ast = X[:, 3], X[:, 4], X[:, 5]
    total_protein, albumin = X[:, 6], X[:, 7]
    return np.column_stack([
        X,
        _safe_div(ast, alt),            # De Ritis ratio — the classic hepatology marker
        total_protein - albumin,        # globulin
        # Enzyme panels are heavily right-skewed (ALT spans 10-2000 U/L); the log
        # is what makes them linearly usable for logistic regression.
        np.log1p(np.clip(alkphos, 0, None)),
        np.log1p(np.clip(alt, 0, None)),
        np.log1p(np.clip(ast, 0, None)),
        np.log1p(np.clip(tb, 0, None)),
    ])


DERIVED_LIVER = [
    "ast_alt_ratio", "globulin",
    "log_alkaline_phosphotase", "log_alt", "log_ast", "log_total_bilirubin",
]


def derive_heart(X: np.ndarray) -> np.ndarray:
    X = np.asarray(X, dtype=float)
    age, trestbps, chol = X[:, 0], X[:, 3], X[:, 4]
    thalach, oldpeak = X[:, 7], X[:, 9]
    return np.column_stack([
        X,
        _safe_div(thalach, 220.0 - age),        # chronotropic index vs age-predicted max
        thalach * trestbps / 1000.0,            # rate-pressure product (myocardial demand)
        _safe_div(chol, age),
        _safe_div(oldpeak, thalach),            # ST depression per unit heart rate
    ])


DERIVED_HEART = ["chronotropic_index", "rate_pressure_product", "chol_per_year", "st_per_hr"]


def derive_diabetes(X: np.ndarray) -> np.ndarray:
    X = np.asarray(X, dtype=float)
    age, bmi = X[:, 1], X[:, 2]
    hypertension, heart_disease, smoking = X[:, 3], X[:, 4], X[:, 5]
    high_chol, physical_activity, general_health = X[:, 6], X[:, 7], X[:, 8]
    return np.column_stack([
        X,
        hypertension + heart_disease + high_chol + smoking,   # comorbidity burden
        bmi * age / 100.0,
        _flag(bmi, 30.0),                                     # clinical obesity cutoff
        general_health * (1.0 - physical_activity),           # sedentary + feeling unwell
    ])


DERIVED_DIABETES = ["comorbidity_count", "bmi_x_age", "obese", "inactive_and_unwell"]


def derive_lungs(X: np.ndarray) -> np.ndarray:
    X = np.asarray(X, dtype=float)
    symptoms = X[:, 2:]                       # 13 binary survey answers
    respiratory = X[:, [9, 11, 12, 14]]       # wheezing, coughing, breathlessness, chest pain
    return np.column_stack([X, symptoms.sum(axis=1), respiratory.sum(axis=1)])


DERIVED_LUNGS = ["symptom_burden", "respiratory_symptom_count"]


# kidney is omitted deliberately: it already separates perfectly on the raw
# panel, so extra columns could only add variance.
DERIVATIONS: dict[str, tuple[Callable[[np.ndarray], np.ndarray], list[str]]] = {
    "liver": (derive_liver, DERIVED_LIVER),
    "heart": (derive_heart, DERIVED_HEART),
    "diabetes": (derive_diabetes, DERIVED_DIABETES),
    "lungs": (derive_lungs, DERIVED_LUNGS),
}
