# Plan: Arogya Sethu Django Backend — Milestone 1 (Skeleton + Run + Deploy Pipeline)

**Source PRD**: `.claude/prds/django-backend.prd.md`
**Selected Milestone**: M1 — Skeleton + one-command run + deploy pipeline
**Complexity**: Medium

## Summary
Stand up a greenfield Django + DRF backend in a `backend/` folder inside this repo, running locally via `docker compose up` (web + PostgreSQL) and live on a free-tier host behind a public URL — serving an empty-but-real API with auto-generated Swagger docs and a health endpoint. No business models yet; this is the foundation every later milestone builds on. The frontend is untouched in M1.

## Decisions to confirm (these shape everything downstream)
1. **Monorepo layout** — backend lives at `backend/` in this same repo (one portfolio repo, frontend at root). *Recommended.* Alternative: separate repo.
2. **Deploy host** — **Render** free tier (free web service + free Postgres, declarative `render.yaml`). Alternatives: Railway, Fly.io. Free Postgres on Render expires ~90 days — fine for a portfolio, documented.
3. **camelCase JSON contract** — frontend `types.ts` uses camelCase (`patientName`, `lowStockThreshold`). Use `djangorestframework-camel-case` so DRF emits/accepts camelCase globally; Django models stay snake_case. Locks the contract now so no later milestone fights it.
4. **Config** — 12-factor env vars (`dj-database-url` + `django-environ`); `DEBUG` off in prod; `SECRET_KEY`, `ALLOWED_HOSTS`, CORS origins all env-driven.

## Patterns to Mirror
| Category | Source | Pattern |
|---|---|---|
| Data contract | `types.ts:1-69` | Field names + enums the API JSON must match (camelCase; `UserRole`/`DoctorStatus`/`ConsultationStatus` string values like `'free'`, `'in-progress'`) |
| Naming (frontend) | `types.ts`, `data/mockData.ts` | camelCase JSON keys; enum string values are lowercase/kebab |
| Backend code patterns | — | **None exist** — greenfield Django. Establish conventions here: `config/` project, per-domain apps, snake_case models, DRF ViewSets/serializers, `pytest`/Django `TestCase` |
| Tests | — | **None exist** — establish: tests colocated per app (`backend/<app>/tests.py` or `tests/`), Django `APITestCase` for endpoints |

## Files to Change
| File | Action | Why |
|---|---|---|
| `backend/manage.py` | CREATE | Django entrypoint |
| `backend/config/{__init__,settings,urls,wsgi,asgi}.py` | CREATE | Project config; env-driven settings |
| `backend/core/{__init__,apps,views,urls}.py` | CREATE | `core` app holding the health endpoint + shared config |
| `backend/core/tests.py` | CREATE | Smoke tests: health endpoint + schema endpoint (TDD, written first) |
| `backend/requirements.txt` | CREATE | Pinned deps (Django, DRF, drf-spectacular, cors-headers, camel-case, psycopg2-binary, dj-database-url, django-environ, gunicorn, whitenoise) |
| `backend/Dockerfile` | CREATE | Container image for web service |
| `backend/entrypoint.sh` | CREATE | migrate → collectstatic → gunicorn |
| `backend/.dockerignore` | CREATE | Keep image lean |
| `backend/.env.example` | CREATE | Documents required env vars; no real secrets |
| `backend/README.md` | CREATE | Run instructions (Docker + venv fallback) |
| `docker-compose.yml` | CREATE (repo root) | web + postgres, one-command local run |
| `render.yaml` | CREATE (repo root) | Declarative deploy blueprint → live URL |
| `.gitignore` | UPDATE/CREATE | Ignore `.env`, `__pycache__`, `*.pyc`, venv |

## Tasks

### Task 1: Scaffold Django + DRF project
- **Action**: Create `backend/` with `config` project and a `core` app. Add `rest_framework`, `drf_spectacular`, `corsheaders` to `INSTALLED_APPS`; set DRF default renderer/parser to camelCase.
- **Mirror**: Field/enum naming from `types.ts` (contract only — no models yet).
- **Validate**: `cd backend && python manage.py check` exits clean.

