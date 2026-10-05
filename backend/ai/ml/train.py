"""Train the five tabular risk classifiers behind /api/ai/predict/<disease>/.

Run from `backend/`:

    python -m ai.ml.train            # all five
    python -m ai.ml.train heart      # one (or several) by key

Reads the raw datasets in `ai/ml/data/` (provenance + gotchas: data/DATASETS.md),
writes a calibrated model bundle per disease to `ai/ml/models/<key>.joblib` and a
full metrics report to `ai/ml/reports/<key>.json` (+ `reports/summary.json`).

Design decisions worth knowing before changing anything here
-----------------------------------------------------------
* **The feature contract is the frontend's, not the dataset's.** Keys, order and
  integer encodings come from `components/patient/RiskScreener.tsx` (FORM_FIELDS);
  each loader remaps its raw dataset *into* that space. The deployed model
  therefore consumes the API dict verbatim — no renaming at inference time. The
  UCI heart data especially needs this (its cp/slope/thal codes differ from the
  ones the UI sends).
* **No pandas.** stdlib `csv` + numpy, so the Django runtime only needs
  numpy/scikit-learn/xgboost to *serve* predictions.
* **Imputation lives inside the Pipeline**, so it is re-fit per CV fold. Imputing
  before splitting leaks test-set statistics into training. Models that handle
  NaN natively (XGBoost, HistGradientBoosting) skip the imputer entirely, which
  matters most for the heavily-missing CKD data.
* **Exact duplicate rows are dropped before splitting.** This is the general
  guard against the failure mode of the popular 1025-row "heart" CSV, which is
  the 303-row Cleveland set duplicated — a random split of it puts identical
  patients in train and test and reports ~99% accuracy that evaporates in
  production.
* **Every family is hyperparameter-searched before it competes**, on grids built
  around its regularization knobs — three of these datasets are 300-583 rows,
  small enough that an unregularized booster memorizes the split and gives back
  real held-out AUC. The tuned winners are then combined into a soft-voting
  ensemble, which is itself a candidate.
* **Selection metric is out-of-fold ROC-AUC**, with PR-AUC reported alongside it.
  PR-AUC is the more honest headline where positives are rare (BRFSS diabetes is
  13.9% positive), so read both — they disagree by design.
* **Probabilities are calibrated** (isotonic where there is enough data, sigmoid
  otherwise) so the `raw` field the UI renders is a usable likelihood rather than
  a tree-ensemble margin. Brier score is reported to prove it.
* **The decision threshold maximizes specificity subject to recall >= 90%**,
  computed on out-of-fold calibrated predictions and never on the held-out test
  set. Default 0.5 is wrong for screening; see `screening_threshold` for why
  Youden's J and max-F2 were both tried and rejected first.
* Cross-validated figures are measured after the search picked a winner, so they
  carry some selection optimism. **The held-out split is the honest number** —
  it is touched exactly once, at the end.
* Imbalance is handled with cost-sensitive learning (`class_weight` /
  `scale_pos_weight`), not SMOTE.
  # ponytail: class weighting instead of SMOTE-NC — same cost-sensitive effect,
  # no imblearn dependency, and it does not fabricate synthetic patients. If a
  # minority class ever proves too thin to learn from, add imblearn and swap in
  # SMOTENC(categorical_features=...) as the first Pipeline step.
"""
from __future__ import annotations

import csv
import json
import math
import sys
import time
from dataclasses import dataclass, field
from pathlib import Path
from typing import Callable

import numpy as np
from scipy.stats import loguniform, randint, uniform
from sklearn.base import clone
from sklearn.calibration import CalibratedClassifierCV, calibration_curve
from sklearn.ensemble import (
    ExtraTreesClassifier,
    HistGradientBoostingClassifier,
    RandomForestClassifier,
    VotingClassifier,
)
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (
    average_precision_score,
    balanced_accuracy_score,
    brier_score_loss,
    confusion_matrix,
    fbeta_score,
    log_loss,
    matthews_corrcoef,
    roc_auc_score,
    roc_curve,
)
from sklearn.model_selection import (
    RandomizedSearchCV,
    StratifiedKFold,
    cross_val_predict,
    train_test_split,
)
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import FunctionTransformer, StandardScaler
from xgboost import XGBClassifier

import joblib

from .features import DERIVATIONS

SEED = 42
HERE = Path(__file__).resolve().parent
DATA = HERE / "data"
MODELS = HERE / "models"
REPORTS = HERE / "reports"

# Model selection + threshold search subsample cap. Only BRFSS diabetes (253k
# rows) trips it; final fit and test evaluation always use the full data.
SELECTION_CAP = 50_000

NAN = float("nan")


# ---------------------------------------------------------------------------
# Raw value coercion
# ---------------------------------------------------------------------------

