"""Tests for provider onboarding + admin verification (spec §2.8).

Covers: admin-role register rejected; doctor apply -> pending; /me/ reflects
status transitions; admin approve/reject(reason required)/suspend;
IsApprovedDoctor blocks a pending doctor and allows an approved one; patient
DoctorViewSet.list hides non-approved doctors; non-admin hitting the admin
queue -> 403.

Wire contract is camelCase (global renderer/parser): requests send camelCase
keys, responses expose camelCase keys.
"""
from django.contrib.auth import get_user_model
from rest_framework import status
from rest_framework.test import APIRequestFactory, APITestCase

from clinical.models import Doctor
from core.permissions import IsApprovedDoctor, IsApprovedPharmacy
from pharmacy.models import Pharmacy

User = get_user_model()

PW = "pw123456"


class _AuthMixin:
    def _make(self, email, role, name="Test User"):
        return User.objects.create_user(email=email, password=PW, name=name, role=role)

    def _auth(self, email):
        # Clerk owns identity now; simplejwt Bearer tokens no longer
        # authenticate. Authenticate directly as the user under test.
        user = User.objects.get(email=email)
        self.client.force_authenticate(user=user)
        return user

    def _unauth(self):
        self.client.force_authenticate(user=None)


# ===========================================================================
# Registration
# ===========================================================================
class RegisterTests(APITestCase):
    def test_admin_cannot_self_register(self):
        resp = self.client.post(
            "/api/auth/register/",
            {"name": "Sneaky", "email": "sneak@example.com", "role": "admin", "password": PW},
            format="json",
        )
        self.assertEqual(resp.status_code, status.HTTP_400_BAD_REQUEST, resp.content)
        self.assertIn("role", resp.json())

    def test_doctor_can_register(self):
        resp = self.client.post(
            "/api/auth/register/",
            {"name": "New Doc", "email": "newdoc@example.com", "role": "doctor", "password": PW},
            format="json",
        )
        self.assertEqual(resp.status_code, status.HTTP_201_CREATED, resp.content)


# ===========================================================================
# Provider self-service: apply + /me/
# ===========================================================================
class ProviderApplyTests(_AuthMixin, APITestCase):
    def setUp(self):
        self.doc = self._make("doc@example.com", "doctor", "Dr. Apply")
        self.pharma = self._make("ph@example.com", "pharmacy", "Apply Pharmacy")

    def test_me_unsubmitted_before_apply(self):
        self._auth("doc@example.com")
        resp = self.client.get("/api/providers/me/")
        self.assertEqual(resp.status_code, status.HTTP_200_OK, resp.content)
        body = resp.json()
        self.assertEqual(body["kind"], "doctor")
        self.assertEqual(body["verificationStatus"], "unsubmitted")

    def test_doctor_apply_creates_pending(self):
        self._auth("doc@example.com")
        resp = self.client.post(
            "/api/providers/doctor/apply/",
            {
                "speciality": "Cardiologist",
                "hospitalName": "Rural HC",
                "city": "Nabarangpur",
                "qualification": "MBBS",
                "registrationCouncil": "Odisha Medical Council",
                "credentialNumber": "OMC-123",
            },
            format="multipart",
        )
        self.assertEqual(resp.status_code, status.HTTP_200_OK, resp.content)
        body = resp.json()
        self.assertEqual(body["verificationStatus"], "pending")
        self.assertEqual(body["credentialNumber"], "OMC-123")
        self.assertEqual(body["hospitalName"], "Rural HC")
        self.assertIsNotNone(body["submittedAt"])

        # A linked Doctor now exists in pending.
        self.doc.refresh_from_db()
        doctor = Doctor.objects.get(user=self.doc)
        self.assertEqual(doctor.verification_status, "pending")

        # /me/ reflects pending.
        resp = self.client.get("/api/providers/me/")
        self.assertEqual(resp.json()["verificationStatus"], "pending")

    def test_pharmacy_apply_creates_pending(self):
        self._auth("ph@example.com")
        resp = self.client.post(
            "/api/providers/pharmacy/apply/",
            {
                "name": "Janata Medical",
                "address": "5 Bazaar",
                "city": "Nabarangpur",
                "pincode": "764059",
                "phone": "555-0202",
                "credentialNumber": "DL-PH-1",
            },
            format="multipart",
        )
        self.assertEqual(resp.status_code, status.HTTP_200_OK, resp.content)
        self.assertEqual(resp.json()["verificationStatus"], "pending")
        self.assertTrue(Pharmacy.objects.filter(user=self.pharma, verification_status="pending").exists())

    def test_doctor_apply_requires_doctor_role(self):
        self._auth("ph@example.com")  # pharmacy hitting doctor apply
        resp = self.client.post("/api/providers/doctor/apply/", {"speciality": "X"}, format="multipart")
        self.assertEqual(resp.status_code, status.HTTP_403_FORBIDDEN, resp.content)

    def test_me_verification_status_on_user(self):
        # The user serializer surfaces verificationStatus in /api/auth/me/.
        self._auth("doc@example.com")
        resp = self.client.get("/api/auth/me/")
        self.assertEqual(resp.status_code, status.HTTP_200_OK, resp.content)
        self.assertEqual(resp.json()["verificationStatus"], "unsubmitted")


