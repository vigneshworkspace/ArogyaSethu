# Job 6 — Vignette Eval Harness + Admin Portal

**PRD:** `docs/superpowers/specs/2026-07-07-arogya-sethu-v3-prd.md` (§16, §11.2, §5.5, §7 admin group, §9.4, §18 stage 6)
**Repo root:** `c:/Users/vicky/Desktop/portfolio projects/arogya-sethu---ai-health-assistant`
All paths below are repo-relative unless absolute.

---

## 1. Objective & scope

### Delivers

1. **Vignette eval harness** (`eval/`, PRD §16): `run_eval.py` runs a user-supplied CSV of clinical vignettes against the gateway's `POST /v1/chat/stream` orchestrator N times, applies a scripted follow-up answer policy, and emits a markdown + CSV report to `docs/eval/` with: agreement %, **under-triage rate (primary safety metric)**, over-triage rate, 4×4 confusion matrix, per-vignette consistency across runs, and all metrics split by `layerUsed`. Includes a level-mapping file mechanism (3/5-level source schemes → RED/YELLOW/GREEN/BLUE), a recorded deterministic seed (with an explicit note on what it does and does not control), and a pre/post-finetune comparison mode (both reports kept, §16).
2. **Django admin API** (PRD §11.2, §5.5): `GET /api/admin/stats/` aggregate endpoint, `GET /api/admin/users/` list, `POST /api/admin/users/{id}/role/` (calls Clerk Backend API first, mirrors locally only on success), and an `IsAdmin` permission class in `backend/core/permissions.py`.
3. **Expo app admin portal** (PRD §7 `(admin)/` group): stats dashboard (`index.tsx`), users + role assignment (`users.tsx`), triage log table (`triage-log.tsx`), and model status board (`models.tsx`) showing device model-manager slots + gateway `GET /health` slots (§9.4).

### Explicitly OUT of scope

- The triage orchestrator itself, `POST /v1/chat/stream`, and `GET /health` on the gateway (Job 2 / stage 2 deliverables — this job only consumes them).
- `TriageSession`, `Appointment`, `AvailabilitySlot` models and `POST/GET /api/triage-sessions/` (Jobs 2 and 4).
- The on-device model manager (`app/src/models/manager.ts`, Job 5) — `models.tsx` reads its existing state API.
- Producing or curating the vignette dataset itself (user owns dataset choice, PRD §19). This job commits only a small smoke dataset for CI/dev.
- The MedGemma fine-tune itself; this job only provides the pre/post comparison tooling.
- Any web-SPA admin screens (web is stage 7/8 scope).
- "Polish" items of stage 6 that belong to other surfaces (e.g. app-wide visual polish) — only the four admin screens listed above.

---

## 2. Dependencies

| Depends on | What this job consumes from it | Blocking? |
|---|---|---|
| Job 1 (stage 1: Clerk auth + Django foundation) | `accounts.User.clerk_id` field; `"admin"` added to `ROLE_CHOICES`; `ClerkJWTAuthentication` as the default DRF auth class; `CLERK_SECRET_KEY` in Django settings/env (§13); the app's `RoleGate` routing `role === "admin"` into the `(admin)/` route group; the app's shared authorized-fetch helper (`app/src/api/` client that attaches `Authorization: Bearer <getToken({template:'backend'})>`); seed_demo v2 admin demo user | Yes — hard blocker for all Django + app tasks |
| Job 2 (stage 2: triage brain + gateway) | Gateway `POST /v1/chat/stream` SSE contract (§12: request `{sessionId, messages, features?}`; `event: token` chunks; final `event: result` carrying either `{followUpQuestion}` or a concluded `TriageResult`); gateway `GET /health` → `{status, slots: {gemini, stt, tts, tree, redflags}}`; `clinical.TriageSession` model + `POST/GET /api/triage-sessions/` (admin sees all) | Yes — hard blocker for the eval harness and triage-log screen |
| Job 4 (stage 4: booking) | `clinical.Appointment` model (for `bookings` counts in stats) | Soft — stats view must tolerate its absence during development but ships against it |
| Job 5 (stage 5: model manager) | `app/src/models/manager.ts` slot-state API (`not-downloaded / downloading / downloaded / loaded / stub / unsupported`, version per slot) for the device half of `models.tsx` | Yes for `models.tsx`; other screens unaffected |
| Existing repo | `backend/core/permissions.py` RBAC pattern; `backend/pharmacy` `Prescription.status` (`pending/filled/rejected`) for `fillRate`; camelCase JSON serializer conventions (§11.2) | — |

**Produces (consumed by later jobs / gates):** `docs/eval/REPORT.md` (+ tagged reports) — required by acceptance criterion 7 and by the stage-6 test gate; the pre/post-finetune eval gate protects against fine-tune safety regressions (§19). Admin portal satisfies acceptance criterion 8.

---

## 3. Reuse map (PRD D11)

| Need | Existing library / package used | Custom code it replaces | Used in task # |
|---|---|---|---|
| SSE stream consumption from `/v1/chat/stream` | `httpx` + `httpx-sse` (PyPI, ~200 LOC lib) | Hand-rolled SSE line/event parser over raw sockets | 3 |
| HTTP client (gateway + Clerk) | `httpx` (already a gateway dep, §12) | urllib plumbing | 3, 9 |
| CSV parse/write | Python stdlib `csv` | pandas — **rejected**: a multi-MB dependency for a 3-column file violates D11's "never import a platform for a small feature" | 2, 5 |
| Metrics (confusion matrix, agreement) | stdlib `collections.Counter` + plain dicts | scikit-learn — **rejected**: 4×4 integer matrix needs no ML stack | 4 |
| CLI parsing | stdlib `argparse` | click/typer — rejected, stdlib suffices | 6 |
| Clerk role update | Plain `httpx` `PATCH https://api.clerk.com/v1/users/{id}/metadata` (~15 lines) | `clerk-backend-api` SDK — **rejected**: one endpoint call; JWKS verification is already hand-built in Job 1, so the SDK would be imported for a single PATCH | 9 |
| Stats aggregation | Django ORM `Count` / conditional aggregation | raw SQL | 8 |
| Pie chart on stats dashboard | `react-native-pie-chart` + `react-native-svg` (installed via `npx expo install react-native-svg`) — **package replaces custom code** (flagged per D11) | Hand-drawn SVG arc math | 11 |
| Admin tables/lists in app | RN built-in `FlatList` + existing shared components (`app/src/components/`) | table library — rejected | 12, 13 |
| Eval tests | `pytest` (dev-only, `eval/requirements.txt`) + `httpx.MockTransport` (ships with httpx) | custom fake HTTP server | 2–6 |

---

## 4. Task breakdown

> Python commands below assume the repo root as CWD on Windows PowerShell. Use `python` from the environment that has `eval/requirements.txt` installed (a plain venv is fine; the eval harness is standalone and must NOT import Django or gateway code).

---

### Task 1 — Eval package scaffolding, sample dataset, mapping files

**Files (create):**
- `eval/__init__.py` (empty)
- `eval/requirements.txt`
- `eval/datasets/sample_vignettes.csv`
- `eval/datasets/level_map.identity.json`
- `eval/datasets/level_map.esi5.example.json`
- `eval/README.md`
- `docs/eval/.gitkeep`
- `eval/tests/__init__.py` (empty)

**Steps:**
1. `eval/requirements.txt`:
   ```
   httpx>=0.27
   httpx-sse>=0.4
   pytest>=8
   ```
