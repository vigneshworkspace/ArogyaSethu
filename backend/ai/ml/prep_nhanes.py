"""Build training CSVs from raw NHANES XPT files (offline prep tool, not runtime).

Run from `backend/`:

    python -m ai.ml.prep_nhanes

Reads `ai/ml/data/nhanes/<year>/*.xpt` (fetched from
wwwn.cdc.gov/Nchs/Data/Nhanes/Public/<year>/DataFiles/) and writes:

    ai/ml/data/nhanes_diabetes.csv   2013-2014 + 2015-2016 + 2017-Mar2020 adults,
                                     target = biochemical diabetes (HbA1c >= 6.5%
                                     or fasting glucose >= 126 mg/dL) or on
                                     insulin / diabetes pills. Self-reported
                                     "told you have diabetes" with clean labs and
                                     no medication is DROPPED (diet-controlled or
                                     misreport — ambiguous either way), so the
                                     model learns biochemistry, not healthcare
                                     access.
    ai/ml/data/nhanes_liver.csv      2017-Mar2020 adults with a complete FibroScan
                                     elastography exam; target = hepatic steatosis,
                                     CAP median >= 274 dB/m (Eddowes 2019 cutoff).

Feature columns use the exact RiskScreener form keys so train.py loaders stay
trivial. pandas is required here but deliberately NOT in requirements.txt —
this script runs once on a dev machine; serving stays numpy-only.

NHANES answer codes: 1 = yes, 2 = no, 7 = refused, 9 = don't know. 7/9 -> NaN.
"""
from __future__ import annotations

from pathlib import Path

import numpy as np
import pandas as pd

HERE = Path(__file__).resolve().parent
RAW = HERE / "data" / "nhanes"
OUT = HERE / "data"

DIABETES_CYCLES = {"H": "2013", "I": "2015", "P": "2017"}


def read(year: str, name: str, cols: list[str]) -> pd.DataFrame:
    df = pd.read_sas(RAW / year / f"{name}.xpt", format="xport")
    have = [c for c in cols if c in df.columns]
    missing = set(cols) - set(have)
    if missing:
        raise SystemExit(f"{year}/{name}: missing expected columns {sorted(missing)}")
    return df[["SEQN", *have]]


def yesno(s: pd.Series) -> pd.Series:
    """1=yes -> 1, 2=no -> 0, 7/9/other -> NaN."""
    return s.map({1.0: 1.0, 2.0: 0.0})


def any_yes(frame: pd.DataFrame, cols: list[str]) -> pd.Series:
    """1 if any col is yes, 0 if every answered col is no, NaN if nothing usable."""
    mapped = frame[cols].apply(yesno)
    out = pd.Series(np.nan, index=frame.index)
    out[mapped.eq(0.0).all(axis=1) & mapped.notna().any(axis=1)] = 0.0
    out[(mapped == 1.0).any(axis=1)] = 1.0
    return out


