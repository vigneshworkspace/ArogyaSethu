"""Admin portal API tests (job-6 Tasks 8 & 9).

Authentication uses the shared ClerkAuthTestMixin (mints RS256 tokens against a
fake JWKS); Clerk *Backend API* calls (role sync) are mocked — no live traffic.
"""
import uuid
from unittest import mock

from django.contrib.auth import get_user_model
from django.test import TestCase, override_settings
from rest_framework import status
from rest_framework.test import APITestCase

from clinical.models import Appointment, Doctor, TriageSession
from core.test_support import ClerkAuthTestMixin
from pharmacy.models import Prescription

from adminportal import clerk

User = get_user_model()


def _mk_session(user, level, layer, red_flag=""):
    return TriageSession.objects.create(
        user=user,
        session_uuid=uuid.uuid4(),
        level=level,
        rationale="test",
        layer_used=layer,
        red_flag_hit=red_flag,
        llm_mode="none",
    )


class AdminStatsTests(ClerkAuthTestMixin, APITestCase):
    def setUp(self):
        super().setUp()
        self.admin = User.objects.create_user(
            email="admin@arogya.test", password="pw123456", name="Admin",
            role="admin", clerk_id="user_admin",
        )
        self.patient = User.objects.create_user(
            email="patient@arogya.test", password="pw123456", name="Pat",
            role="patient", clerk_id="user_patient",
        )

    def test_stats_requires_admin(self):
        self.auth_as(self.patient)
        self.assertEqual(
            self.client.get("/api/admin/stats/").status_code,
            status.HTTP_403_FORBIDDEN,
        )
        # Anonymous → 401.
        self.client.credentials()
        self.assertEqual(
            self.client.get("/api/admin/stats/").status_code,
            status.HTTP_401_UNAUTHORIZED,
        )

    def test_stats_empty_db_returns_zeros_and_null_fillrate(self):
        self.auth_as(self.admin)
        resp = self.client.get("/api/admin/stats/")
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        self.assertEqual(
            resp.json(),
            {
                "triageLevels": {"RED": 0, "YELLOW": 0, "GREEN": 0, "BLUE": 0},
                "redFlagCount": 0,
                "layerUsage": {"L1": 0, "L2": 0, "L3": 0, "fallback": 0},
                "bookings": {"total": 0, "booked": 0, "completed": 0, "cancelled": 0},
                "fillRate": None,
            },
        )

    def test_stats_aggregates_counts(self):
        _mk_session(self.patient, "RED", "L1", red_flag="chest-pain-radiating")
        _mk_session(self.patient, "RED", "L2")
        _mk_session(self.patient, "GREEN", "L3")

        doctor = Doctor.objects.create(
            name="Dr A", speciality="GP", hospital_name="H", city="C")
        for st in ("booked", "booked", "cancelled"):
            Appointment.objects.create(
                patient_user=self.patient, doctor=doctor, kind="scheduled", status=st)

        Prescription.objects.create(patient_name="P", medication="Amox", status="filled")
        Prescription.objects.create(patient_name="P", medication="Amox", status="filled")
        Prescription.objects.create(patient_name="P", medication="Amox", status="pending")

        self.auth_as(self.admin)
        data = self.client.get("/api/admin/stats/").json()
        self.assertEqual(data["triageLevels"], {"RED": 2, "YELLOW": 0, "GREEN": 1, "BLUE": 0})
        self.assertEqual(data["redFlagCount"], 1)
        self.assertEqual(data["layerUsage"], {"L1": 1, "L2": 1, "L3": 1, "fallback": 0})
        self.assertEqual(data["bookings"], {"total": 3, "booked": 2, "completed": 0, "cancelled": 1})
        self.assertEqual(data["fillRate"], 0.667)

    def test_stats_all_keys_always_present(self):
        _mk_session(self.patient, "YELLOW", "L2")
        self.auth_as(self.admin)
        data = self.client.get("/api/admin/stats/").json()
        self.assertEqual(set(data["triageLevels"]), {"RED", "YELLOW", "GREEN", "BLUE"})
        self.assertEqual(set(data["layerUsage"]), {"L1", "L2", "L3", "fallback"})


