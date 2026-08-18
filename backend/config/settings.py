"""
Django settings for the Arogya Sethu backend.

12-factor configuration: every environment-specific value is read from the
environment (via django-environ / dj-database-url) with sensible local
defaults so the project runs out-of-the-box under docker compose and in a
plain virtualenv.
"""
from pathlib import Path

import dj_database_url
import environ

BASE_DIR = Path(__file__).resolve().parent.parent

env = environ.Env(
    DEBUG=(bool, False),
)

# Read a .env file if present (local dev / venv). In Docker / Render the
# variables come straight from the process environment.
ENV_FILE = BASE_DIR / ".env"
if ENV_FILE.exists():
    environ.Env.read_env(str(ENV_FILE))

# --------------------------------------------------------------------------
# Core security
# --------------------------------------------------------------------------
SECRET_KEY = env(
    "SECRET_KEY",
    default="django-insecure-dev-only-change-me-in-production-0000000000",
)
DEBUG = env.bool("DEBUG", default=True)

# Comma-separated list, e.g. "localhost,127.0.0.1,arogya-sethu.onrender.com"
ALLOWED_HOSTS = env.list(
    "ALLOWED_HOSTS",
    default=["localhost", "127.0.0.1", "0.0.0.0", "[::1]"],
)

# Render sets RENDER_EXTERNAL_HOSTNAME — auto-trust it so the live URL works.
RENDER_EXTERNAL_HOSTNAME = env("RENDER_EXTERNAL_HOSTNAME", default=None)
if RENDER_EXTERNAL_HOSTNAME:
    ALLOWED_HOSTS.append(RENDER_EXTERNAL_HOSTNAME)

# CSRF trusted origins (needed for the Django admin behind HTTPS on Render).
CSRF_TRUSTED_ORIGINS = env.list("CSRF_TRUSTED_ORIGINS", default=[])
if RENDER_EXTERNAL_HOSTNAME:
    CSRF_TRUSTED_ORIGINS.append(f"https://{RENDER_EXTERNAL_HOSTNAME}")

# --------------------------------------------------------------------------
# Applications
# --------------------------------------------------------------------------
DJANGO_APPS = [
    "django.contrib.admin",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",
]

THIRD_PARTY_APPS = [
    "rest_framework",
    "django_filters",
    "drf_spectacular",
    "corsheaders",
]

# All project apps pre-registered so every milestone plugs in cleanly.
LOCAL_APPS = [
    "core",
    "accounts",
    "clinical",
    "pharmacy",
    "ai",
    "video",
    "adminportal",
]

INSTALLED_APPS = DJANGO_APPS + THIRD_PARTY_APPS + LOCAL_APPS

# --------------------------------------------------------------------------
# Middleware
# --------------------------------------------------------------------------
MIDDLEWARE = [
    "corsheaders.middleware.CorsMiddleware",  # must precede CommonMiddleware
    "django.middleware.security.SecurityMiddleware",
    "whitenoise.middleware.WhiteNoiseMiddleware",  # static files in prod
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
]

ROOT_URLCONF = "config.urls"

TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "DIRS": [],
        "APP_DIRS": True,
        "OPTIONS": {
            "context_processors": [
                "django.template.context_processors.debug",
                "django.template.context_processors.request",
                "django.contrib.auth.context_processors.auth",
                "django.contrib.messages.context_processors.messages",
            ],
        },
    },
]

WSGI_APPLICATION = "config.wsgi.application"
ASGI_APPLICATION = "config.asgi.application"

# --------------------------------------------------------------------------
# Database — defaults to the docker compose Postgres; falls back to local
# SQLite when DATABASE_URL is unset (fast venv inner loop on Windows).
# --------------------------------------------------------------------------
DATABASE_URL = env(
    "DATABASE_URL",
    default=f"sqlite:///{BASE_DIR / 'db.sqlite3'}",
)
DATABASES = {
    "default": dj_database_url.parse(DATABASE_URL, conn_max_age=600),
}

# --------------------------------------------------------------------------
# Custom user model (email login, role field)
# --------------------------------------------------------------------------
AUTH_USER_MODEL = "accounts.User"

AUTH_PASSWORD_VALIDATORS = [
    {"NAME": "django.contrib.auth.password_validation.UserAttributeSimilarityValidator"},
    {"NAME": "django.contrib.auth.password_validation.MinimumLengthValidator"},
    {"NAME": "django.contrib.auth.password_validation.CommonPasswordValidator"},
    {"NAME": "django.contrib.auth.password_validation.NumericPasswordValidator"},
]

# --------------------------------------------------------------------------
# i18n
# --------------------------------------------------------------------------
LANGUAGE_CODE = "en-us"
TIME_ZONE = "UTC"
USE_I18N = True
USE_TZ = True

# --------------------------------------------------------------------------
# Static files (whitenoise)
# --------------------------------------------------------------------------
STATIC_URL = "static/"
STATIC_ROOT = BASE_DIR / "staticfiles"
STORAGES = {
    "default": {"BACKEND": "django.core.files.storage.FileSystemStorage"},
    "staticfiles": {
        "BACKEND": "whitenoise.storage.CompressedManifestStaticFilesStorage",
    },
}

DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"