def build_diabetes() -> pd.DataFrame:
    parts = []
    for suffix, year in DIABETES_CYCLES.items():
        tag = f"{'P_' if suffix == 'P' else ''}"
        f = lambda stem: f"{tag}{stem}" if suffix == "P" else f"{stem}_{suffix}"  # noqa: E731

        demo = read(year, f("DEMO"), ["RIAGENDR", "RIDAGEYR"])
        bmx = read(year, f("BMX"), ["BMXBMI"])
        bpq = read(year, f("BPQ"), ["BPQ020", "BPQ080"])
        mcq = read(year, f("MCQ"), ["MCQ160B", "MCQ160C", "MCQ160E"])
        smq = read(year, f("SMQ"), ["SMQ020"])
        paq = read(year, f("PAQ"), ["PAQ650", "PAQ665"])
        huq = read(year, f("HUQ"), ["HUQ010"])
        ghb = read(year, f("GHB"), ["LBXGH"])
        glu = read(year, f("GLU"), ["LBXGLU"])
        diq = read(year, f("DIQ"), ["DIQ010", "DIQ050", "DIQ070"])

        df = demo
        for other in (bmx, bpq, mcq, smq, paq, huq, ghb, glu, diq):
            df = df.merge(other, on="SEQN", how="left")
        df["cycle"] = year
        parts.append(df)

    df = pd.concat(parts, ignore_index=True)
    df = df[df["RIDAGEYR"] >= 20]

    on_meds = (yesno(df["DIQ050"]) == 1.0) | (yesno(df["DIQ070"]) == 1.0)
    lab_pos = (df["LBXGH"] >= 6.5) | (df["LBXGLU"] >= 126)
    has_lab = df["LBXGH"].notna() | df["LBXGLU"].notna()
    told = df["DIQ010"] == 1.0

    positive = on_meds | lab_pos
    # Ambiguous: told diabetic, but labs clean / absent and no meds -> drop.
    ambiguous = told & ~positive
    # Negative needs biochemical evidence, not just "no answer".
    keep = positive | (has_lab & ~ambiguous)

    out = pd.DataFrame({
        "gender": df["RIAGENDR"].map({1.0: 1.0, 2.0: 0.0}),
        "age": df["RIDAGEYR"],
        "bmi": df["BMXBMI"],
        "hypertension": yesno(df["BPQ020"]),
        "heart_disease": any_yes(df, ["MCQ160B", "MCQ160C", "MCQ160E"]),
        "smoking_history": yesno(df["SMQ020"]),
        "high_chol": yesno(df["BPQ080"]),
        "physical_activity": any_yes(df, ["PAQ650", "PAQ665"]),
        "general_health": df["HUQ010"].where(df["HUQ010"].isin([1, 2, 3, 4, 5])),
        "target": positive.astype(int),
    })[keep]

    print(f"diabetes: {len(df)} adults -> {len(out)} labeled "
          f"({int(ambiguous.sum())} ambiguous self-report dropped, "
          f"{int((~has_lab & ~positive).sum())} lab-less dropped)")
    print(f"  positive rate {out['target'].mean():.3f}")
    return out


def build_liver() -> pd.DataFrame:
    demo = read("2017", "P_DEMO", ["RIAGENDR", "RIDAGEYR"])
    lux = read("2017", "P_LUX", ["LUAXSTAT", "LUXCAPM", "LUXSMED"])
    bio = read("2017", "P_BIOPRO", [
        "LBXSTB", "LBXSAPSI", "LBXSATSI", "LBXSASSI", "LBXSTP", "LBXSAL", "LBXSGB",
    ])

    df = demo.merge(lux, on="SEQN", how="inner").merge(bio, on="SEQN", how="left")
    df = df[(df["RIDAGEYR"] >= 18) & (df["LUAXSTAT"] == 1.0) & df["LUXCAPM"].notna()]

    labs = ["LBXSTB", "LBXSAPSI", "LBXSATSI", "LBXSASSI", "LBXSTP", "LBXSAL"]
    df = df[df[labs].notna().any(axis=1)]

    out = pd.DataFrame({
        "age": df["RIDAGEYR"],
        "gender": df["RIAGENDR"].map({1.0: 1.0, 2.0: 0.0}),
        "total_bilirubin": df["LBXSTB"],
        "alkaline_phosphotase": df["LBXSAPSI"],
        "alamine_aminotransferase": df["LBXSATSI"],
        "aspartate_aminotransferase": df["LBXSASSI"],
        "total_proteins": df["LBXSTP"],
        "albumin": df["LBXSAL"],
        "albumin_and_globulin_ratio": df["LBXSAL"] / df["LBXSGB"],
        "target": (df["LUXCAPM"] >= 274.0).astype(int),
    })

    print(f"liver: {len(out)} adults with complete FibroScan + labs")
    print(f"  positive rate {out['target'].mean():.3f} (CAP >= 274 dB/m)")
    return out


def main() -> None:
    diabetes = build_diabetes()
    diabetes.to_csv(OUT / "nhanes_diabetes.csv", index=False)
    liver = build_liver()
    liver.to_csv(OUT / "nhanes_liver.csv", index=False)
    print(f"wrote {OUT / 'nhanes_diabetes.csv'} ({len(diabetes)} rows)")
    print(f"wrote {OUT / 'nhanes_liver.csv'} ({len(liver)} rows)")


if __name__ == "__main__":
    main()