_MISSING = {"", "?", "na", "nan", "none", "null", "-"}


def _num(value) -> float:
    """Parse a raw cell to float; anything unparseable or flagged becomes NaN.

    UCI exports are dirty: stray tabs, padded whitespace, `?` for missing, and
    numeric columns stored as text. Strip first, then coerce.
    """
    s = str(value).strip().strip('"').lower()
    if s in _MISSING:
        return NAN
    try:
        return float(s)
    except ValueError:
        return NAN


def _cat(value, mapping: dict[str, float]) -> float:
    """Map a nominal cell through `mapping` (lowercased, whitespace-stripped)."""
    s = str(value).strip().strip('"').lower()
    return mapping.get(s, NAN)


_GENDER = {"female": 0.0, "f": 0.0, "0": 0.0, "male": 1.0, "m": 1.0, "1": 1.0}
# Survey columns are YES/NO in the GitHub mirror and 1/2 in the Kaggle original.
_YESNO = {"no": 0.0, "n": 0.0, "1": 0.0, "0": 0.0, "yes": 1.0, "y": 1.0, "2": 1.0}


def _rows(path: Path, header: bool) -> tuple[list[str], list[list[str]]]:
    with path.open(newline="", encoding="utf-8-sig") as fh:
        reader = csv.reader(fh)
        cols = [c.strip() for c in next(reader)] if header else []
        return cols, [r for r in reader if any(c.strip() for c in r)]


def _arff_rows(path: Path) -> list[list[str]]:
    """Read the @data section of an ARFF file as CSV rows."""
    lines = path.read_text(encoding="utf-8", errors="replace").splitlines()
    start = next(i for i, ln in enumerate(lines) if ln.strip().lower().startswith("@data"))
    body = [ln for ln in lines[start + 1 :] if ln.strip() and not ln.strip().startswith("%")]
    return [r for r in csv.reader(body) if any(c.strip() for c in r)]


# ---------------------------------------------------------------------------
# Loaders — one per disease. Each returns (X, y) in frontend feature order.
# ---------------------------------------------------------------------------

HEART_FEATURES = [
    "age", "sex", "cp", "trestbps", "chol", "fbs", "restecg",
    "thalach", "exang", "oldpeak", "slope", "ca", "thal",
]

# UCI Cleveland codes -> the encoding RiskScreener sends.
_HEART_THAL = {3.0: 1.0, 6.0: 2.0, 7.0: 3.0}  # normal / fixed defect / reversible


def load_heart() -> tuple[np.ndarray, np.ndarray]:
    _, rows = _rows(DATA / "uci_45" / "processed.cleveland.data", header=False)
    X, y = [], []
    for r in rows:
        if len(r) < 14:
            continue
        target = _num(r[13])
        if math.isnan(target):
            continue
        v = [_num(c) for c in r[:13]]
        v[2] -= 1.0                              # cp     1-4 -> 0-3   (NaN stays NaN)
        v[10] -= 1.0                             # slope  1-3 -> 0-2
        v[12] = _HEART_THAL.get(v[12], NAN)      # thal   3/6/7 -> 1/2/3
        X.append(v)
        y.append(1 if target > 0 else 0)         # angiographic grade 1-4 -> disease
    return np.array(X, dtype=float), np.array(y, dtype=int)


LIVER_FEATURES = [
    "age", "gender", "total_bilirubin", "alkaline_phosphotase",
    "alamine_aminotransferase", "aspartate_aminotransferase", "total_proteins",
    "albumin", "albumin_and_globulin_ratio",
]


def _load_prepped(filename: str, features: list[str]) -> tuple[np.ndarray, np.ndarray]:
    """Read a prep_nhanes.py output CSV: contract-named feature columns + target."""
    cols, rows = _rows(DATA / filename, header=True)
    idx = {c: i for i, c in enumerate(cols)}
    X = np.array([[_num(r[idx[f]]) for f in features] for r in rows], dtype=float)
    y = np.array([int(float(r[idx["target"]])) for r in rows], dtype=int)
    return X, y


def load_liver() -> tuple[np.ndarray, np.ndarray]:
    return _load_prepped("nhanes_liver.csv", LIVER_FEATURES)


KIDNEY_FEATURES = [
    "age", "bp", "sg", "al", "su", "rbc", "pc", "pcc", "ba", "bgr", "bu", "sc",
    "sod", "pot", "hemo", "pcv", "wc", "rc", "htn", "dm", "cad", "appet", "pe", "ane",
]

