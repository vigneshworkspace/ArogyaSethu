"""Shared pytest fixtures for the Arogya Sethu backend.

Adapted to the custom email-based user model (accounts.User): there is no
``username`` field — identity is email + name + role.
"""
import pytest
from django.contrib.auth import get_user_model
from rest_framework.test import APIClient

from accounts.models import UserRole

User = get_user_model()


@pytest.fixture
def patient(db):
    """A regular patient account."""
    return User.objects.create_user(
        email="patient@example.com",
        password="testpass123",
        name="Test Patient",
        role=UserRole.PATIENT,
    )


@pytest.fixture
def doctor(db):
    """A doctor account."""
    return User.objects.create_user(
        email="doctor@example.com",
        password="testpass123",
        name="Dr. Test",
        role=UserRole.DOCTOR,
    )


@pytest.fixture
def admin_user(db):
    """A staff/superuser account."""
    return User.objects.create_superuser(
        email="admin@example.com",
        password="adminpass123",
        name="Admin User",
    )


@pytest.fixture
def api_client():
    """Unauthenticated DRF API client."""
    return APIClient()


@pytest.fixture
def patient_api_client(api_client, patient):
    """API client authenticated as a patient (auth bypassed via force_authenticate)."""
    api_client.force_authenticate(user=patient)
    return api_client


@pytest.fixture
def doctor_api_client(api_client, doctor):
    """API client authenticated as a doctor."""
    api_client.force_authenticate(user=doctor)
    return api_client
