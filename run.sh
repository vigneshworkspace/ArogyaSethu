#!/usr/bin/env bash
# Run the whole Arogya Sethu stack: Django backend (:8000) + Vite frontend (:5173).
#
#   ./run.sh          start both dev servers (auto-installs on first run)
#   ./run.sh setup    force one-time install: venv + pip + migrate + seed + npm
#
# Windows: run from Git Bash. Ctrl+C stops both servers.
set -e

ROOT="$(cd "$(dirname "$0")" && pwd)"
BACKEND="$ROOT/backend"
WEB="$ROOT/apps/web"

# venv python lives in Scripts/ on Windows, bin/ on POSIX.
venv_python() {
  if [ -f "$BACKEND/.venv/Scripts/python.exe" ]; then
    echo "$BACKEND/.venv/Scripts/python.exe"
  else
    echo "$BACKEND/.venv/bin/python"
  fi
}

setup() {
  echo "== Backend setup =="
  cd "$BACKEND"
  if [ ! -d .venv ]; then
    if command -v python >/dev/null 2>&1; then python -m venv .venv; else py -3 -m venv .venv; fi
  fi
  PY="$(venv_python)"
  "$PY" -m pip install -r requirements.txt
  "$PY" manage.py migrate
  "$PY" manage.py seed_demo
  echo "== Frontend setup =="
  cd "$WEB"
  npm install --legacy-peer-deps
  echo "Setup complete."
}

if [ "${1:-}" = "setup" ]; then
  setup
  exit 0
fi

# First run: install everything automatically.
[ -f "$(venv_python)" ] || setup
[ -d "$WEB/node_modules" ] || (cd "$WEB" && npm install --legacy-peer-deps)

PY="$(venv_python)"

# Apply any new migrations (fast no-op when current).
(cd "$BACKEND" && "$PY" manage.py migrate --no-input >/dev/null)

[ -f "$WEB/.env.local" ] || echo "WARNING: apps/web/.env.local missing — set VITE_CLERK_PUBLISHABLE_KEY or sign-in won't load."

echo "Backend  → http://localhost:8000  (API docs: /api/docs/)"
echo "Frontend → http://localhost:5173"
echo "Ctrl+C stops both."

(cd "$BACKEND" && "$PY" manage.py runserver) &
BACK_PID=$!
trap 'kill "$BACK_PID" 2>/dev/null' EXIT INT TERM

cd "$WEB"
npm run dev