# Column index -> nominal mapping. ARFF attribute order already matches
# KIDNEY_FEATURES (wbcc/rbcc are our wc/rc); everything else is numeric.
_KIDNEY_NOMINAL = {
    5: {"normal": 0.0, "abnormal": 1.0},        # rbc
    6: {"normal": 0.0, "abnormal": 1.0},        # pc
    7: {"notpresent": 0.0, "present": 1.0},     # pcc
    8: {"notpresent": 0.0, "present": 1.0},     # ba
    18: {"no": 0.0, "yes": 1.0},                # htn
    19: {"no": 0.0, "yes": 1.0},                # dm
    20: {"no": 0.0, "yes": 1.0},                # cad
    21: {"good": 0.0, "poor": 1.0},             # appet
    22: {"no": 0.0, "yes": 1.0},                # pe
    23: {"no": 0.0, "yes": 1.0},                # ane
}


def load_kidney() -> tuple[np.ndarray, np.ndarray]:
    rows = _arff_rows(DATA / "uci_336" / "Chronic_Kidney_Disease" / "chronic_kidney_disease_full.arff")
    X, y = [], []
    for r in rows:
        if len(r) < 25:
            continue
        target = _cat(r[24], {"ckd": 1.0, "notckd": 0.0})
        if math.isnan(target):
            continue
        v = [
            _cat(r[i], _KIDNEY_NOMINAL[i]) if i in _KIDNEY_NOMINAL else _num(r[i])
            for i in range(24)
        ]
        X.append(v)
        y.append(int(target))
    return np.array(X, dtype=float), np.array(y, dtype=int)


DIABETES_FEATURES = [
    "gender", "age", "bmi", "hypertension", "heart_disease", "smoking_history",
    "high_chol", "physical_activity", "general_health",
]


def load_diabetes() -> tuple[np.ndarray, np.ndarray]:
    return _load_prepped("nhanes_diabetes.csv", DIABETES_FEATURES)


LUNGS_FEATURES = [
    "gender", "age", "smoking", "yellow_fingers", "anxiety", "peer_pressure",
    "chronic_disease", "fatigue", "allergy", "wheezing", "alcohol", "coughing",
    "shortness_of_breath", "swallowing_difficulty", "chest_pain",
]

_SURVEY_COLS = {
    "smoking": "SMOKING",
    "yellow_fingers": "YELLOW_FINGERS",
    "anxiety": "ANXIETY",
    "peer_pressure": "PEER_PRESSURE",
    "chronic_disease": "CHRONIC DISEASE",
    "fatigue": "FATIGUE",
    "allergy": "ALLERGY",
    "wheezing": "WHEEZING",
    "alcohol": "ALCOHOL CONSUMING",
    "coughing": "COUGHING",
    "shortness_of_breath": "SHORTNESS OF BREATH",
    "swallowing_difficulty": "SWALLOWING DIFFICULTY",
    "chest_pain": "CHEST PAIN",
}


def load_lungs() -> tuple[np.ndarray, np.ndarray]:
    cols, rows = _rows(DATA / "lung_cancer_survey.csv", header=True)
    # Header ships with trailing spaces ("FATIGUE ", "ALLERGY ") — normalize.
    idx = {c.strip().upper(): i for i, c in enumerate(cols)}
    X, y = [], []
    for r in rows:
        target = _cat(r[idx["LUNG_CANCER"]], _YESNO)
        if math.isnan(target):
            continue
        v = [_cat(r[idx["GENDER"]], _GENDER), _num(r[idx["AGE"]])]
        v += [_cat(r[idx[_SURVEY_COLS[k]]], _YESNO) for k in LUNGS_FEATURES[2:]]
        X.append(v)
        y.append(int(target))
    return np.array(X, dtype=float), np.array(y, dtype=int)


# ---------------------------------------------------------------------------
# Task table
# ---------------------------------------------------------------------------


@dataclass
class Task:
    key: str
    label: str
    features: list[str]
    loader: Callable[[], tuple[np.ndarray, np.ndarray]]
    source: str
    caveat: str = ""
    positive_means: str = ""
    # Whether identical rows are copy artifacts (drop them) or distinct people
    # who merely answered identically (keep them — see load_diabetes).
    dedupe_rows: bool = True
    note: str = field(default="")


