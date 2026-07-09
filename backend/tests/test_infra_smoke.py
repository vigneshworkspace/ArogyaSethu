"""Smoke tests that prove the pytest + factory_boy + DRF harness works.

These are intentionally broad: if any layer (test settings, in-memory DB,
custom user model, factories, DRF/JWT client) is misconfigured, one of these
fails. Real per-app TDD suites build on this foundation.
"""
import pytest
from django.contrib.auth import get_user_model
from rest_framework import status

from accounts.models import UserRole
from tests.factories import DoctorFactory, PatientFactory, UserFactory

User = get_user_model()

pytestmark = pytest.mark.django_db


# --- settings / environment -------------------------------------------------

def test_test_settings_active(settings):
    assert settings.AUTH_USER_MODEL == "accounts.User"
    assert settings.DATABASES["default"]["ENGINE"] == "django.db.backends.sqlite3"
    # pytest-django swaps the :memory: name for a shared-cache in-memory URI so
    # multiple connections (e.g. the DRF test client) see the same DB.
    assert "memory" in settings.DATABASES["default"]["NAME"]


# --- custom user model / manager -------------------------------------------

def test_create_user_hashes_password_and_derives_initials():
    user = User.objects.create_user(
        email="jane@example.com",
        password="secret123",
        name="Jane Roe",
        role=UserRole.PATIENT,
    )
    assert user.check_password("secret123")
    assert user.password != "secret123"  # stored hashed, not plaintext
    assert user.initials == "JR"
    assert user.is_staff is False
    assert user.is_superuser is False


def test_create_superuser_flags():
    admin = User.objects.create_superuser(
        email="root@example.com", password="secret123", name="Root Admin"
    )
    assert admin.is_staff and admin.is_superuser


def test_email_is_unique():
    User.objects.create_user(email="dup@example.com", password="x12345678", name="A B")
    from django.db import IntegrityError

    with pytest.raises(IntegrityError):
        User.objects.create_user(email="dup@example.com", password="x12345678", name="C D")


# --- factories --------------------------------------------------------------

def test_user_factory_persists_and_hashes():
    user = UserFactory()
    assert user.pk is not None
    assert user.check_password("testpass123")
    assert "@example.com" in user.email


def test_role_factories():
    assert DoctorFactory().role == UserRole.DOCTOR
    assert PatientFactory().role == UserRole.PATIENT


def test_factory_batch_has_unique_emails():
    users = UserFactory.create_batch(5)
    assert len({u.email for u in users}) == 5


# --- DRF / JWT client -------------------------------------------------------

def test_me_endpoint_requires_auth(api_client):
    resp = api_client.get("/api/auth/me/")
    assert resp.status_code in (status.HTTP_401_UNAUTHORIZED, status.HTTP_403_FORBIDDEN)


def test_me_endpoint_returns_current_user(doctor_api_client, doctor):
    resp = doctor_api_client.get("/api/auth/me/")
    assert resp.status_code == status.HTTP_200_OK
    assert resp.data["email"] == doctor.email
    assert resp.data["role"] == UserRole.DOCTOR


def test_login_endpoint_issues_jwt(api_client):
    User.objects.create_user(
        email="login@example.com",
        password="loginpass123",
        name="Log In",
        role=UserRole.PATIENT,
    )
    resp = api_client.post(
        "/api/auth/login/",
        {"email": "login@example.com", "password": "loginpass123"},
        format="json",
    )
    assert resp.status_code == status.HTTP_200_OK
    assert "access" in resp.data and "refresh" in resp.data