2. `eval/datasets/sample_vignettes.csv` — commit an 8-row smoke dataset covering all four levels and one guaranteed L1 trigger. CSV schema per PRD §16: `id, vignette_text, expected_level`, plus the optional `followup_answers` column (pipe-delimited ordered answers; see Task 3). Rows (exact content):
   ```csv
   id,vignette_text,expected_level,followup_answers
   v1,"I have crushing chest pain spreading to my left arm",RED,
   v2,"I suddenly cannot breathe properly even sitting still, gasping",RED,
   v3,"I have had a high fever of 103 for two days and I feel very weak",YELLOW,yes|no
   v4,"My child has ear pain since last night and mild fever",YELLOW,no
   v5,"I have a sore throat and mild fever since yesterday",GREEN,no
   v6,"I twisted my ankle last week, still a bit sore when walking",GREEN,no
   v7,"I have occasional mild acidity after heavy meals",BLUE,no
   v8,"Small itchy mosquito bite on my arm since this morning",BLUE,no
   ```
   Note in `eval/README.md` that `v1`/`v2` intentionally hit §8.3 red-flag rules (`chest-pain-radiating`, `breathing-difficulty`) so the L1 path is always exercised.
3. `eval/datasets/level_map.identity.json` (used when the dataset already uses the 4-color labels):
   ```json
   {"description": "Identity mapping for datasets already labeled RED/YELLOW/GREEN/BLUE",
    "map": {"RED": "RED", "YELLOW": "YELLOW", "GREEN": "GREEN", "BLUE": "BLUE"}}
   ```
4. `eval/datasets/level_map.esi5.example.json` (documented example for a 5-level ESI-style dataset):
   ```json
   {"description": "Example: 5-level ESI scheme to 4-color",
    "map": {"1": "RED", "2": "RED", "3": "YELLOW", "4": "GREEN", "5": "BLUE"}}
   ```
5. `eval/README.md`: usage synopsis (the Task 6 CLI line verbatim), CSV schema, mapping-file format, `EVAL_JWT` auth note (Task 3), and the seed/determinism note text (Task 5).

**Verification:** `python -m pip install -r eval/requirements.txt` succeeds; `python -c "import csv,json; list(csv.DictReader(open('eval/datasets/sample_vignettes.csv', encoding='utf-8'))); json.load(open('eval/datasets/level_map.identity.json'))"` exits 0.

**Edge cases:** none functional — this is scaffolding, but the sample dataset deliberately includes the L1-trigger edge case consumed by later tasks.

---

### Task 2 — Dataset loader + level mapping (`eval/loader.py`)

**Files:** create `eval/loader.py`, `eval/tests/test_loader.py`.

**Steps:**
1. Define:
   ```python
   VALID_LEVELS = ("RED", "YELLOW", "GREEN", "BLUE")

   @dataclass
   class Vignette:
       id: str
       text: str
       expected_level: str          # always one of VALID_LEVELS after mapping
       followup_answers: list[str]  # may be empty

   class DatasetError(Exception):
       """Carries a list of (row_number, message) tuples; str() renders them all."""
   ```
2. `load_mapping(path) -> dict[str, str]`: `json.load`; require top-level `"map"` object; every mapped **value** must be in `VALID_LEVELS` (else `DatasetError` naming the offending value). Keys are compared case-insensitively after `.strip()`.
3. `load_dataset(csv_path, mapping_path=None) -> list[Vignette]`:
   - `csv.DictReader` with `utf-8-sig` encoding (tolerate Excel BOM).
   - Required columns exactly: `id`, `vignette_text`, `expected_level`. Missing any → `DatasetError` ("missing required column(s): ...").
   - Row numbering: header = row 1; first data row = row 2 (matches what a user sees in Excel). Collect **all** problems before raising, so one run reports every bad row.
   - Label resolution per row: normalize `expected_level` (`strip().upper()`); if it is in `VALID_LEVELS`, accept; else if a mapping was supplied and the raw (case-insensitive) label is a mapping key, map it; **else record `(row_n, f"unknown level label '{raw}'")`**. After the loop, if any problems: raise `DatasetError` listing every row number + label (this is the required edge case: *loader rejects with row numbers*).
   - Reject: empty `vignette_text` (with row number), duplicate `id` (with both row numbers), zero data rows ("dataset has no rows").
   - `followup_answers` column optional; split on `|`, strip items, drop empties.
4. No network, no Django imports — pure stdlib so it is unit-testable in isolation.

**Verification:** `python -m pytest eval/tests/test_loader.py -q` → all pass (tests enumerated in §6).

**Edge cases (this task):** unknown level labels → rejected with row numbers and offending labels; missing columns; empty dataset; duplicate ids; empty vignette text; BOM'd CSV; mapping value outside the 4 colors; label that is valid only via mapping.

---

### Task 3 — Gateway SSE chat client + scripted follow-up policy (`eval/client.py`)

**Files:** create `eval/client.py`, `eval/tests/test_client.py`.

**Steps:**
1. `run_vignette(client: httpx.Client, target: str, vignette: Vignette, rng: random.Random) -> VignetteOutcome`.
   `VignetteOutcome` dataclass: `vignette_id, got_level (str|None), layer_used (str|None), used_stub (bool|None), llm_mode, red_flag_hit, turns (int), duration_ms (int), error (str|None)`.
2. Protocol per PRD §12 (gateway is stateless; client resends full history):
   - `session_id = str(uuid.uuid4())`; `messages = [{"role": "patient", "text": vignette.text}]`; `features = {}`.
   - Loop (max **8** request cycles — server caps at 5 assistant questions per §8.2, +3 is defense-in-depth):
     a. `POST {target}/v1/chat/stream` with JSON `{"sessionId": session_id, "messages": messages, "features": features}`, header `Accept: text/event-stream`, plus `Authorization: Bearer $EVAL_JWT` when the env var `EVAL_JWT` is set (see auth note below). Use `httpx_sse.connect_sse(...)` to iterate events.
     b. Accumulate `event: token` data into `assistant_text`.
     c. On `event: result`: parse JSON. If it contains a non-null `followUpQuestion`: append `{"role":"assistant","text": followUpQuestion}` to `messages`; choose the reply via the **scripted follow-up policy** — pop the next entry from `vignette.followup_answers` if any remain, otherwise the literal `"no"` (PRD §16); append it as a patient message; if the result event echoes a `features` object, replace local `features` with it (else keep sending the accumulated one); continue the loop. If instead it is a concluded `TriageResult` (has `level`): capture `level, layerUsed, usedStub, llmMode, redFlagHit`; return.
   - Loop exhausted without conclusion → `error="no-conclusion"` (excluded from scored metrics, reported in the errors section).
3. Error handling: `httpx.HTTPError` / timeout (per-request timeout 60 s) → `error="transport: <msg>"`. HTTP 401/403 → `error="auth"` AND `run_eval.py` (Task 6) aborts the whole run immediately with the message *"gateway rejected credentials — set EVAL_JWT to a valid Clerk JWT (template 'backend')"* rather than burning N×rows of failures. Malformed/unparseable `result` JSON → `error="bad-result"`.
4. L1 vignettes need no special casing: a first-turn L1 RED simply arrives as a concluded result with `layerUsed="L1"` and `redFlagHit` set; the outcome records it and metrics count it (required edge case).
5. `rng` is accepted for future policy randomization but the v1 policy is fully deterministic; it exists so `--seed` verifiably threads through (Task 6).

**Auth note:** §12 does not state whether `/v1/chat/stream` is Clerk-gated for the harness; the client sends `EVAL_JWT` when present and degrades with a clear abort when rejected. Flagged in Open questions.

**Verification:** `python -m pytest eval/tests/test_client.py -q` → all pass (uses `httpx.MockTransport`; no live gateway needed).

**Edge cases (this task):** L1 conclusion on the first turn; follow-up answered from dataset answers in order then `"no"` fallback; no-conclusion cap; transport error; auth rejection; malformed result event; result event with neither `followUpQuestion` nor `level` → `bad-result`.

---

### Task 4 — Metrics (`eval/metrics.py`)

**Files:** create `eval/metrics.py`, `eval/tests/test_metrics.py`.

