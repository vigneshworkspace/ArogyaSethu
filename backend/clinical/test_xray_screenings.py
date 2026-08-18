"""Tests for POST/GET /api/xray-screenings/ (Task 11 — on-device X-ray).

Runs identically on SQLite and Postgres: no DB-specific SQL, JSONField is used
the same way the existing TriageSession tests use it.
"""
from django.contrib.auth import get_user_model
from rest_framework.test import APITestCase

from core.test_support import ClerkAuthTestMixin

from .models import Patient, XrayScreening

User = get_user_model()

URL = "/api/xray-screenings/"


def _payload(**overrides):
    body = {
        "label": "Pneumonia",
        "probabilities": {
            "Pneumonia": 0.68,
            "Pleural effusion": 0.16,
            "Normal": 0.11,
            "Nodule": 0.05,
        },
        "modelVersion": "swin-v1",
        "isStub": False,
        "metadata": {"filename": "chest-001.jpg"},
    }
    body.update(overrides)
    return body


class XrayScreeningTests(ClerkAuthTestMixin, APITestCase):
    def setUp(self):
        super().setUp()
        self.doctor = User.objects.create_user(
            email="doc@example.com", password="pw123456", name="Doc", role="doctor"
        )
        self.doctor2 = User.objects.create_user(
            email="doc2@example.com", password="pw123456", name="Doc Two", role="doctor"
        )
        self.patient = User.objects.create_user(
            email="pt@example.com", password="pw123456", name="Pat", role="patient"
        )
        self.pharm = User.objects.create_user(
            email="ph@example.com", password="pw123456", name="Ph", role="pharmacy"
        )
        self.admin = User.objects.create_user(
            email="ad@example.com", password="pw123456", name="Ad", role="admin"
        )
        self.patient_rec = Patient.objects.create(
            name="Ravi Menon", mrn="MRN-X1", age=52, gender="Male"
        )

    # ---- create -----------------------------------------------------------
    def test_doctor_create_returns_201_camel_case(self):
        self.auth_as(self.doctor)
        res = self.client.post(URL, _payload(), format="json")
        self.assertEqual(res.status_code, 201, res.content)
        wire = res.json()
        # camelCase applied by the global renderer.
        self.assertIn("modelVersion", wire)
        self.assertIn("isStub", wire)
        self.assertIn("createdAt", wire)
        self.assertEqual(wire["label"], "Pneumonia")
        self.assertEqual(XrayScreening.objects.count(), 1)
        # doctor is stamped server-side from the authenticated user.
        self.assertEqual(XrayScreening.objects.first().doctor_id, self.doctor.id)

    def test_confidence_derived_from_probabilities_when_omitted(self):
        self.auth_as(self.doctor)
        res = self.client.post(URL, _payload(), format="json")
        self.assertEqual(res.status_code, 201, res.content)
        self.assertAlmostEqual(res.json()["confidence"], 0.68, places=5)

    def test_explicit_confidence_is_kept(self):
        self.auth_as(self.doctor)
        res = self.client.post(URL, _payload(confidence=0.9), format="json")
        self.assertEqual(res.status_code, 201, res.content)
        self.assertAlmostEqual(res.json()["confidence"], 0.9, places=5)

    def test_optional_patient_link(self):
        self.auth_as(self.doctor)
        # null patient is accepted.
        res = self.client.post(URL, _payload(patientId=None), format="json")
        self.assertEqual(res.status_code, 201, res.content)
        self.assertIsNone(XrayScreening.objects.get(id=res.json()["id"]).patient_id)
        # a real patient id links the row.
        res2 = self.client.post(URL, _payload(patientId=self.patient_rec.id), format="json")
        self.assertEqual(res2.status_code, 201, res2.content)
        self.assertEqual(
            XrayScreening.objects.get(id=res2.json()["id"]).patient_id,
            self.patient_rec.id,
        )

    def test_bad_probabilities_400(self):
        self.auth_as(self.doctor)
        res = self.client.post(URL, _payload(probabilities="oops"), format="json")
        self.assertEqual(res.status_code, 400)

    # ---- list / RBAC scoping ---------------------------------------------
    def test_list_scoped_to_own_doctor(self):
        self.auth_as(self.doctor)
        self.client.post(URL, _payload(), format="json")
        self.auth_as(self.doctor2)
        self.client.post(URL, _payload(label="Normal"), format="json")
        # doctor2 sees only their own row.
        res = self.client.get(URL)
        self.assertEqual(res.status_code, 200)
        results = res.data["results"] if isinstance(res.data, dict) else res.data
        self.assertEqual(len(results), 1)
        self.assertEqual(results[0]["label"], "Normal")

    # ---- RBAC: non-doctors forbidden -------------------------------------
    def test_patient_forbidden_create_and_list(self):
        self.auth_as(self.patient)
        self.assertEqual(self.client.post(URL, _payload(), format="json").status_code, 403)
        self.assertEqual(self.client.get(URL).status_code, 403)

    def test_pharmacy_forbidden(self):
        self.auth_as(self.pharm)
        self.assertEqual(self.client.post(URL, _payload(), format="json").status_code, 403)
        self.assertEqual(self.client.get(URL).status_code, 403)

    def test_admin_forbidden(self):
        self.auth_as(self.admin)
        self.assertEqual(self.client.get(URL).status_code, 403)

    def test_unauthenticated_401(self):
        self.assertEqual(self.client.get(URL).status_code, 401)
        self.assertEqual(self.client.post(URL, _payload(), format="json").status_code, 401)