### Task 2: 12-factor settings
- **Action**: Read `SECRET_KEY`, `DEBUG`, `ALLOWED_HOSTS`, `DATABASE_URL`, `CORS_ALLOWED_ORIGINS` from env via `django-environ`/`dj-database-url`. Default `DATABASE_URL` to local Postgres for compose. Add `whitenoise` for static (admin/Swagger assets). Add `corsheaders` middleware allowing the Vite dev origin (`http://localhost:5173`) and the deployed frontend origin.
- **Mirror**: N/A (establishing convention).
- **Validate**: `DEBUG=False` + dummy env → `python manage.py check --deploy` raises no critical (security) errors.

### Task 3: Health endpoint (TDD)
- **Action**: Write `core/tests.py` test asserting `GET /api/health/` → 200 `{"status": "ok"}` **first**, then implement the view + URL to pass it.
- **Mirror**: Establish DRF `APITestCase` convention for all later endpoints.
- **Validate**: `python manage.py test core` passes; `curl localhost:8000/api/health/` returns the JSON.

### Task 4: OpenAPI / Swagger docs
- **Action**: Wire `drf-spectacular`: `/api/schema/` (OpenAPI), `/api/docs/` (Swagger UI), `/api/redoc/`. Add a smoke test that `/api/schema/` returns 200.
- **Mirror**: N/A.
- **Validate**: `curl localhost:8000/api/schema/` → 200 OpenAPI; `/api/docs/` loads Swagger UI in a browser.

### Task 5: Docker Compose (web + Postgres)
- **Action**: `Dockerfile` (python:slim, install reqs, copy code), `entrypoint.sh` (wait-for-db → migrate → collectstatic → gunicorn), `docker-compose.yml` with `web` + `postgres` services, named volume for DB, env wired.
- **Mirror**: N/A.
- **Validate**: `docker compose up --build` → both healthy; health + docs reachable on `localhost:8000`.

### Task 6: venv fallback + docs
- **Action**: `requirements.txt`, `.env.example`, `backend/README.md` documenting both paths: Docker (`docker compose up`) and plain venv (`pip install -r requirements.txt && python manage.py migrate && runserver`). Ensures fast inner loop on Windows (PRD risk).
- **Mirror**: N/A.
- **Validate**: Fresh venv → migrate → `runserver` serves health + docs (SQLite or local Postgres fallback).

### Task 7: Deploy pipeline → live URL
- **Action**: `render.yaml` declaring a web service (gunicorn `config.wsgi`) + free Postgres, env vars (`SECRET_KEY`, `DEBUG=False`, `ALLOWED_HOSTS`, `DATABASE_URL` from the managed DB, `CORS_ALLOWED_ORIGINS`). whitenoise serves static. Document the connect-repo → deploy steps.
- **Mirror**: N/A.
- **Validate**: Deployed URL `/api/health/` → 200 and `/api/docs/` loads from another machine.

## Validation
```bash
# Local — Docker
docker compose up --build
curl http://localhost:8000/api/health/        # {"status":"ok"}
curl -s http://localhost:8000/api/schema/ | head   # OpenAPI document
# open http://localhost:8000/api/docs/         # Swagger UI

# Local — venv fallback
cd backend
pip install -r requirements.txt
python manage.py migrate
python manage.py test          # smoke tests pass
python manage.py check --deploy

# Deployed
curl https://<app>.onrender.com/api/health/    # 200 from the live URL
```

## Risks
| Risk | Likelihood | Mitigation |
|---|---|---|
| Free-tier cold starts / Postgres 90-day expiry (Render) | High | Acceptable for portfolio; document in README; can re-provision DB |
| Secrets committed by accident | Medium | `.env.example` only; real values in host env + `.gitignore` covers `.env` |
| camelCase contract drift between API and `types.ts` | Medium | Global camel-case renderer/parser set in Task 1; verified at frontend cutover (M7) |
| Windows + Docker friction | Medium | venv fallback (Task 6) documented as the fast inner loop |
| Deployed `ALLOWED_HOSTS`/CORS/CSRF misconfig blocks the live URL | Medium | All env-driven; set the Render domain + frontend origin at deploy time; `check --deploy` in validation |

## Acceptance
- [ ] `docker compose up` serves a working API locally (health + Swagger)
- [ ] Smoke tests pass (`python manage.py test`)
- [ ] A live public URL serves `/api/health/` and `/api/docs/`
- [ ] camelCase JSON renderer/parser configured globally
- [ ] No real secrets committed; `.env.example` documents required vars
- [ ] Patterns (camelCase contract, app/test conventions) established for later milestones, not reinvented
```
