from django.contrib.auth import get_user_model
from rest_framework import status
from rest_framework.test import APITestCase

from core.test_support import ClerkAuthTestMixin

User = get_user_model()


class VideoCallFlowTests(ClerkAuthTestMixin, APITestCase):
    def setUp(self):
        super().setUp()
        self.patient = User.objects.create_user(
            email="pt@example.com", password="pw123456", name="Pt", role="patient"
        )
        self.doctor = User.objects.create_user(
            email="dr@example.com", password="pw123456", name="Dr", role="doctor"
        )

    def _auth(self, email):
        user = User.objects.get(email=email)
        self.auth_as(user)

    def test_create_poll_accept_and_token(self):
        # Patient calls doctor
        self._auth("pt@example.com")
        resp = self.client.post("/api/video/calls/", {"callee": self.doctor.id}, format="json")
        self.assertEqual(resp.status_code, status.HTTP_201_CREATED, resp.content)
        invite = resp.json()
        channel = invite["channelName"]
        self.assertEqual(invite["status"], "ringing")

        # Doctor polls incoming
        self._auth("dr@example.com")
        resp = self.client.get("/api/video/calls/incoming/")
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        self.assertEqual(len(resp.json()), 1)

        # Doctor accepts
        resp = self.client.post(f"/api/video/calls/{invite['id']}/accept/")
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        self.assertEqual(resp.json()["status"], "accepted")

        # Token endpoint returns the (stub) join payload
        resp = self.client.post("/api/video/token/", {"channelName": channel}, format="json")
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        body = resp.json()
        self.assertEqual(body["channelName"], channel)
        self.assertTrue(body["stub"])