TASKS: list[Task] = [
    Task(
        key="diabetes",
        label="Diabetes",
        features=DIABETES_FEATURES,
        loader=load_diabetes,
        source="CDC NHANES 2013–Mar 2020 (examination survey, biochemical labels)",
        positive_means="HbA1c >= 6.5% or fasting glucose >= 126 mg/dL, or on insulin/diabetes medication",
        caveat=(
            "US examination survey; `age` topcoded at 80. Label is biochemical, so "
            "undiagnosed diabetics count as positive — self-reported 'told diabetic' "
            "with clean labs and no medication is excluded as ambiguous (see prep_nhanes.py)."
        ),
        # NHANES rows are distinct respondents; coarse profiles can coincide
        # (pigeonhole, same as BRFSS before it), so identical rows are real
        # people, not copy artifacts.
        dedupe_rows=False,
    ),
    Task(
        key="heart",
        label="Heart Disease",
        features=HEART_FEATURES,
        loader=load_heart,
        source="UCI #45 — Cleveland Heart Disease",
        positive_means=">50% narrowing in any major vessel (angiographic grade 1-4)",
        caveat="303 rows from one 1980s cohort; cp/slope/thal recoded into the UI's encoding.",
    ),
    Task(
        key="liver",
        label="Fatty Liver (Hepatic Steatosis)",
        features=LIVER_FEATURES,
        loader=load_liver,
        source="CDC NHANES 2017–Mar 2020 — FibroScan (VCTE) elastography + standard biochemistry",
        positive_means="hepatic steatosis: median CAP >= 274 dB/m (Eddowes 2019 cutoff)",
        caveat=(
            "US examination survey; target is machine-quantified steatosis, screened "
            "from a routine enzyme panel. Not a fibrosis staging tool."
        ),
    ),
    Task(
        key="kidney",
        label="Kidney Disease",
        features=KIDNEY_FEATURES,
        loader=load_kidney,
        source="UCI #336 — Chronic Kidney Disease",
        positive_means="chronic kidney disease",
        caveat="400 rows with heavy missingness; serum creatinine / hemoglobin / specific gravity are near-diagnostic.",
    ),
    Task(
        key="lungs",
        label="Respiratory",
        features=LUNGS_FEATURES,
        loader=load_lungs,
        source="Kaggle lung cancer survey (mysarahmadbhat/lung-cancer)",
        positive_means="lung cancer reported",
        caveat="SYMPTOM SURVEY, not imaging. Risk stratification / referral triage only — it cannot rule cancer in or out.",
    ),
]

TASKS_BY_KEY = {t.key: t for t in TASKS}


# ---------------------------------------------------------------------------
# Candidate models
# ---------------------------------------------------------------------------


def _needs_imputer(name: str) -> bool:
    """XGBoost and HistGradientBoosting route NaN down their own split path."""
    return name not in {"xgboost", "hist_gradient_boosting"}


def _wrap(name: str, est, task: Task | None = None, scale: bool = False) -> Pipeline:
    steps = []
    if task is not None and task.key in DERIVATIONS:
        fn, _ = DERIVATIONS[task.key]
        steps.append(("derive", FunctionTransformer(fn, validate=False)))
    if _needs_imputer(name):
        steps.append(("impute", SimpleImputer(strategy="median")))
    if scale:
        steps.append(("scale", StandardScaler()))
    steps.append(("clf", est))
    return Pipeline(steps)


def feature_names_for(task: Task) -> list[str]:
    """Contract features plus whatever the task's derivation appends."""
    extra = DERIVATIONS.get(task.key, (None, []))[1]
    return task.features + list(extra)