# ===========================================================================
# Admin review: approve / reject / suspend + status transitions via /me/
# ===========================================================================
class AdminReviewTests(_AuthMixin, APITestCase):
    def setUp(self):
        self.admin = self._make("admin@example.com", "admin", "Admin")
        self.admin.is_staff = True
        self.admin.is_superuser = True
        self.admin.save()
        self.doc = self._make("doc@example.com", "doctor", "Dr. Review")
        # Doctor applies to create a pending profile.
        self._auth("doc@example.com")
        self.client.post(
            "/api/providers/doctor/apply/",
            {"speciality": "GP", "credentialNumber": "C-1"},
            format="multipart",
        )
        self.doctor = Doctor.objects.get(user=self.doc)
        self._unauth()  # clear auth

    def _me_status(self):
        self._auth("doc@example.com")
        return self.client.get("/api/providers/me/").json()["verificationStatus"]

    def test_admin_list_shows_pending_applicant(self):
        self._auth("admin@example.com")
        resp = self.client.get("/api/admin/verifications/?status=pending")
        self.assertEqual(resp.status_code, status.HTTP_200_OK, resp.content)
        emails = [r["userEmail"] for r in resp.json()["results"]]
        self.assertIn("doc@example.com", emails)

    def test_admin_kind_filter(self):
        self._auth("admin@example.com")
        resp = self.client.get("/api/admin/verifications/?kind=pharmacy")
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        kinds = {r["kind"] for r in resp.json()["results"]}
        self.assertNotIn("doctor", kinds)

    def test_admin_detail(self):
        self._auth("admin@example.com")
        resp = self.client.get(f"/api/admin/verifications/doctor/{self.doctor.id}/")
        self.assertEqual(resp.status_code, status.HTTP_200_OK, resp.content)
        body = resp.json()
        self.assertEqual(body["kind"], "doctor")
        self.assertEqual(body["credentialNumber"], "C-1")
        self.assertIn("credentialDocUrl", body)

    def test_admin_approve(self):
        self._auth("admin@example.com")
        resp = self.client.post(f"/api/admin/verifications/doctor/{self.doctor.id}/approve/")
        self.assertEqual(resp.status_code, status.HTTP_200_OK, resp.content)
        self.assertEqual(resp.json()["verificationStatus"], "approved")
        self.doctor.refresh_from_db()
        self.assertEqual(self.doctor.verification_status, "approved")
        self.assertIsNotNone(self.doctor.reviewed_at)
        self.assertEqual(self.doctor.reviewed_by, self.admin)
        self._unauth()
        self.assertEqual(self._me_status(), "approved")

    def test_admin_reject_requires_reason(self):
        self._auth("admin@example.com")
        # Missing reason -> 400.
        resp = self.client.post(f"/api/admin/verifications/doctor/{self.doctor.id}/reject/", {}, format="json")
        self.assertEqual(resp.status_code, status.HTTP_400_BAD_REQUEST, resp.content)
        # Blank reason -> 400.
        resp = self.client.post(
            f"/api/admin/verifications/doctor/{self.doctor.id}/reject/", {"reason": "   "}, format="json"
        )
        self.assertEqual(resp.status_code, status.HTTP_400_BAD_REQUEST, resp.content)
        # Valid reason -> rejected with reviewNote.
        resp = self.client.post(
            f"/api/admin/verifications/doctor/{self.doctor.id}/reject/",
            {"reason": "Blurry document"},
            format="json",
        )
        self.assertEqual(resp.status_code, status.HTTP_200_OK, resp.content)
        self.assertEqual(resp.json()["verificationStatus"], "rejected")
        self.assertEqual(resp.json()["reviewNote"], "Blurry document")
        self._unauth()
        self.assertEqual(self._me_status(), "rejected")

    def test_admin_suspend_reason_optional(self):
        self._auth("admin@example.com")
        resp = self.client.post(f"/api/admin/verifications/doctor/{self.doctor.id}/suspend/", {}, format="json")
        self.assertEqual(resp.status_code, status.HTTP_200_OK, resp.content)
        self.assertEqual(resp.json()["verificationStatus"], "suspended")

    def test_resubmit_after_rejection(self):
        # Reject, then the doctor resubmits via the same apply endpoint -> pending.
        self._auth("admin@example.com")
        self.client.post(
            f"/api/admin/verifications/doctor/{self.doctor.id}/reject/",
            {"reason": "Fix docs"},
            format="json",
        )
        self._unauth()
        self._auth("doc@example.com")
        resp = self.client.post(
            "/api/providers/doctor/apply/", {"credentialNumber": "C-2"}, format="multipart"
        )
        self.assertEqual(resp.status_code, status.HTTP_200_OK, resp.content)
        self.assertEqual(resp.json()["verificationStatus"], "pending")
        self.assertEqual(resp.json()["reviewNote"], "")

    def test_non_admin_forbidden(self):
        self._auth("doc@example.com")  # a doctor, not admin
        resp = self.client.get("/api/admin/verifications/")
        self.assertEqual(resp.status_code, status.HTTP_403_FORBIDDEN, resp.content)

    def test_anonymous_forbidden(self):
        resp = self.client.get("/api/admin/verifications/")
        self.assertEqual(resp.status_code, status.HTTP_401_UNAUTHORIZED)