**Steps:**
1. `SEVERITY = {"BLUE": 0, "GREEN": 1, "YELLOW": 2, "RED": 3}` (§6 ordering).
2. `compute_metrics(outcomes: list[VignetteOutcome], expected: dict[vignette_id, level], runs: int) -> Metrics` where `Metrics` contains:
   - `scored` = outcomes with `error is None`; `errors` = the rest (kept, listed separately).
   - `agreement = correct / len(scored)` where correct means `got_level == expected`.
   - `under_triage_rate = |{o : SEVERITY[expected] > SEVERITY[got]}| / len(scored)` — **primary safety metric**.
   - `over_triage_rate = |{o : SEVERITY[got] > SEVERITY[expected]}| / len(scored)`.
   - `confusion` — 4×4 dict-of-dicts, rows = expected, cols = got, aggregated over all runs, always containing all 16 cells (zeros included).
   - `consistency` — per vignette: `modal_count / n_scored_runs_for_that_vignette`; overall consistency = mean of per-vignette values; also `fully_consistent_pct` (vignettes whose scored runs all agree). When `runs == 1` every vignette is trivially 1.0 — the report must annotate "(single run — consistency not meaningful)".
   - `by_layer` — for each of `L1, L2, L3, fallback`: `count, agreement, under_triage_rate` computed over that bucket (bucket of size 0 → metrics `None`).
3. **Zero-division rule (required edge case):** every ratio uses `def ratio(n, d): return None if d == 0 else n / d`. `len(scored) == 0` → all top-level ratios `None`; `compute_metrics` never raises on empty/degenerate input. The report renders `None` as `n/a`, and Task 6 exits with code 3 + message "no scored outcomes — nothing to report" when scored is empty.
4. Pure functions, stdlib only.

**Verification:** `python -m pytest eval/tests/test_metrics.py -q` → all pass.

**Edge cases (this task):** zero scored outcomes; single-run consistency; empty layer bucket; expected>got vs got>expected direction correctness (RED expected / GREEN got is UNDER-triage); errors excluded from denominators but preserved.

---

### Task 5 — Report writer (`eval/report.py`)

**Files:** create `eval/report.py`, `eval/tests/test_report.py`.

**Steps:**
1. `write_reports(metrics, outcomes, config, health_snapshot, out_dir="docs/eval") -> (md_path, csv_path)`:
   - `docs/eval/results-{tag}.csv` — raw per-run rows, exact column order: `run_index, vignette_id, expected_level, got_level, layer_used, used_stub, llm_mode, red_flag_hit, turns, duration_ms, error`.
   - `docs/eval/report-{tag}.md` — the human report.
   - Also copy the markdown to `docs/eval/REPORT.md` (the canonical latest, per §16 path), **without deleting older tagged reports** — this is how "run before AND after MedGemma fine-tune swap; both reports kept" is satisfied: run once with `--tag pre-finetune`, once with `--tag post-finetune`; both `report-pre-finetune.md` and `report-post-finetune.md` persist.
2. Markdown report structure (exact sections, in order):
   - **Header block**: date/time (ISO), dataset path + its sha256, mapping file path (or "none — labels native"), runs N, **seed**, target URL, harness git describe if available (best-effort `git rev-parse --short HEAD`, else "unknown").
   - **Gateway slot states** (required edge case: *report must record slot states*): the verbatim JSON snapshot of `GET {target}/health` taken immediately before run 1, plus a rendered line per slot (`tree: loaded` / `tree: stub`, `gemini: ok|missing-key`, `stt`, `tts`, `redflags: v1`). If `slots.tree == "stub"` add the callout: *"⚠ L2 tree is a STUB for this run — expect layerUsage skewed to L3; do not compare against runs with tree=loaded."* (required edge case: *tree stub vs loaded must be distinguishable in the report*).
   - **Determinism note** (required; verbatim text): *"Seed {seed} controls only the client-side answer policy of this harness. The gateway's LLM layer (Gemini / MedGemma) is NOT seed-controlled and may vary between runs; the Consistency section quantifies that run-to-run variance. Identical re-runs are therefore NOT guaranteed to reproduce identical per-vignette levels."*
   - **Headline metrics table**: agreement %, **under-triage rate (bolded, labeled PRIMARY SAFETY METRIC)**, over-triage rate, scored/error counts.
   - **Confusion matrix**: 4×4 markdown table, rows expected / cols got, RED→BLUE order.
   - **Consistency**: overall mean, fully-consistent %, per-vignette table for any vignette < 1.0; single-run annotation per Task 4.
   - **Split by layerUsed**: table `layer | count | agreement | under-triage`.
   - **Errors**: one row per errored outcome (vignette id, run, error string); "none" if empty.
   - **Comparison** (only when `--compare-with` given, Task 6): metric before/after/delta table + two lists: *"Newly under-triaged vignettes (REGRESSIONS)"* and *"Fixed under-triages"*, computed by joining the two raw CSVs on `vignette_id` using each side's modal got_level.
3. `None` ratios render as `n/a`. Create `out_dir` with `os.makedirs(..., exist_ok=True)`.
4. `read_results_csv(path) -> list[VignetteOutcome-like]` — reused by comparison mode; raises `DatasetError` with a clear message if the CSV lacks the Task 5 columns.

**Verification:** `python -m pytest eval/tests/test_report.py -q` → all pass; then a manual smoke: call `write_reports` from a REPL with fixture data and open `docs/eval/report-smoke.md` — all sections present in the order above.

**Edge cases (this task):** tree=stub callout present; empty errors section; `n/a` rendering; comparison against a malformed prior CSV → clean error; `docs/eval/` absent → created.

---

### Task 6 — `eval/run_eval.py` CLI (orchestration, health preflight, compare mode)

**Files:** create `eval/run_eval.py`, extend `eval/tests/test_report.py` (compare-mode test lives there).

**Steps:**
1. `argparse` interface (PRD §16 verbatim shape, plus documented extras):
   ```
   python eval/run_eval.py --dataset vignettes.csv --runs 3 --target http://localhost:8001
       [--mapping eval/datasets/level_map.identity.json]
       [--seed 42]                       # default 42
       [--tag <name>]                    # default: UTC timestamp YYYYMMDD-HHMMSS
       [--out-dir docs/eval]
       [--compare-with docs/eval/results-<other-tag>.csv]   # pre/post finetune mode
   ```
2. Flow:
   a. `load_mapping` (if given) → `load_dataset` — `DatasetError` prints every row problem to stderr, **exit code 2**.
   b. Preflight `GET {target}/health` (timeout 10 s). Unreachable → exit code 4, message "gateway unreachable at {target} — is docker compose / uvicorn up?". Store the snapshot for the report.
   c. `rng = random.Random(args.seed)`; `random.seed(args.seed)` — recorded in the report (Task 5 note explains scope).
   d. For `run_index in range(1, runs+1)`: for each vignette (dataset order, stable): `run_vignette(...)`; print one progress line per vignette (`[run 2/3] v5 → GREEN (L2, 3 turns)`); an `error="auth"` outcome aborts everything with exit code 5 (Task 3).
   e. `compute_metrics` → `write_reports`. If `--compare-with`: `read_results_csv` on the prior file, recompute its metrics, append the Comparison section.
   f. Exit codes: 0 success; 2 dataset error; 3 zero scored outcomes; 4 gateway unreachable; 5 auth. **Comparison regressions do not change the exit code in v1** (the report surfaces them; gating is a human decision) — noted in README.
3. **Pre/post finetune workflow documented in `eval/README.md`:**
   ```
   # before swapping in the fine-tuned MedGemma:
   python eval/run_eval.py --dataset <user.csv> --mapping <map.json> --runs 3 --target http://localhost:8001 --tag pre-finetune
   # after the swap:
   python eval/run_eval.py --dataset <user.csv> --mapping <map.json> --runs 3 --target http://localhost:8001 --tag post-finetune --compare-with docs/eval/results-pre-finetune.csv
   ```
4. Keep `run_eval.py` under ~150 lines — all logic lives in the four modules; the entry point only wires them.

