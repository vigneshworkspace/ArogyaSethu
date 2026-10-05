from django.contrib.auth import get_user_model
from django.test import override_settings
from rest_framework import status
from rest_framework.test import APITestCase

User = get_user_model()

# Fake creds: the token builder only needs a 32-char certificate to sign; these
# tests assert the *shape* and the identity binding, not Agora acceptance
# (that is verified against the live service, see docs).
FAKE_APP_ID = "a" * 32
FAKE_CERT = "b" * 32


class VideoCallFlowTests(APITestCase):
    def setUp(self):
        self.patient = User.objects.create_user(
            email="pt@example.com", password="pw123456", name="Pt", role="patient"
        )
        self.doctor = User.objects.create_user(
            email="dr@example.com", password="pw123456", name="Dr", role="doctor"
        )

    def _auth(self, email):
        # Clerk owns identity now; authenticate directly as the user under test.
        self.client.force_authenticate(user=User.objects.get(email=email))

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

        # Token endpoint returns the join payload for the accepted call.
        resp = self.client.post("/api/video/token/", {"channelName": channel}, format="json")
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        self.assertEqual(resp.json()["channelName"], channel)

    @override_settings(AGORA_APP_ID="a" * 32, AGORA_APP_CERTIFICATE="")
    def test_token_falls_back_to_testing_mode_without_a_certificate(self):
        self._auth("pt@example.com")
        body = self.client.post(
            "/api/video/token/", {"channelName": "arogya-room-1"}, format="json"
        ).json()
        self.assertTrue(body["stub"])
        self.assertIsNone(body["token"])


@override_settings(AGORA_APP_ID=FAKE_APP_ID, AGORA_APP_CERTIFICATE=FAKE_CERT)
class AgoraTokenSigningTests(APITestCase):
    def setUp(self):
        self.user = User.objects.create_user(
            email="pt@example.com", password="pw123456", name="Pt", role="patient"
        )
        self.other = User.objects.create_user(
            email="dr@example.com", password="pw123456", name="Dr", role="doctor"
        )
        self.client.force_authenticate(user=self.user)

    def test_rtc_token_is_signed_for_the_authenticated_user(self):
        resp = self.client.post(
            "/api/video/token/", {"channelName": "arogya-room-7"}, format="json"
        )
        self.assertEqual(resp.status_code, status.HTTP_200_OK, resp.content)
        body = resp.json()
        self.assertFalse(body["stub"])
        self.assertTrue(body["token"].startswith("006"))
        # uid is the caller's own id — a client cannot request one for someone else.
        self.assertEqual(body["uid"], str(self.user.id))
        self.assertNotEqual(body["uid"], str(self.other.id))
        self.assertEqual(body["appId"], FAKE_APP_ID)

    def test_rtm_token_is_signed_for_the_authenticated_user(self):
        resp = self.client.post("/api/video/rtm-token/")
        self.assertEqual(resp.status_code, status.HTTP_200_OK, resp.content)
        body = resp.json()
        self.assertFalse(body["stub"])
        self.assertTrue(body["token"].startswith("006"))
        self.assertEqual(body["userId"], str(self.user.id))

    def test_token_endpoints_require_authentication(self):
        self.client.force_authenticate(user=None)
        self.assertEqual(
            self.client.post("/api/video/token/", {"channelName": "c"}, format="json").status_code,
            status.HTTP_401_UNAUTHORIZED,
        )
        self.assertEqual(
            self.client.post("/api/video/rtm-token/").status_code,
            status.HTTP_401_UNAUTHORIZED,
        )