def search_spaces(task: Task, n_rows: int, n_pos: int, n_neg: int) -> dict[str, tuple[Pipeline, dict]]:
    """Candidate families with the regularization grid each one is searched over.

    Every family gets explicit capacity control, because these datasets are small
    enough (303-583 rows for three of them) that an unregularized booster will
    memorize the training split and lose real AUC on held-out patients:
      * XGBoost   — reg_lambda (L2), reg_alpha (L1), gamma (split penalty),
                    subsample / colsample, min_child_weight, shallow max_depth
      * HistGB    — l2_regularization, max_leaf_nodes, min_samples_leaf
      * RF / ET   — max_depth, min_samples_leaf, max_features
      * LogReg    — C (inverse L2 strength)
    """
    pos_weight = max(n_neg / max(n_pos, 1), 1.0)
    large = n_rows > 100_000

    spaces: dict[str, tuple[Pipeline, dict]] = {
        "xgboost": (
            _wrap("xgboost", XGBClassifier(
                scale_pos_weight=pos_weight, eval_metric="logloss",
                tree_method="hist", n_jobs=-1, random_state=SEED,
            ), task),
            {
                "clf__n_estimators": randint(150, 900),
                "clf__max_depth": randint(2, 7),
                "clf__learning_rate": loguniform(0.01, 0.25),
                "clf__subsample": uniform(0.6, 0.4),
                "clf__colsample_bytree": uniform(0.5, 0.5),
                "clf__min_child_weight": randint(1, 10),
                "clf__reg_lambda": loguniform(0.1, 50.0),
                "clf__reg_alpha": loguniform(1e-3, 10.0),
                "clf__gamma": loguniform(1e-4, 2.0),
            },
        ),
        "hist_gradient_boosting": (
            _wrap("hist_gradient_boosting", HistGradientBoostingClassifier(
                class_weight="balanced", early_stopping=False, random_state=SEED,
            ), task),
            {
                "clf__max_iter": randint(150, 700),
                "clf__learning_rate": loguniform(0.01, 0.25),
                "clf__max_leaf_nodes": randint(7, 63),
                "clf__min_samples_leaf": randint(5, 40),
                "clf__l2_regularization": loguniform(1e-3, 100.0),
                "clf__max_features": uniform(0.5, 0.5),
            },
        ),
        "logistic_regression": (
            _wrap("logistic_regression", LogisticRegression(
                max_iter=5_000, class_weight="balanced", random_state=SEED,
            ), task, scale=True),
            {"clf__C": loguniform(1e-3, 100.0)},
        ),
    }

    # Bagged forests were 8-9 PR-AUC points behind the boosters on the 253k-row
    # BRFSS data and cost minutes per fit there, so they are searched only where
    # they are competitive.
    if not large:
        spaces["random_forest"] = (
            _wrap("random_forest", RandomForestClassifier(
                class_weight="balanced_subsample", n_jobs=-1, random_state=SEED,
            ), task),
            {
                "clf__n_estimators": randint(300, 900),
                "clf__max_depth": [None, 4, 6, 8, 12],
                "clf__min_samples_leaf": randint(1, 10),
                "clf__min_samples_split": randint(2, 12),
                "clf__max_features": ["sqrt", "log2", 0.4, 0.6],
            },
        )
        spaces["extra_trees"] = (
            _wrap("extra_trees", ExtraTreesClassifier(
                class_weight="balanced", n_jobs=-1, random_state=SEED,
            ), task),
            {
                "clf__n_estimators": randint(300, 900),
                "clf__max_depth": [None, 4, 6, 8, 12],
                "clf__min_samples_leaf": randint(1, 10),
                "clf__min_samples_split": randint(2, 12),
                "clf__max_features": ["sqrt", "log2", 0.4, 0.6],
            },
        )
    return spaces


# ---------------------------------------------------------------------------
# Metrics
# ---------------------------------------------------------------------------


def youden_threshold(y_true: np.ndarray, prob: np.ndarray) -> float:
    """Threshold maximizing sensitivity + specificity - 1 (reported, not used)."""
    fpr, tpr, thresholds = roc_curve(y_true, prob)
    best = thresholds[int(np.argmax(tpr - fpr))]
    return float(min(max(best, 0.01), 0.99))


MIN_RECALL = 0.90


def screening_threshold(y_true: np.ndarray, prob: np.ndarray, min_recall: float = MIN_RECALL) -> float:
    """Fewest false alarms among the operating points that still catch `min_recall`.

    This is the operating point the models ship with, and it is a screening
    design rather than a balanced-accuracy one: the tool decides who gets
    referred to a clinician, so a false negative (patient sent home) costs far
    more than a false positive (patient gets a second look).

    Two rules were tried and rejected first:
      * Youden's J weights a missed case and a false alarm equally — it declines
        to buy sensitivity that a screener should be willing to pay for.
      * Maximizing F2 collapses to "refer everyone" whenever the positive class
        is the majority (ILPD liver is 71% positive), scoring specificity 0.000.
    Constraining recall and then minimizing the false-positive rate degenerates
    under neither, because the constraint and the objective push opposite ways.
    """
    fpr, tpr, thresholds = roc_curve(y_true, prob)
    reaches_target = np.flatnonzero(tpr >= min_recall)
    idx = (
        reaches_target[int(np.argmin(fpr[reaches_target]))]
        if len(reaches_target)
        else int(np.argmax(tpr - fpr))  # unreachable in practice: tpr hits 1.0
    )
    return float(min(max(thresholds[idx], 0.01), 0.99))


