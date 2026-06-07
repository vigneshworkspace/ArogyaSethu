#!/usr/bin/env bash
# Container entrypoint: wait-for-db -> migrate -> (optional seed) -> collectstatic -> gunicorn.
set -euo pipefail

# --- Wait for Postgres if DATABASE_URL points at a postgres host ---------
if [[ "${DATABASE_URL:-}" == postgres* ]]; then
  # Extract host:port from the URL (postgres://user:pass@host:port/db).
  DB_HOSTPORT="${DATABASE_URL#*@}"     # strip up to and incl '@'
  DB_HOSTPORT="${DB_HOSTPORT%%/*}"     # strip trailing /db
  DB_HOST="${DB_HOSTPORT%%:*}"
  DB_PORT="${DB_HOSTPORT##*:}"
  [[ "$DB_PORT" == "$DB_HOST" ]] && DB_PORT=5432

  echo "Waiting for Postgres at ${DB_HOST}:${DB_PORT}..."
  until pg_isready -h "$DB_HOST" -p "$DB_PORT" >/dev/null 2>&1; do
    sleep 1
  done
  echo "Postgres is ready."
fi

echo "Generating migrations (initial migrations are not committed — generated at startup for demo convenience)..."
python manage.py makemigrations --noinput
echo "Applying migrations..."
python manage.py migrate --noinput

# Optionally seed demo data (compose sets SEED_DEMO=1 on first up).
if [[ "${SEED_DEMO:-0}" == "1" ]]; then
  echo "Seeding demo data..."
  python manage.py seed_demo
fi

echo "Collecting static files..."
python manage.py collectstatic --noinput

echo "Starting gunicorn..."
exec gunicorn config.wsgi:application \
  --bind 0.0.0.0:"${PORT:-8000}" \
  --workers "${WEB_CONCURRENCY:-3}" \
  --timeout 120