class AdminUsersTests(ClerkAuthTestMixin, APITestCase):
    def setUp(self):
        super().setUp()
        self.admin = User.objects.create_user(
            email="admin@arogya.test", password="pw123456", name="Admin",
            role="admin", clerk_id="user_admin",
        )
        self.patient = User.objects.create_user(
            email="patient@arogya.test", password="pw123456", name="Pat",
            role="patient", clerk_id="user_patient",
        )
        self.doctor = User.objects.create_user(
            email="doc@arogya.test", password="pw123456", name="Doc",
            role="doctor", clerk_id="user_doctor",
        )

    def _role_url(self, uid):
        return f"/api/admin/users/{uid}/role/"

    def test_users_list_admin_only_and_shape(self):
        self.auth_as(self.admin)
        resp = self.client.get("/api/admin/users/")
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        results = resp.json()["results"]
        row = results[0]
        for key in ("id", "name", "email", "role", "clerkId", "dateJoined"):
            self.assertIn(key, row)
        # Non-admin forbidden.
        self.auth_as(self.patient)
        self.assertEqual(
            self.client.get("/api/admin/users/").status_code,
            status.HTTP_403_FORBIDDEN,
        )

    def test_role_change_success_calls_clerk_then_mirrors(self):
        self.auth_as(self.admin)
        with mock.patch("adminportal.clerk.set_user_role") as m:
            resp = self.client.post(
                self._role_url(self.patient.id), {"role": "doctor"}, format="json")
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        self.assertEqual(resp.json()["role"], "doctor")
        m.assert_called_once_with(self.patient.clerk_id, "doctor")
        self.patient.refresh_from_db()
        self.assertEqual(self.patient.role, "doctor")

    def test_role_change_clerk_failure_no_local_write(self):
        self.auth_as(self.admin)
        with mock.patch(
            "adminportal.clerk.set_user_role",
            side_effect=clerk.ClerkAPIError("boom"),
        ):
            resp = self.client.post(
                self._role_url(self.patient.id), {"role": "doctor"}, format="json")
        self.assertEqual(resp.status_code, status.HTTP_502_BAD_GATEWAY)
        self.assertEqual(
            resp.json()["detail"],
            "failed to update role in Clerk; no local changes made",
        )
        self.patient.refresh_from_db()
        self.assertEqual(self.patient.role, "patient")

    def test_role_change_self_demotion_blocked(self):
        self.auth_as(self.admin)
        with mock.patch("adminportal.clerk.set_user_role") as m:
            resp = self.client.post(
                self._role_url(self.admin.id), {"role": "patient"}, format="json")
        self.assertEqual(resp.status_code, status.HTTP_403_FORBIDDEN)
        m.assert_not_called()
        self.admin.refresh_from_db()
        self.assertEqual(self.admin.role, "admin")

    def test_role_change_self_to_admin_is_allowed_noop(self):
        self.auth_as(self.admin)
        with mock.patch("adminportal.clerk.set_user_role"):
            resp = self.client.post(
                self._role_url(self.admin.id), {"role": "admin"}, format="json")
        self.assertEqual(resp.status_code, status.HTTP_200_OK)

    def test_role_change_invalid_role_400(self):
        self.auth_as(self.admin)
        with mock.patch("adminportal.clerk.set_user_role") as m:
            resp = self.client.post(
                self._role_url(self.patient.id), {"role": "superuser"}, format="json")
        self.assertEqual(resp.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(resp.json()["detail"], "invalid role")
        m.assert_not_called()

    def test_role_change_unknown_user_404(self):
        self.auth_as(self.admin)
        with mock.patch("adminportal.clerk.set_user_role") as m:
            resp = self.client.post(
                self._role_url(999999), {"role": "doctor"}, format="json")
        self.assertEqual(resp.status_code, status.HTTP_404_NOT_FOUND)
        m.assert_not_called()

    def test_role_change_user_without_clerk_id_409(self):
        no_clerk = User.objects.create_user(
            email="noclerk@arogya.test", password="pw123456", name="NC", role="patient")
        self.auth_as(self.admin)
        with mock.patch("adminportal.clerk.set_user_role") as m:
            resp = self.client.post(
                self._role_url(no_clerk.id), {"role": "doctor"}, format="json")
        self.assertEqual(resp.status_code, status.HTTP_409_CONFLICT)
        m.assert_not_called()

    def test_role_change_requires_admin(self):
        self.auth_as(self.doctor)
        resp = self.client.post(
            self._role_url(self.patient.id), {"role": "pharmacy"}, format="json")
        self.assertEqual(resp.status_code, status.HTTP_403_FORBIDDEN)


@override_settings(CLERK_API_BASE="https://api.clerk.com", CLERK_SECRET_KEY="sk_test_123")
class ClerkClientTests(TestCase):
    def test_clerk_client_patches_correct_url_and_body(self):
        with mock.patch("adminportal.clerk.httpx.patch") as m:
            m.return_value = mock.Mock(status_code=200)
            clerk.set_user_role("user_xyz", "doctor")
        m.assert_called_once()
        args, kwargs = m.call_args
        self.assertEqual(args[0], "https://api.clerk.com/v1/users/user_xyz/metadata")
        self.assertEqual(kwargs["json"], {"public_metadata": {"role": "doctor"}})
        self.assertEqual(kwargs["headers"]["Authorization"], "Bearer sk_test_123")

    def test_clerk_client_raises_on_error_status(self):
        with mock.patch("adminportal.clerk.httpx.patch") as m:
            m.return_value = mock.Mock(status_code=500)
            with self.assertRaises(clerk.ClerkAPIError):
                clerk.set_user_role("user_xyz", "doctor")