def score_all(y_true: np.ndarray, prob: np.ndarray, threshold: float) -> dict:
    """Every score the report carries: ranking, calibration, and operating point."""
    pred = (prob >= threshold).astype(int)
    tn, fp, fn, tp = confusion_matrix(y_true, pred, labels=[0, 1]).ravel()
    sens = tp / (tp + fn) if (tp + fn) else 0.0
    spec = tn / (tn + fp) if (tn + fp) else 0.0
    ppv = tp / (tp + fp) if (tp + fp) else 0.0
    npv = tn / (tn + fn) if (tn + fn) else 0.0
    frac_pos, mean_pred = calibration_curve(y_true, prob, n_bins=10, strategy="quantile")
    return {
        # ranking power — threshold independent
        "roc_auc": float(roc_auc_score(y_true, prob)),
        "pr_auc": float(average_precision_score(y_true, prob)),
        # probability quality — strictly proper scoring rules
        "brier": float(brier_score_loss(y_true, prob)),
        "log_loss": float(log_loss(y_true, prob, labels=[0, 1])),
        # operating point
        "threshold": float(threshold),
        "accuracy": float((pred == y_true).mean()),
        "balanced_accuracy": float(balanced_accuracy_score(y_true, pred)),
        "precision": float(ppv),
        "recall": float(sens),
        "specificity": float(spec),
        "npv": float(npv),
        "f1": float(fbeta_score(y_true, pred, beta=1, zero_division=0)),
        "f2": float(fbeta_score(y_true, pred, beta=2, zero_division=0)),
        "mcc": float(matthews_corrcoef(y_true, pred)),
        "confusion": {"tn": int(tn), "fp": int(fp), "fn": int(fn), "tp": int(tp)},
        "calibration_curve": {
            "mean_predicted": [round(float(v), 4) for v in mean_pred],
            "observed_fraction": [round(float(v), 4) for v in frac_pos],
        },
    }


def _jsonable(value):
    """numpy scalars out of the search results are not JSON serializable."""
    if isinstance(value, (np.integer,)):
        return int(value)
    if isinstance(value, (np.floating,)):
        return round(float(value), 6)
    return value


def feature_importance(estimator, features: list[str]) -> dict[str, float] | None:
    if isinstance(estimator, VotingClassifier):
        members = getattr(estimator, "estimators_", None) or [e for _, e in estimator.estimators]
        parts = [p for p in (feature_importance(m, features) for m in members) if p]
        if not parts:
            return None
        agg = {f: float(np.mean([p.get(f, 0.0) for p in parts])) for f in features}
        total = sum(agg.values()) or 1.0
        return {k: round(v / total, 4) for k, v in sorted(agg.items(), key=lambda kv: -kv[1])}

    clf = estimator.named_steps["clf"] if hasattr(estimator, "named_steps") else estimator
    if hasattr(clf, "feature_importances_"):
        vals = np.asarray(clf.feature_importances_, dtype=float)
    elif hasattr(clf, "coef_"):
        vals = np.abs(np.asarray(clf.coef_, dtype=float)).ravel()
    else:
        return None
    total = vals.sum()
    if total <= 0:
        return None
    ranked = sorted(zip(features, vals / total), key=lambda kv: -kv[1])
    return {k: round(float(v), 4) for k, v in ranked}


# ---------------------------------------------------------------------------
# Training
# ---------------------------------------------------------------------------


def dedupe(X: np.ndarray, y: np.ndarray) -> tuple[np.ndarray, np.ndarray, int]:
    """Drop exact duplicate (features + label) rows before any splitting.

    Duplicated patients spanning a train/test split leak the test set; the
    inflated metrics that follow are the single most common failure in published
    results on these datasets.
    """
    combined = np.column_stack([X, y]).astype(float)
    # NaN != NaN, so compare on a NaN-tagged view for uniqueness purposes.
    tagged = np.where(np.isnan(combined), -1.7976931348623157e308, combined)
    _, keep = np.unique(tagged, axis=0, return_index=True)
    keep.sort()
    return X[keep], y[keep], len(y) - len(keep)


def _subsample(X: np.ndarray, y: np.ndarray, cap: int) -> tuple[np.ndarray, np.ndarray]:
    """Stratified subsample used only for model selection / threshold search."""
    if len(y) <= cap:
        return X, y
    Xs, _, ys, _ = train_test_split(X, y, train_size=cap, stratify=y, random_state=SEED)
    return Xs, ys


