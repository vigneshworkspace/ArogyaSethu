#!/bin/sh
# Fetch NHANES XPT files — new CDC layout only:
#   https://wwwn.cdc.gov/Nchs/Data/Nhanes/Public/<year>/DataFiles/<file>.xpt
# Validates SAS XPT magic bytes; CDC serves HTTP 200 HTML on missing files.
set -u
BASE="https://wwwn.cdc.gov/Nchs/Data/Nhanes/Public"
DEST="$(cd "$(dirname "$0")" && pwd)/data/nhanes"

fetch() {
  year="$1"; f="$2"
  dir="$DEST/$year"
  mkdir -p "$dir"
  out="$dir/$f.xpt"
  if [ -s "$out" ] && head -c 13 "$out" | grep -q "HEADER RECORD"; then
    echo "SKIP  $year/$f (valid, exists)"; return 0
  fi
  curl -fsSL --retry 2 -o "$out" "$BASE/$year/DataFiles/$f.xpt" || { rm -f "$out"; echo "FAIL  $year/$f (http)"; return 1; }
  if head -c 13 "$out" | grep -q "HEADER RECORD"; then
    echo "OK    $year/$f ($(wc -c < "$out") bytes)"
  else
    rm -f "$out"; echo "FAIL  $year/$f (not XPT)"; return 1
  fi
}

FAILED=0

# 2013-2014 (H) — diabetes
for f in DEMO_H BMX_H BPQ_H MCQ_H SMQ_H PAQ_H HUQ_H GHB_H GLU_H DIQ_H; do
  fetch 2013 "$f" || FAILED=$((FAILED+1))
done

# 2015-2016 (I) — diabetes + kidney
for f in DEMO_I BMX_I BPQ_I MCQ_I SMQ_I PAQ_I HUQ_I GHB_I GLU_I DIQ_I BIOPRO_I CBC_I ALB_CR_I; do
  fetch 2015 "$f" || FAILED=$((FAILED+1))
done

# 2017-2018 (J) — kidney
for f in DEMO_J BMX_J BPQ_J MCQ_J DIQ_J BIOPRO_J CBC_J ALB_CR_J; do
  fetch 2017 "$f" || FAILED=$((FAILED+1))
done

# 2017-Mar2020 pre-pandemic (P_) — diabetes + liver (P_LUX = FibroScan elastography)
for f in P_DEMO P_BMX P_BPQ P_MCQ P_SMQ P_PAQ P_HUQ P_GHB P_GLU P_DIQ P_BIOPRO P_LUX; do
  fetch 2017 "$f" || FAILED=$((FAILED+1))
done

echo "----"
echo "failures: $FAILED"
du -sh "$DEST" 2>/dev/null
find "$DEST" -name "*.xpt" | wc -l
