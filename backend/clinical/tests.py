from django.contrib.auth import get_user_model
from rest_framework import status
from rest_framework.test import APITestCase

from .models import Consultation, Patient

User = get_user_model()


class RoleIsolationTests(APITestCase):
    def setUp(self):
        self.p1 = User.objects.create_user(
            email="p1@example.com", password="pw123456", name="Patient One", role="patient"
        )
        self.p2 = User.objects.create_user(
            email="p2@example.com", password="pw123456", name="Patient Two", role="patient"
        )
        self.rec1 = Patient.objects.create(user=self.p1, name="Patient One", mrn="MRN-T1", age=30, gender="Male")
        self.rec2 = Patient.objects.create(user=self.p2, name="Patient Two", mrn="MRN-T2", age=40, gender="Female")
        Consultation.objects.create(
            title="Checkup", patient_name="Patient One", patient=self.rec1,
            doctor="Dr. X", date="July 1, 2024", time="10:00 AM", status="planned",
        )

    def _auth(self, email):
        resp = self.client.post("/api/auth/login/", {"email": email, "password": "pw123456"}, format="json")
        token = resp.json()["access"]
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {token}")

    def test_patient_sees_only_own_record(self):
        self._auth("p1@example.com")
        resp = self.client.get("/api/patients/")
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        names = [p["name"] for p in resp.json()["results"]]
        self.assertEqual(names, ["Patient One"])

    def test_patient_cannot_read_other_patient_record(self):
        self._auth("p1@example.com")
        resp = self.client.get(f"/api/patients/{self.rec2.id}/")
        self.assertEqual(resp.status_code, status.HTTP_404_NOT_FOUND)

    def test_patient_sees_only_own_consultations(self):
        self._auth("p2@example.com")
        resp = self.client.get("/api/consultations/")
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        self.assertEqual(resp.json()["results"], [])