def train_task(task: Task) -> dict:
    started = time.time()
    print(f"\n{'=' * 74}\n{task.label}  ({task.key})\n{'=' * 74}")

    X_raw, y_raw = task.loader()
    if X_raw.shape[1] != len(task.features):
        raise SystemExit(f"{task.key}: loader gave {X_raw.shape[1]} cols, contract wants {len(task.features)}")
    X, y, dropped = dedupe(X_raw, y_raw) if task.dedupe_rows else (X_raw, y_raw, 0)
    n_pos, n_neg = int(y.sum()), int((y == 0).sum())
    missing_rate = {
        f: round(float(np.isnan(X[:, i]).mean()), 4)
        for i, f in enumerate(task.features)
        if np.isnan(X[:, i]).any()
    }
    print(f"rows {len(y_raw)} raw -> {len(y)} unique ({dropped} duplicates dropped)")
    print(f"class balance: {n_pos} positive / {n_neg} negative ({n_pos / len(y):.1%} positive)")
    if missing_rate:
        print(f"missing: {missing_rate}")

    X_tr, X_te, y_tr, y_te = train_test_split(
        X, y, test_size=0.2, stratify=y, random_state=SEED
    )
    X_sel, y_sel = _subsample(X_tr, y_tr, SELECTION_CAP)
    if len(y_sel) < len(y_tr):
        print(f"selection CV on a stratified {len(y_sel)}-row subsample (final fit uses all {len(y_tr)})")

    cv = StratifiedKFold(n_splits=5, shuffle=True, random_state=SEED)
    spaces = search_spaces(task, len(y), n_pos, n_neg)
    large = len(y_sel) > 40_000
    n_iter, inner_cv = (15, 3) if large else (40, 5)

    # --- tune each family, then score the tuned pipeline out-of-fold ----------
    tuned: dict[str, Pipeline] = {}
    oof_probs: dict[str, np.ndarray] = {}
    leaderboard = []
    for name, (pipe, space) in spaces.items():
        t0 = time.time()
        search = RandomizedSearchCV(
            pipe, space, n_iter=n_iter, scoring="roc_auc",
            cv=StratifiedKFold(n_splits=inner_cv, shuffle=True, random_state=SEED),
            n_jobs=-1, random_state=SEED, refit=True, error_score=0.0,
        )
        search.fit(X_sel, y_sel)
        est = clone(search.best_estimator_)
        oof = cross_val_predict(clone(est), X_sel, y_sel, cv=cv, method="predict_proba", n_jobs=1)[:, 1]
        tuned[name] = est
        oof_probs[name] = oof
        row = {
            "model": name,
            "cv_roc_auc": float(roc_auc_score(y_sel, oof)),
            "cv_pr_auc": float(average_precision_score(y_sel, oof)),
            "cv_brier": float(brier_score_loss(y_sel, oof)),
            "best_params": {k.replace("clf__", ""): _jsonable(v) for k, v in search.best_params_.items()},
            "fit_seconds": round(time.time() - t0, 1),
        }
        leaderboard.append(row)
        print(f"  {name:<24} ROC-AUC {row['cv_roc_auc']:.4f}   PR-AUC {row['cv_pr_auc']:.4f}"
              f"   Brier {row['cv_brier']:.4f}   ({row['fit_seconds']}s)")

    # --- soft-voting ensemble of the three best tuned families ---------------
    # Averaging probabilities across families cancels part of each one's
    # independent error; it wins often enough to be worth one extra fit.
    ranked = sorted(leaderboard, key=lambda r: -r["cv_roc_auc"])
    top = [r["model"] for r in ranked[:3]]
    if len(top) >= 2:
        t0 = time.time()
        ensemble = VotingClassifier(
            estimators=[(n, clone(tuned[n])) for n in top], voting="soft", n_jobs=-1
        )
        oof = cross_val_predict(clone(ensemble), X_sel, y_sel, cv=cv, method="predict_proba", n_jobs=1)[:, 1]
        tuned["soft_voting"] = ensemble
        oof_probs["soft_voting"] = oof
        row = {
            "model": "soft_voting",
            "cv_roc_auc": float(roc_auc_score(y_sel, oof)),
            "cv_pr_auc": float(average_precision_score(y_sel, oof)),
            "cv_brier": float(brier_score_loss(y_sel, oof)),
            "best_params": {"members": top},
            "fit_seconds": round(time.time() - t0, 1),
        }
        leaderboard.append(row)
        print(f"  {'soft_voting':<24} ROC-AUC {row['cv_roc_auc']:.4f}   PR-AUC {row['cv_pr_auc']:.4f}"
              f"   Brier {row['cv_brier']:.4f}   ({row['fit_seconds']}s)  <- {'+'.join(top)}")

    leaderboard.sort(key=lambda r: (-r["cv_roc_auc"], -r["cv_pr_auc"]))
    best_name = leaderboard[0]["model"]
    pool = tuned
    print(f"-> selected {best_name}")

    # --- calibrate, then take the threshold from calibrated OOF probabilities -
    # Isotonic needs data to avoid fitting a step function to noise; sigmoid
    # (Platt) is the small-sample choice.
    method = "isotonic" if len(y_tr) >= 2_000 else "sigmoid"
    calibrated = CalibratedClassifierCV(estimator=clone(pool[best_name]), method=method, cv=5)
    oof_cal = cross_val_predict(clone(calibrated), X_sel, y_sel, cv=cv, method="predict_proba", n_jobs=1)[:, 1]
    threshold = screening_threshold(y_sel, oof_cal)
    youden = youden_threshold(y_sel, oof_cal)
    cv_scores = score_all(y_sel, oof_cal, threshold)
    print(f"calibration: {method}   threshold: {threshold:.3f} "
          f"(max specificity at recall >= {MIN_RECALL:.0%}; Youden J would be {youden:.3f})")
    print(f"cross-validated:  ROC-AUC {cv_scores['roc_auc']:.4f}  PR-AUC {cv_scores['pr_auc']:.4f}  "
          f"Brier {cv_scores['brier']:.4f}  recall {cv_scores['recall']:.3f}  spec {cv_scores['specificity']:.3f}")

    # --- honest held-out evaluation (fit on train split only) ----------------
    holdout_model = clone(calibrated)
    holdout_model.fit(X_tr, y_tr)
    test_scores = score_all(y_te, holdout_model.predict_proba(X_te)[:, 1], threshold)
    print(f"held-out ({len(y_te)} rows): ROC-AUC {test_scores['roc_auc']:.4f}  "
          f"PR-AUC {test_scores['pr_auc']:.4f}  Brier {test_scores['brier']:.4f}  "
          f"recall {test_scores['recall']:.3f}  spec {test_scores['specificity']:.3f}  "
          f"F2 {test_scores['f2']:.3f}  MCC {test_scores['mcc']:.3f}")

    # --- ship a model refit on everything ------------------------------------
    final = clone(calibrated)
    final.fit(X, y)
    importance = feature_importance(
        final.calibrated_classifiers_[0].estimator, feature_names_for(task)
    )

    bundle = {
        "version": 1,
        "disease": task.key,
        "label": task.label,
        "features": task.features,          # exact keys + order the API sends
        "derived_features": DERIVATIONS.get(task.key, (None, []))[1],
        "model": best_name,
        "calibration": method,
        "threshold": threshold,
        "threshold_rule": f"max specificity subject to recall >= {MIN_RECALL} (out-of-fold, calibrated)",
        "youden_threshold": youden,
        "trained_rows": int(len(y)),
        "positive_rate": round(float(y.mean()), 4),
        "metrics": {"cross_validated": cv_scores, "held_out": test_scores},
        "source": task.source,
        "positive_means": task.positive_means,
        "caveat": task.caveat,
        "pipeline": final,
    }
    MODELS.mkdir(parents=True, exist_ok=True)
    joblib.dump(bundle, MODELS / f"{task.key}.joblib", compress=3)

    report = {k: v for k, v in bundle.items() if k != "pipeline"}
    report |= {
        "rows_raw": int(len(y_raw)),
        "duplicates_dropped": int(dropped),
        "class_balance": {"positive": n_pos, "negative": n_neg},
        "missing_rate": missing_rate,
        "leaderboard": leaderboard,
        "feature_importance": importance,
        "train_seconds": round(time.time() - started, 1),
    }
    REPORTS.mkdir(parents=True, exist_ok=True)
    (REPORTS / f"{task.key}.json").write_text(json.dumps(report, indent=2), encoding="utf-8")
    print(f"saved models/{task.key}.joblib + reports/{task.key}.json  ({report['train_seconds']}s)")
    return report