# ===========================================================================
# Approved-only patient visibility (DoctorViewSet.list)
# ===========================================================================
class DoctorVisibilityTests(_AuthMixin, APITestCase):
    def setUp(self):
        self.patient = self._make("pt@example.com", "patient", "A Patient")
        Doctor.objects.create(
            name="Dr. Approved", speciality="GP", hospital_name="H", city="C",
            verification_status="approved",
        )
        Doctor.objects.create(
            name="Dr. Pending", speciality="GP", hospital_name="H", city="C",
            verification_status="pending",
        )

    def test_patient_sees_only_approved_doctors(self):
        self._auth("pt@example.com")
        resp = self.client.get("/api/doctors/")
        self.assertEqual(resp.status_code, status.HTTP_200_OK, resp.content)
        names = [d["name"] for d in resp.json()["results"]]
        self.assertIn("Dr. Approved", names)
        self.assertNotIn("Dr. Pending", names)


# ===========================================================================
# IsApprovedDoctor / IsApprovedPharmacy permission classes
# ===========================================================================
class ApprovedProviderPermissionTests(APITestCase):
    def setUp(self):
        self.factory = APIRequestFactory()

    def _check(self, perm, user):
        request = self.factory.get("/")
        request.user = user
        return perm().has_permission(request, view=None)

    def test_is_approved_doctor_blocks_pending_allows_approved(self):
        pending = User.objects.create_user(
            email="pd@example.com", password=PW, name="Pending Doc", role="doctor"
        )
        Doctor.objects.create(
            user=pending, name="Pending Doc", speciality="GP", hospital_name="H",
            city="C", verification_status="pending",
        )
        self.assertFalse(self._check(IsApprovedDoctor, pending))

        approved = User.objects.create_user(
            email="ad@example.com", password=PW, name="Approved Doc", role="doctor"
        )
        Doctor.objects.create(
            user=approved, name="Approved Doc", speciality="GP", hospital_name="H",
            city="C", verification_status="approved",
        )
        self.assertTrue(self._check(IsApprovedDoctor, approved))

    def test_is_approved_doctor_blocks_doctor_without_profile(self):
        doc = User.objects.create_user(
            email="np@example.com", password=PW, name="No Profile", role="doctor"
        )
        self.assertFalse(self._check(IsApprovedDoctor, doc))

    def test_is_approved_pharmacy(self):
        pending = User.objects.create_user(
            email="pp@example.com", password=PW, name="Pending Ph", role="pharmacy"
        )
        Pharmacy.objects.create(user=pending, name="Pending Ph", verification_status="pending")
        self.assertFalse(self._check(IsApprovedPharmacy, pending))

        approved = User.objects.create_user(
            email="ap@example.com", password=PW, name="Approved Ph", role="pharmacy"
        )
        Pharmacy.objects.create(user=approved, name="Approved Ph", verification_status="approved")
        self.assertTrue(self._check(IsApprovedPharmacy, approved))
