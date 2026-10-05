"""Test settings — fast, isolated, no external services.

Used by pytest via DJANGO_SETTINGS_MODULE=config.settings_test (see pytest.ini).
Inherits everything from the base settings, then overrides for speed and
isolation. Schema is built from models directly (pytest runs with
``--nomigrations``), so missing migration files don't matter here.
"""
from .settings import *  # noqa: F401,F403

# In-memory SQLite: zero setup, discarded after the run.
DATABASES = {
    "default": {
        "ENGINE": "django.db.backends.sqlite3",
        "NAME": ":memory:",
    }
}

# Fast, insecure password hashing — tests don't need bcrypt/argon2 cost.
PASSWORD_HASHERS = [
    "django.contrib.auth.hashers.MD5PasswordHasher",
]

# Capture mail in memory so tests can assert on django.core.mail.outbox.
EMAIL_BACKEND = "django.core.mail.backends.locmem.EmailBackend"

# Plain static storage — the manifest/compressed storage needs collectstatic,
# which we don't run in tests.
STORAGES = {
    "default": {"BACKEND": "django.core.files.storage.FileSystemStorage"},
    "staticfiles": {"BACKEND": "django.contrib.staticfiles.storage.StaticFilesStorage"},
}

# Keep third-party integrations inert during tests (AI falls back to canned
# replies; Agora token signing stays stubbed).
GROQ_API_KEY = ""
GEMINI_API_KEY = ""
AGORA_APP_ID = ""
AGORA_APP_CERTIFICATE = ""