def main(argv: list[str]) -> int:
    keys = argv or [t.key for t in TASKS]
    unknown = [k for k in keys if k not in TASKS_BY_KEY]
    if unknown:
        print(f"unknown disease(s): {unknown}. known: {list(TASKS_BY_KEY)}")
        return 2

    np.random.seed(SEED)
    reports = [train_task(TASKS_BY_KEY[k]) for k in keys]

    print(f"\n{'=' * 108}\nSUMMARY (held-out test split)\n{'=' * 108}")
    head = f"{'disease':<10} {'model':<24} {'rows':>7} {'ROC-AUC':>8} {'PR-AUC':>8} {'Brier':>7} {'recall':>7} {'spec':>7} {'F2':>6} {'MCC':>6} {'thr':>5}"
    print(head)
    print("-" * len(head))
    for r in reports:
        m = r["metrics"]["held_out"]
        print(f"{r['disease']:<10} {r['model']:<24} {r['trained_rows']:>7} {m['roc_auc']:>8.4f} "
              f"{m['pr_auc']:>8.4f} {m['brier']:>7.4f} {m['recall']:>7.3f} {m['specificity']:>7.3f} "
              f"{m['f2']:>6.3f} {m['mcc']:>6.3f} {r['threshold']:>5.2f}")

    (REPORTS / "summary.json").write_text(
        json.dumps(
            {
                r["disease"]: {
                    "model": r["model"],
                    "trained_rows": r["trained_rows"],
                    "threshold": r["threshold"],
                    "held_out": {
                        k: v for k, v in r["metrics"]["held_out"].items()
                        if k not in {"calibration_curve", "confusion"}
                    },
                    "cross_validated": {
                        k: v for k, v in r["metrics"]["cross_validated"].items()
                        if k not in {"calibration_curve", "confusion"}
                    },
                }
                for r in reports
            },
            indent=2,
        ),
        encoding="utf-8",
    )
    print(f"\nwrote reports/summary.json")
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