# --------------------------------------------------------------------------
# Django REST Framework — camelCase JSON globally (matches types.ts)
# --------------------------------------------------------------------------
REST_FRAMEWORK = {
    "DEFAULT_AUTHENTICATION_CLASSES": (
        "core.authentication.ClerkJWTAuthentication",
    ),
    "DEFAULT_PERMISSION_CLASSES": (
        "rest_framework.permissions.IsAuthenticated",
    ),
    # camelCase renderer/parser so JSON keys match the frontend contract.
    # Browsable HTML API only in DEBUG: it renders a Django template, and the
    # test client's template instrumentation crashes under Python 3.14
    # (django.template.context.Context.__copy__). Tests run with DEBUG=False, so
    # they use JSON only; dev keeps the browsable explorer.
    "DEFAULT_RENDERER_CLASSES": (
        "djangorestframework_camel_case.render.CamelCaseJSONRenderer",
    ) + ((
        "djangorestframework_camel_case.render.CamelCaseBrowsableAPIRenderer",
    ) if DEBUG else ()),
    "DEFAULT_PARSER_CLASSES": (
        "djangorestframework_camel_case.parser.CamelCaseJSONParser",
        "djangorestframework_camel_case.parser.CamelCaseFormParser",
        "djangorestframework_camel_case.parser.CamelCaseMultiPartParser",
    ),
    "DEFAULT_FILTER_BACKENDS": (
        "django_filters.rest_framework.DjangoFilterBackend",
        "rest_framework.filters.SearchFilter",
        "rest_framework.filters.OrderingFilter",
    ),
    "DEFAULT_SCHEMA_CLASS": "drf_spectacular.openapi.AutoSchema",
    "DEFAULT_PAGINATION_CLASS": "rest_framework.pagination.PageNumberPagination",
    "PAGE_SIZE": 50,
}

# djangorestframework-camel-case: by default the parser/renderer recurse into
# nested JSON and rewrite *every* key. For opaque JSONField payloads whose keys
# are verbatim data (e.g. X-ray `probabilities` medical-class labels like
# "Pleural effusion", or `metadata` filenames), that would corrupt the keys on
# the way in AND out. `ignore_fields` leaves the *values* of these keys
# untouched in both directions so they round-trip exactly as sent.
JSON_CAMEL_CASE = {
    "JSON_UNDERSCOREIZE": {
        # `features` (risk-screener clinical inputs) joins probabilities/metadata:
        # its keys are opaque verbatim data (e.g. "HbA1c") that must not be
        # underscoreized on the way in — ai/risk.py canonicalizes them itself.
        "ignore_fields": ("probabilities", "metadata", "features"),
    },
}

# drf-spectacular: keep camelCase in the generated schema too.
SPECTACULAR_SETTINGS = {
    "TITLE": "Arogya Sethu API",
    "DESCRIPTION": "Rural telehealth backend — accounts, clinical, pharmacy, AI, video.",
    "VERSION": "1.0.0",
    "SERVE_INCLUDE_SCHEMA": False,
    "CAMELIZE_NAMES": True,
    "POSTPROCESSING_HOOKS": [
        "drf_spectacular.contrib.djangorestframework_camel_case.camelize_serializer_fields",
    ],
}

# --------------------------------------------------------------------------
# CORS — Vite dev server + deployed frontend origins (env-driven)
# --------------------------------------------------------------------------
CORS_ALLOWED_ORIGINS = env.list(
    "CORS_ALLOWED_ORIGINS",
    default=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ],
)
CORS_ALLOW_CREDENTIALS = True

# --------------------------------------------------------------------------
# Third-party integrations (read from env; safe placeholders for demo)
# --------------------------------------------------------------------------
# Clerk — the ONLY auth system (PRD D2).
CLERK_JWKS_URL = env("CLERK_JWKS_URL", default="")
CLERK_ISSUER = env("CLERK_ISSUER", default="")
CLERK_SECRET_KEY = env("CLERK_SECRET_KEY", default="")
# Clerk Backend API base (admin role changes PATCH publicMetadata here — §11.2).
CLERK_API_BASE = env("CLERK_API_BASE", default="https://api.clerk.com")
# Accepted clock skew (seconds) for exp/nbf/iat validation.
CLERK_JWT_LEEWAY = env.int("CLERK_JWT_LEEWAY", default=30)

# Google GenAI — AI engine falls back to a canned reply when this is empty.
GEMINI_API_KEY = env("GEMINI_API_KEY", default="")
GEMINI_MODEL = env("GEMINI_MODEL", default="gemini-1.5-flash")

# Risk screener (ai/risk.py): default to the deterministic heuristic stub.
# Flip to True only once a real per-disease model is wired into _predict_real.
USE_REAL_RISK_MODEL = env.bool("USE_REAL_RISK_MODEL", default=False)

# Agora — token signing is a STUB until the user wires their certificate.
AGORA_APP_ID = env("AGORA_APP_ID", default="")
AGORA_APP_CERTIFICATE = env("AGORA_APP_CERTIFICATE", default="")

# --------------------------------------------------------------------------
# Production security hardening (only when DEBUG is off)
# --------------------------------------------------------------------------
if not DEBUG:
    SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")
    SECURE_SSL_REDIRECT = env.bool("SECURE_SSL_REDIRECT", default=True)
    SESSION_COOKIE_SECURE = True
    CSRF_COOKIE_SECURE = True
    SECURE_HSTS_SECONDS = 31536000
    SECURE_HSTS_INCLUDE_SUBDOMAINS = True
    SECURE_HSTS_PRELOAD = True

# --------------------------------------------------------------------------
# Logging — route request/5xx errors to the console. Django's default
# `django.request` logger uses AdminEmailHandler, which renders the technical
# traceback template; that template's Context.__copy__ crashes under Python
# 3.14 during tests. Console logging avoids it and is the sane default with no
# SMTP configured.
# --------------------------------------------------------------------------
LOGGING = {
    "version": 1,
    "disable_existing_loggers": False,
    "handlers": {"console": {"class": "logging.StreamHandler"}},
    "root": {"handlers": ["console"], "level": "WARNING"},
    "loggers": {
        "django.request": {"handlers": ["console"], "level": "ERROR", "propagate": False},
    },
}