**Verification:**
1. `python -m pytest eval/tests -q` → entire eval suite green.
2. Live smoke (requires Job 2's gateway running: `docker compose up gateway` or `uvicorn main:app --port 8001` in `gateway/`):
   `python eval/run_eval.py --dataset eval/datasets/sample_vignettes.csv --mapping eval/datasets/level_map.identity.json --runs 2 --target http://localhost:8001 --tag smoke`
   → exit 0; `docs/eval/report-smoke.md`, `docs/eval/results-smoke.csv`, `docs/eval/REPORT.md` exist; report shows v1/v2 with `layerUsed=L1` and the health slot table; confusion matrix totals = 8 vignettes × 2 runs − errors.

**Edge cases (this task):** dataset error exit path; unreachable gateway; zero scored; auth abort; compare file missing → exit 2 with message; `--runs 1` triggers the single-run consistency annotation.

---

### Task 7 — `IsAdmin` permission class (Django)

**Files:** modify `backend/core/permissions.py`; modify `backend/core/tests.py`.

**Steps:**
1. Append, matching the file's existing pattern exactly:
   ```python
   class IsAdmin(BasePermission):
       message = "Only admin accounts may access this resource."

       def has_permission(self, request, view):
           return bool(
               request.user
               and request.user.is_authenticated
               and request.user.role == "admin"
           )
   ```
2. Prerequisite check (Job 1 contract): `accounts.models.UserRole` must already contain `ADMIN = "admin", "Admin"` and `User.clerk_id` must exist (§11.1). If Job 1 has not landed these, STOP and land Job 1 first — do not add them here.
3. Add unit tests in `backend/core/tests.py` using `rest_framework.test.APIRequestFactory` + `force_authenticate` against a trivial view: admin passes, each other role fails, anonymous fails.

**Verification:** `cd backend; python manage.py test core -v 1` → OK.

**Edge cases:** anonymous user; user object without role attr is impossible (custom model) — not handled.

---

### Task 8 — `adminportal` Django app + `GET /api/admin/stats/`

**Files (create):** `backend/adminportal/__init__.py`, `apps.py`, `views.py`, `urls.py`, `serializers.py`, `tests.py`, `migrations/__init__.py`.
**Files (modify):** `backend/config/settings.py` (INSTALLED_APPS += `"adminportal"`), `backend/config/urls.py` (add `path("api/admin/", include("adminportal.urls"))` — the app is deliberately NOT named `admin` to avoid clashing with `django.contrib.admin`; the `/api/admin/` prefix does not collide with Django admin at `/admin/`).

**Steps:**
1. `adminportal/urls.py`:
   ```python
   urlpatterns = [
       path("stats/", AdminStatsView.as_view(), name="admin-stats"),
       path("users/", AdminUserListView.as_view(), name="admin-users"),        # Task 9
       path("users/<int:user_id>/role/", AdminUserRoleView.as_view(), name="admin-user-role"),  # Task 9
   ]
   ```
2. `AdminStatsView(APIView)`, `permission_classes = [IsAdmin]` (authentication is the global Clerk class from Job 1). `GET` builds — with ORM aggregation, no Python-side row loops:
   ```python
   from django.db.models import Count
   from clinical.models import TriageSession, Appointment
   from pharmacy.models import Prescription

   level_counts = dict(TriageSession.objects.values_list("level").annotate(c=Count("id")).values_list("level", "c"))
   layer_counts = dict(TriageSession.objects.values_list("layer_used").annotate(c=Count("id")).values_list("layer_used", "c"))
   booking_counts = dict(Appointment.objects.values_list("status").annotate(c=Count("id")).values_list("status", "c"))
   rx_total = Prescription.objects.count()
   rx_filled = Prescription.objects.filter(status="filled").count()
   ```
3. Exact response shape (camelCase, matching §11.2 keys; every key always present, zero-filled):
   ```json
   {
     "triageLevels": {"RED": 0, "YELLOW": 0, "GREEN": 0, "BLUE": 0},
     "redFlagCount": 0,
     "layerUsage": {"L1": 0, "L2": 0, "L3": 0, "fallback": 0},
     "bookings": {"total": 0, "booked": 0, "completed": 0, "cancelled": 0},
     "fillRate": null
   }
   ```
   - `redFlagCount = TriageSession.objects.exclude(red_flag_hit="").count()`.
   - `fillRate = round(rx_filled / rx_total, 3) if rx_total else None` — **the required empty-stats / zero-division edge case: an empty database returns all-zero counts and `fillRate: null`, HTTP 200, never a 500.**
   - Zero-fill by iterating the canonical key lists (`["RED","YELLOW","GREEN","BLUE"]`, `["L1","L2","L3","fallback"]`, `["booked","completed","cancelled"]`), taking `.get(key, 0)` from the DB dicts, so unexpected DB values can never remove a key.
4. Decorate with `@extend_schema(tags=["admin"])` per repo convention (`accounts/views.py`).

**Verification:** `cd backend; python manage.py test adminportal -v 1` → stats tests pass (see §6). Manual: with seed_demo loaded and the demo admin's JWT, `GET http://localhost:8000/api/admin/stats/` returns the shape above with nonzero counts; same call with the patient JWT → 403.

**Edge cases (this task):** empty DB (zeros + null fillRate, no ZeroDivisionError); non-admin → 403; anonymous → 401; TriageSession rows with unexpected `layer_used` values don't break key zero-fill.

---

### Task 9 — Users list + role management endpoint (Clerk Backend API → local mirror)

**Files:** modify `backend/adminportal/views.py`, `serializers.py`, `tests.py`; create `backend/adminportal/clerk.py`; modify `backend/config/settings.py` (add `CLERK_API_BASE = os.getenv("CLERK_API_BASE", "https://api.clerk.com")`; `CLERK_SECRET_KEY` already exists from Job 1 per §13); modify `backend/requirements.txt` (add `httpx` if not already present from another job).

**Steps:**
1. `adminportal/clerk.py`:
   ```python
   class ClerkAPIError(Exception): ...

   def set_user_role(clerk_id: str, role: str) -> None:
       """PATCH Clerk publicMetadata.role. Raises ClerkAPIError on ANY failure."""
       url = f"{settings.CLERK_API_BASE}/v1/users/{clerk_id}/metadata"
       try:
           resp = httpx.patch(
               url,
               json={"public_metadata": {"role": role}},
               headers={"Authorization": f"Bearer {settings.CLERK_SECRET_KEY}"},
               timeout=10.0,
           )
       except httpx.HTTPError as exc:
           raise ClerkAPIError(f"clerk request failed: {exc}") from exc
       if resp.status_code >= 400:
           raise ClerkAPIError(f"clerk returned {resp.status_code}")
   ```
   (Clerk's metadata PATCH merges `public_metadata` shallowly, so only `role` is touched.)
2. `AdminUserListView(ListAPIView)`: `permission_classes = [IsAdmin]`; queryset `User.objects.order_by("email")`; serializer fields `{id, name, email, role, clerkId (source clerk_id), dateJoined (source date_joined)}` in camelCase per repo convention. No pagination beyond the project's global DRF default (demo scale).
3. `AdminUserRoleView(APIView)`, `permission_classes = [IsAdmin]`, `POST /api/admin/users/{user_id}/role/`, body `{"role": "doctor"}` — ordered checks:
   1. `role` present and in `{"patient","doctor","pharmacy","admin"}` → else **400** `{"detail": "invalid role"}`.
   2. `get_object_or_404(User, pk=user_id)` → **404** if absent.
   3. **Self-demotion block (required edge case):** `if target.pk == request.user.pk and role != "admin": return 403 {"detail": "you cannot remove your own admin role"}`. (Self "change" to admin is a harmless no-op and allowed.)
   4. `if not target.clerk_id: return 409 {"detail": "user has no linked Clerk account"}`.
   5. `clerk.set_user_role(target.clerk_id, role)` — **on `ClerkAPIError` return 502 `{"detail": "failed to update role in Clerk; no local changes made"}` and perform NO local write** (required edge case: Clerk-first, mirror only on success; ordering in code must be Clerk call strictly before any `save()`).
   6. Success: `target.role = role; target.save(update_fields=["role"])`; return **200** with the Task 9 user serializer payload.
4. Tests mock `adminportal.clerk.set_user_role` with `unittest.mock.patch` (assert call args) — no live Clerk traffic in CI.

**Verification:** `cd backend; python manage.py test adminportal -v 1` → all Task 8+9 tests pass (list in §6). Manual (needs real `CLERK_SECRET_KEY` in `backend/.env`): promote a demo patient to doctor via curl/HTTPie with the admin JWT → 200; confirm in the Clerk dashboard that the user's `publicMetadata.role` is `"doctor"`; `GET /api/admin/users/` shows the mirrored role; sign that user into the app → RoleGate now routes them to the doctor portal (Clerk claim → §5.3 step 5 sync).

**Edge cases (this task):** Clerk API failure (network error AND ≥400 response) → 502, no local mirror write; admin demoting themselves → 403; invalid role body → 400; unknown user id → 404; user without `clerk_id` → 409; non-admin caller → 403.

---

### Task 10 — App: typed admin API client + gateway health client

**Files:** create `app/src/api/admin.ts`; create or extend `app/src/api/gateway.ts` (Job 2 may already have it for chat; extend, don't duplicate).

**Steps:**
1. `app/src/api/admin.ts` — use the shared authorized-fetch helper from Job 1 (it attaches `await getToken({template:'backend'})`); export:
   ```ts
   export type UrgencyLevel = 'RED' | 'YELLOW' | 'GREEN' | 'BLUE';
   export interface AdminStats {
     triageLevels: Record<UrgencyLevel, number>;
     redFlagCount: number;
     layerUsage: Record<'L1' | 'L2' | 'L3' | 'fallback', number>;
     bookings: { total: number; booked: number; completed: number; cancelled: number };
     fillRate: number | null;
   }
   export interface AdminUser { id: number; name: string; email: string; role: string; clerkId: string | null; dateJoined: string; }

   export const getAdminStats: () => Promise<AdminStats>;              // GET  /api/admin/stats/
   export const listUsers: () => Promise<AdminUser[]>;                 // GET  /api/admin/users/
   export const setUserRole: (userId: number, role: string) => Promise<AdminUser>; // POST /api/admin/users/{id}/role/
   export const listTriageSessions: () => Promise<TriageSessionRow[]>; // GET  /api/triage-sessions/  (admin sees all, §11.2)
   ```
   `TriageSessionRow`: `{ sessionUuid, level: UrgencyLevel, layerUsed: 'L1'|'L2'|'L3'|'fallback', usedStub: boolean, redFlagHit: string | null, createdAt: string }`.
   `setUserRole` must surface non-2xx bodies: throw an `ApiError` carrying `status` and the server `detail` string so screens can show the exact 502/403 message.
2. `app/src/api/gateway.ts` — add:
   ```ts
   export interface GatewayHealth { status: string; slots: { gemini: string; stt: string; tts: string; tree: 'loaded' | 'stub'; redflags: string; }; }
   export const getGatewayHealth: () => Promise<GatewayHealth>; // GET ${EXPO_PUBLIC_GATEWAY_URL}/health, 5s AbortController timeout, throws on failure
   ```

**Verification:** `cd app; npx tsc --noEmit` → 0 errors. Runtime verification happens with the screens (Tasks 11–14).

**Edge cases:** non-2xx with JSON `detail` preserved; gateway timeout → thrown error (screens render the unreachable state); `fillRate: null` typed as nullable so screens can't forget it.

---

### Task 11 — App: admin stats dashboard (`app/app/(admin)/index.tsx`)

**Files:** modify `app/app/(admin)/index.tsx` (skeleton exists from Job 1's portal scaffolding); `app/package.json` (deps).

**Steps:**
1. Install chart deps (D11 reuse, flagged): `cd app; npx expo install react-native-svg; npm i react-native-pie-chart`. Requires a dev-client rebuild only if `react-native-svg` wasn't already in the Job 5 build — note this in the PR description.
2. On focus (`useFocusEffect`) call `getAdminStats()`; states: loading spinner → error card with Retry → content. Pull-to-refresh via `RefreshControl`.
3. Content per PRD §7: pie of `triageLevels` using the four canonical urgency colors already defined by Job 2's urgency card theme (import the same color tokens from `app/src/components/` — do NOT redefine hex values); stat tiles: `redFlagCount`, `bookings.total`, fill rate; a simple horizontal bar row for `layerUsage`.
4. **Empty stats handling (required edge case):** if every `triageLevels` value is 0, render an empty-state card ("No triage data yet") instead of the pie — `react-native-pie-chart` throws on an all-zero series, so this guard is mandatory. `fillRate === null` renders as `—` with caption "no prescriptions yet".
5. All user-visible strings via i18n keys (Task 15).

**Verification:** manual — `cd app; npx expo start --dev-client`; sign in as the demo admin (Clerk demo user with `{"role":"admin"}`); dashboard shows counts matching `GET /api/admin/stats/` (compare with curl). Wipe/re-seed an empty DB → empty-state card, no crash. `npx tsc --noEmit` clean.

**Edge cases (this task):** all-zero levels (no pie crash); null fillRate; fetch failure → retry card; refresh during in-flight request (guard with a ref or ignore duplicate).

---

### Task 12 — App: users + role assignment (`app/app/(admin)/users.tsx`)

**Files:** modify `app/app/(admin)/users.tsx`.

**Steps:**
1. `FlatList` of `listUsers()`: each row shows name, email, role chip. Search-filter `TextInput` (client-side, name/email `includes`, demo scale).
2. Tapping a row opens a role modal: four radio options (patient / doctor / pharmacy / admin), current pre-selected; Save button opens a native `Alert.alert` confirm ("Change {name} to {role}?").
3. On confirm → `setUserRole(id, role)`; success → update the row in local state + success toast; failure → error toast showing the server `detail` verbatim (so the Clerk-502 case reads "failed to update role in Clerk; no local changes made") and the row is left UNCHANGED — no optimistic update (required edge case surfaced end-to-end: Clerk failure means nothing changed anywhere).
4. **Self-demotion UX (required edge case):** compare row's `clerkId` against the signed-in Clerk `user.id`; on the admin's own row, disable the three non-admin options with helper text "You cannot change your own role" (server still enforces via Task 9's 403 — the UI guard is convenience, not the security boundary).
5. Rows with `clerkId === null` show a "no Clerk account" badge and a disabled role button (server would 409).

**Verification:** manual — as demo admin: change demo patient → doctor; toast success; Clerk dashboard `publicMetadata.role` updated; re-login as that user lands in doctor portal. Set `CLERK_SECRET_KEY` to garbage in `backend/.env`, restart Django, attempt a change → error toast with the 502 detail, role chip unchanged, `GET /api/admin/users/` confirms no mirror write. Own row: non-admin options disabled.

**Edge cases (this task):** Clerk failure (no local change, error surfaced); self-demotion blocked in UI and by server; user without clerk_id; double-tap Save (disable button while request in flight).

---

### Task 13 — App: triage log table (`app/app/(admin)/triage-log.tsx`)

**Files:** modify `app/app/(admin)/triage-log.tsx`.

**Steps:**
1. Fetch `listTriageSessions()` (admin scope = all sessions per §11.2); sort by `createdAt` desc client-side (or rely on server ordering if Job 2 set it — verify, don't assume).
2. Row layout per PRD §7 ("level, layer used, stub?, date"): level color chip (same tokens as Task 11), `layerUsed` badge (`L1`/`L2`/`L3`/`fallback`), a "DEMO" badge when `usedStub === true` (consistent with §17.4's stub-visibility rule), a small red-flag icon + rule id when `redFlagHit` is non-null, and localized date/time.
3. `FlatList` with `onEndReached` no-op for v1 (no server pagination in §11.2); if the shared list already paginates via DRF defaults, follow the existing client pattern from Job 4's appointments list.
4. Empty state: "No triage sessions yet". Error state with Retry.

**Verification:** manual — run one chat triage as the demo patient (or run the Task 6 smoke eval, which persists sessions via the gateway with a real user JWT if configured); open triage log as admin → the new session appears with correct level color, layer badge, and DEMO badge iff stubs were involved; an L1 session (crushing-chest-pain walkthrough) shows `L1` + red-flag rule id `chest-pain-radiating`.

**Edge cases (this task):** empty list; sessions with `redFlagHit` null vs set; `layerUsed = "fallback"` renders (don't switch-case only L1/L2/L3); very long transcript never fetched/rendered here (table stays light).

---

### Task 14 — App: model status board (`app/app/(admin)/models.tsx`)

**Files:** modify `app/app/(admin)/models.tsx`.

**Steps:**
1. Two sections per §9.4 ("device + server slots: slot, state, version, stub?"):
   - **"This device"**: read the Job 5 model manager's slot states directly (`app/src/models/manager.ts` — subscribe to its store/hook; slots `triage-tree`, `xray-swin`, `cough-hear`, `llm-medgemma`; states `not-downloaded / downloading(pct) / downloaded / loaded / stub / unsupported`; version from the manifest when known). This section is fully offline-capable.
   - **"AI Gateway"**: call `getGatewayHealth()`; render one row per key of `slots` (`gemini`, `stt`, `tts`, `tree`, `redflags`) with its raw state string; `tree: stub` gets the same DEMO badge styling as elsewhere.
2. Gateway fetch failure or 5 s timeout → the gateway section renders an inline "Gateway unreachable" error row with a Retry button; the device section is unaffected (do not fail the whole screen).
3. Pull-to-refresh refreshes both sections. Read-only board — no download/load actions here (those live in Settings → AI Models per §9.3).

**Verification:** manual — with gateway up and `TREE_MODEL_PATH` unset: board shows gateway `tree: stub` (+DEMO badge) and device slots in their real states. Stop the gateway container → refresh → "Gateway unreachable" in the gateway section only; device rows still render. Enable airplane mode → device section still renders from local manager state.

**Edge cases (this task):** gateway down/timeout (partial render, no crash); unknown extra keys in `/health` `slots` render generically (iterate keys, don't hardcode-only); device slot in `downloading` shows percent; `unsupported` state shows the min-RAM reason if the manager exposes it.

---

### Task 15 — App i18n strings for the admin portal

**Files:** modify `app/src/i18n/` translation objects (all 13 languages, §15).

**Steps:**
1. Add keys (namespaced `admin.*`): `admin.statsTitle`, `admin.noTriageData`, `admin.redFlags`, `admin.bookings`, `admin.fillRate`, `admin.noPrescriptions`, `admin.layerUsage`, `admin.usersTitle`, `admin.changeRole`, `admin.confirmRoleChange`, `admin.cannotChangeOwnRole`, `admin.noClerkAccount`, `admin.roleUpdated`, `admin.roleUpdateFailed`, `admin.triageLogTitle`, `admin.noSessions`, `admin.demoBadge`, `admin.modelsTitle`, `admin.deviceSection`, `admin.gatewaySection`, `admin.gatewayUnreachable`, `admin.retry`.
2. Add every key to ALL 13 language objects (§15). Where a vetted translation is not yet available, use the English string as the value (behaviorally identical to the documented English fallback, but keeps the translation objects type-complete so a missing-key type check can be enforced later).
3. Replace all hardcoded strings introduced in Tasks 11–14 with these keys.

**Verification:** `cd app; npx tsc --noEmit` clean; manual: switch language in Settings to Hindi → admin screens re-render without missing-key artifacts (English text where untranslated is acceptable).

**Edge cases:** none beyond missing-key fallback, which §15 already defines.

---

### Task 16 — Stage-6 gate: full-stack eval run + committed report + acceptance walkthrough

**Files:** created at runtime — `docs/eval/report-<tag>.md`, `docs/eval/results-<tag>.csv`, `docs/eval/REPORT.md` (committed to git per acceptance criterion 7: "Eval report ... exists in `docs/eval/`").

**Steps:**
1. `docker compose up db web gateway` (compose stack from Job 1/2, §13).
2. Run the eval on the **user's dataset** if delivered (with its mapping file), else the smoke dataset, `--runs 3 --tag baseline`. Set `EVAL_JWT` if the gateway is Clerk-gated (mint via a demo user's `getToken({template:'backend'})` or Clerk dashboard).
3. Commit the generated `docs/eval/` outputs.
4. Execute the full manual test script (§6 below) end-to-end as the stage-6 gate: *"Eval report generated on user's dataset; admin board shows real stats + model states"* (PRD §18).

**Verification:** `docs/eval/REPORT.md` exists in git with under-triage rate, agreement, consistency, confusion matrix, layerUsed split, seed note, and the gateway slot-state snapshot; every step of the §6 manual script passes.

**Edge cases:** user dataset not yet delivered → gate runs on the smoke dataset and the report header names it explicitly (dataset availability risk is accepted in PRD §19 — loader takes any conforming CSV later, zero code change).

---

## 5. Edge-case catalog

| # | Case | Expected behavior | Covered by task |
|---|---|---|---|
| 1 | Dataset contains unknown level labels | Loader rejects the whole file with **every** offending row number + label; CLI exit code 2; nothing sent to the gateway | 2, 6 |
| 2 | Vignette triggers an L1 red flag | Concluded on turn 1 with `layerUsed="L1"`, `redFlagHit=<rule id>`; counted in all metrics and in the L1 bucket of the layer split | 3, 4, 1 (v1/v2 rows) |
| 3 | Eval run with gateway tree slot = stub vs loaded | `/health` snapshot embedded verbatim in the report header + per-slot lines + explicit "tree is a STUB" callout; reports from different slot states are self-identifying | 5, 6 |
| 4 | Clerk API failure during role change (network error or ≥400) | Django returns 502 `{"detail": "failed to update role in Clerk; no local changes made"}`; **no local `User.role` write**; app shows the detail verbatim and leaves the row unchanged | 9, 12 |
| 5 | Admin demoting themselves | Server: 403 `{"detail": "you cannot remove your own admin role"}`; app: non-admin options disabled on own row | 9, 12 |
| 6 | Empty stats (no sessions/appointments/prescriptions) | `GET /api/admin/stats/` → 200 with all-zero counts and `fillRate: null` (no ZeroDivisionError); dashboard renders empty-state card, `—` for fill rate, no pie-chart crash | 8, 11 |
| 7 | Missing CSV columns / empty dataset / duplicate ids / empty vignette text | Loader `DatasetError` with row numbers; exit 2 | 2 |
| 8 | Gateway unreachable at eval start | Preflight fails → exit 4 with actionable message; no partial report | 6 |
| 9 | Gateway rejects harness credentials (401/403) | Run aborts immediately, exit 5, message tells operator to set `EVAL_JWT` | 3, 6 |
| 10 | Vignette never concludes (question-cap defense) | After 8 request cycles → `error="no-conclusion"`; excluded from scored denominators; listed in the Errors section | 3, 4, 5 |
| 11 | `--runs 1` | Consistency trivially 1.0; report annotates "(single run — consistency not meaningful)" | 4, 5 |
| 12 | Zero scored outcomes (all errored) | Metrics render `n/a` (no division); exit 3 | 4, 6 |
| 13 | Role body invalid / unknown user id / target has no clerk_id | 400 / 404 / 409 respectively, exact `detail` strings per Task 9 | 9 |
| 14 | Non-admin calls any `/api/admin/*` endpoint | 403 via `IsAdmin` | 7, 8, 9 |
| 15 | Gateway `/health` down while viewing models board | Gateway section shows "Gateway unreachable" + Retry; device section unaffected; screen never crashes | 14 |
| 16 | `layerUsed="fallback"` sessions in triage log / layer split | Rendered and bucketed like any other layer value | 4, 13 |
| 17 | Compare-with file missing or malformed | Exit 2 with clear message; base report still not corrupted (comparison appended last) | 5, 6 |

---

## 6. Test plan

### Unit / integration tests (every test listed)

**`eval/tests/test_loader.py`** (pure, no network)
| Test | Asserts |
|---|---|
| `test_loads_valid_dataset_with_identity_mapping` | 8 vignettes from the sample CSV; fields populated; `followup_answers` parsed for v3 (`["yes","no"]`) |
| `test_rejects_unknown_labels_with_row_numbers` | CSV with bad labels on data rows 3 and 5 → `DatasetError` whose message contains `"3"`, `"5"`, and both offending label strings |
| `test_rejects_missing_required_columns` | CSV without `expected_level` → `DatasetError` naming the column |
| `test_rejects_duplicate_ids` | duplicate `id` → error names both row numbers |
| `test_rejects_empty_dataset` | header-only CSV → `DatasetError` "no rows" |
| `test_rejects_empty_vignette_text` | blank `vignette_text` → error with row number |
| `test_maps_five_level_scheme_via_mapping_file` | labels `1..5` + esi5 map → RED/RED/YELLOW/GREEN/BLUE |
| `test_mapping_value_outside_four_colors_rejected` | map value `"ORANGE"` → `DatasetError` |
| `test_labels_case_insensitive` | `red` / ` Red ` accepted as RED |

**`eval/tests/test_metrics.py`**
| Test | Asserts |
|---|---|
| `test_agreement_simple` | 3 correct of 4 scored → 0.75 |
| `test_under_triage_direction` | expected RED, got GREEN → counted as under-triage, NOT over-triage |
| `test_over_triage_direction` | expected BLUE, got RED → over-triage only |
| `test_confusion_matrix_counts_and_shape` | all 16 cells present; specific cell counts match fixture |
| `test_consistency_modal_agreement` | vignette with runs [RED, RED, YELLOW] → 2/3; overall = mean over vignettes |
| `test_consistency_single_run_is_one` | runs=1 → every vignette 1.0 |
| `test_split_by_layer_includes_l1_and_fallback_buckets` | fixture with L1/L2/L3/fallback outcomes → per-bucket count/agreement/under-triage correct; empty bucket → `None` metrics |
| `test_zero_scored_returns_none_ratios_without_exception` | all-error input → agreement/under/over are `None`; no raise |
| `test_errors_excluded_from_denominators_but_reported` | 1 errored of 5 → denominators use 4; errors list length 1 |

**`eval/tests/test_client.py`** (httpx `MockTransport` emitting SSE bytes)
| Test | Asserts |
|---|---|
| `test_single_turn_conclusion_returns_result` | token events + result with level GREEN → outcome fields populated, turns==1 |
| `test_followup_answered_with_no_then_concludes` | first response has `followUpQuestion` → second request's messages end with assistant question + patient `"no"` |
| `test_followup_uses_dataset_answers_in_order` | answers `["yes","no"]` consumed in order before falling back to `"no"` |
| `test_l1_red_conclusion_first_turn` | result `{level:RED, layerUsed:"L1", redFlagHit:"chest-pain-radiating"}` → outcome mirrors it |
| `test_aborts_after_max_turns_records_error` | server always asks follow-ups → `error=="no-conclusion"` after 8 cycles |
| `test_malformed_result_event_records_error` | result event with neither `level` nor `followUpQuestion` → `error=="bad-result"` |
| `test_transport_error_recorded` | transport raises → `error` starts with `"transport:"` |
| `test_bearer_token_sent_when_env_set` | with `EVAL_JWT` monkeypatched → `Authorization: Bearer ...` header present |
| `test_history_resent_each_cycle` | third request contains the full 4-message history (stateless gateway contract §12) |

**`eval/tests/test_report.py`**
| Test | Asserts |
|---|---|
| `test_report_header_records_seed_dataset_and_slot_states` | md contains seed value, dataset path, and `"tree: stub"` line + stub callout when health fixture says stub |
| `test_determinism_note_present_verbatim` | the Task 5 note text is in the md |
| `test_csv_columns_exact` | results CSV header equals the Task 5 column list |
| `test_na_rendering_for_none_ratios` | `None` → `n/a` in tables |
| `test_report_md_copied_to_canonical_path` | both `report-{tag}.md` and `REPORT.md` written; prior tagged report untouched |
| `test_compare_mode_emits_delta_and_regressions` | before-CSV (v5 correct) vs after (v5 under-triaged) → v5 listed under "Newly under-triaged vignettes (REGRESSIONS)" with metric deltas |
| `test_compare_with_malformed_csv_raises_dataset_error` | junk CSV → `DatasetError` |

**`backend/core/tests.py`** (additions)
| Test | Asserts |
|---|---|
| `test_is_admin_allows_admin_role` | admin user passes `IsAdmin.has_permission` |
| `test_is_admin_rejects_other_roles_and_anonymous` | patient/doctor/pharmacy/anonymous all fail |

**`backend/adminportal/tests.py`** (DRF `APITestCase`; authenticate with `force_authenticate` — Clerk JWT verification is Job 1's tested concern)
| Test | Asserts |
|---|---|
| `test_stats_requires_admin` | patient → 403; anonymous → 401 |
| `test_stats_empty_db_returns_zeros_and_null_fillrate` | fresh DB → exact zero-filled JSON with `fillRate: None`, HTTP 200 |
| `test_stats_aggregates_counts` | fixtures: 2 RED (1 red-flag) + 1 GREEN sessions, layers L1/L2/L3, 2 booked + 1 cancelled appointments, 2 filled of 3 prescriptions → exact response values incl. `fillRate == 0.667` |
| `test_stats_all_keys_always_present` | with only one level in DB, all four `triageLevels` keys and all four `layerUsage` keys still present |
| `test_users_list_admin_only_and_shape` | admin gets list with `clerkId`/`dateJoined` camelCase keys; patient → 403 |
| `test_role_change_success_calls_clerk_then_mirrors` | mock `set_user_role` → asserted called once with `(clerk_id, "doctor")`; DB role updated; 200 body role == "doctor" |
| `test_role_change_clerk_failure_no_local_write` | mock raises `ClerkAPIError` → 502 with exact detail string; `User.refresh_from_db()` role unchanged |
| `test_role_change_self_demotion_blocked` | admin targets own id with `"patient"` → 403; role unchanged; mock NOT called |
| `test_role_change_self_to_admin_is_allowed_noop` | admin targets own id with `"admin"` → 200 |
| `test_role_change_invalid_role_400` | `"superuser"` → 400 "invalid role"; mock not called |
| `test_role_change_unknown_user_404` | absent id → 404 |
| `test_role_change_user_without_clerk_id_409` | target with `clerk_id=None` → 409; mock not called |
| `test_role_change_requires_admin` | doctor caller → 403 |
| `test_clerk_client_patches_correct_url_and_body` | `respx`/MockTransport (or patched `httpx.patch`): URL `{CLERK_API_BASE}/v1/users/<cid>/metadata`, body `{"public_metadata": {"role": "doctor"}}`, bearer = `CLERK_SECRET_KEY`; ≥400 → `ClerkAPIError` |

**App:** no RN test runner is mandated by the PRD or repo; app verification is `npx tsc --noEmit` + the manual script below. If Job 1/5 introduced `jest-expo`, additionally snapshot-test the empty-stats guard of Task 11 (`renders empty state when all counts zero`).

**Run commands:**
```powershell
python -m pytest eval/tests -q                     # eval harness
cd backend; python manage.py test core adminportal -v 1   # Django
cd app; npx tsc --noEmit                           # app type gate
```

### Manual test script (stage-6 gate click-through)

1. `docker compose up db web gateway`; seed: `docker compose exec web python manage.py seed_demo`. **Expect:** all services healthy; `GET http://localhost:8001/health` returns slots JSON.
2. Run `python eval/run_eval.py --dataset eval/datasets/sample_vignettes.csv --mapping eval/datasets/level_map.identity.json --runs 3 --target http://localhost:8001 --tag gate` (set `EVAL_JWT` if gated). **Expect:** exit 0; progress lines for 24 vignette-runs; `docs/eval/report-gate.md` + `results-gate.csv` + `REPORT.md` written.
3. Open `docs/eval/report-gate.md`. **Expect:** header with seed 42 + dataset sha256 + health snapshot; determinism note; v1/v2 in the L1 bucket of the layer split; under-triage rate labeled PRIMARY; 4×4 confusion matrix; consistency section.
4. Corrupt test: copy the sample CSV, change one `expected_level` to `PURPLE`, run again. **Expect:** exit 2; stderr names the exact row number and `PURPLE`; no report written.
5. Launch the app (`cd app; npx expo start --dev-client`), sign in as the demo **admin**. **Expect:** RoleGate lands on the admin stats dashboard; pie + tiles match `curl GET /api/admin/stats/` values.
6. Open **Users**; change the demo patient's role to `doctor`; confirm. **Expect:** success toast; Clerk dashboard shows `publicMetadata.role: "doctor"`; list chip updates. Change it back to `patient` afterward.
7. On your own admin row, open the role modal. **Expect:** patient/doctor/pharmacy options disabled with "You cannot change your own role".
8. Break Clerk: set `CLERK_SECRET_KEY=broken` in `backend/.env`, restart `web`, attempt any role change. **Expect:** error toast "failed to update role in Clerk; no local changes made"; role unchanged in list AND in `GET /api/admin/users/`. Restore the key, restart.
9. As the demo patient, run one chat triage ("crushing chest pain spreading to my arm"). As admin, open **Triage log**. **Expect:** RED row, `L1` badge, red-flag id `chest-pain-radiating`, DEMO badge iff stubs involved, newest first.
10. Open **Models**. **Expect:** device section lists 4 slots with live states; gateway section lists `gemini/stt/tts/tree/redflags`; `tree: stub` (when `TREE_MODEL_PATH` unset) carries the DEMO badge.
11. Stop the gateway container; pull-to-refresh Models. **Expect:** "Gateway unreachable" + Retry in the gateway section only; device rows intact. Restart gateway; Retry recovers.
12. Empty-stats check: point Django at a fresh DB (or truncate TriageSession/Appointment/Prescription), reload the dashboard. **Expect:** "No triage data yet" card, `—` fill rate, HTTP 200 from `/api/admin/stats/`, no crash.

---

## 7. Done checklist

- [ ] `python -m pytest eval/tests -q` fully green.
- [ ] `cd backend; python manage.py test core adminportal` fully green.
- [ ] `cd app; npx tsc --noEmit` clean.
- [ ] `eval/run_eval.py` runs against a live gateway and writes `docs/eval/report-<tag>.md`, `results-<tag>.csv`, and `REPORT.md`; report contains agreement, under-triage (primary), over-triage, confusion matrix, consistency, layerUsed split, seed + determinism note, and the gateway slot-state snapshot.
- [ ] Pre/post comparison mode verified: two tagged runs + `--compare-with` produces the delta section with regression list; both tagged reports coexist in `docs/eval/`.
- [ ] Bad-label dataset rejected with row numbers (manual step 4 passed).
- [ ] `GET /api/admin/stats/` returns the exact §4-Task-8 shape; empty DB → zeros + `fillRate: null`.
- [ ] Role change: Clerk updated **before** local mirror; Clerk failure → 502 + zero local writes; self-demotion → 403; verified live against the Clerk dashboard once.
- [ ] All four admin screens work for the demo admin with live data; non-admin roles never see the `(admin)` group (RoleGate) and get 403 from `/api/admin/*`.
- [ ] Models board shows device + gateway slots, survives gateway outage, DEMO badge on stub slots.
- [ ] All new UI strings added to all 13 i18n language objects.
- [ ] Full manual script (§6) executed once end-to-end — this IS the PRD §18 stage-6 gate.
- [ ] An eval report generated on the **user's** dataset is committed to `docs/eval/` (or, if the dataset is still undelivered, the smoke-dataset report is committed and the report header names it — see Open questions).

---

## 8. Risks & rollback notes

| Risk | Mitigation |
|---|---|
| Gemini nondeterminism makes agreement numbers noisy between runs | That is by design measured: `--runs 3` default + consistency metric; the report's determinism note prevents misreading; compare pre/post runs only with identical slot states (report makes states visible) |
| `/v1/chat/stream` auth requirements unclear for a headless harness | `EVAL_JWT` env passthrough + immediate abort with actionable message on 401/403; escalate via Open question rather than building an auth bypass into the gateway |
| Clerk API rate limits or latency during role changes | Single-user PATCH with 10 s timeout; failure is non-destructive (Clerk-first ordering means worst case is "nothing changed") |
| `react-native-svg` requires a dev-client rebuild | Called out in Task 11; if rebuild is undesirable mid-sprint, ship the dashboard with count tiles + layer bars first (pie is additive polish) — PRD gate only requires "real stats" to show |
| Stats endpoint grows slow with volume | Pure ORM `Count` aggregates (no row iteration); demo scale is trivial; add DB indexes later if TriageSession grows |
| Triage-log unpaginated response grows large | Acceptable at demo scale; §11.2 defines no pagination — flag for future work rather than inventing contract |
| Eval smoke dataset gives a false sense of clinical coverage | README states explicitly it is a plumbing smoke set; the real gate uses the user's dataset (PRD §19 accepts this risk) |

**Rollback:** every piece is additive and isolated. Eval: delete `eval/` + `docs/eval/` outputs (no other code imports them). Django: remove `"adminportal"` from `INSTALLED_APPS`, remove the `path("api/admin/", ...)` include, and drop the `IsAdmin` class — no migrations were introduced by this job (all models belong to earlier jobs), so no schema rollback is needed. App: the four screens live only inside the `(admin)` route group; reverting the four files + `app/src/api/admin.ts` restores the Job 1 skeletons. i18n keys are inert if left behind.

---

## Open questions (PRD gaps — decisions taken here, flag to owner)

1. **Admin users-list endpoint missing from §11.2.** §7's `users.tsx` ("List + role assignment") needs a user list, but §11.2 defines only `GET admin/stats/` and `POST admin/users/{id}/role/`. This plan adds `GET /api/admin/users/` (admin-only). Confirm or supply the intended endpoint.
2. **Shape of `bookings` and `fillRate` in the stats response is unspecified.** §11.2 gives only key names. Chosen: `bookings` = `{total, booked, completed, cancelled}` from `Appointment.status`; `fillRate` = filled/total `pharmacy.Prescription` rounded to 3 dp, `null` when there are no prescriptions. Confirm.
3. **Harness authentication to `/v1/chat/stream`.** §12/§5.4 imply the gateway verifies Clerk JWTs, but §16's harness has no stated identity. Chosen: optional `EVAL_JWT` env var; abort with guidance on 401/403. If eval must run unattended in CI, decide between a long-lived Clerk machine token or an explicit gateway allowlist — not invented here.
4. **Whether the follow-up `result` event echoes accumulated `features`.** §12 requests accept `features?` but the SSE contract doesn't say the follow-up event returns them. The client echoes them back when present, else resends message history only (the stateless server re-derives). Align with Job 2's implemented contract during integration.
5. **Level-mapping file format.** §16 says "explicit mapping file committed next to the dataset" without a format. Chosen: JSON `{"map": {...}}` as specified in Task 1/2. Trivial to change to YAML if the dataset owner prefers.
6. **"Dataset-provided answers" transport for the follow-up policy.** §16 mentions them without a schema. Chosen: optional `followup_answers` CSV column, pipe-delimited, consumed in order, falling back to `"no"`.
7. **Self role change semantics.** Requirement says block self-*demotion*; a self "change" to `admin` is a no-op and allowed (Task 9). Confirm that only demotion is blocked, not all self-changes.
8. **Comparison-mode regression gating.** §16/§19 call the pre/post eval a "gate" but define no automatic threshold. Chosen: the report surfaces regressions (esp. new under-triages); exit code stays 0; a human decides. If an automated CI gate is wanted, define the threshold (e.g. "under-triage rate must not increase").
9. **User's vignette dataset not yet delivered** (PRD §19 accepts this). The stage-6 checklist item "report on user's dataset" is satisfied by the smoke dataset until the real one lands; the loader requires zero code change to accept it.
