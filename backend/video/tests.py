from django.contrib.auth import get_user_model
from django.test import override_settings
from rest_framework import status
from rest_framework.test import APITestCase

from clinical.models import Appointment, AppointmentKind, AppointmentStatus, Doctor
from core.test_support import ClerkAuthTestMixin

from .models import CallInvite, CallStatus
from .services import rtc_uid_for

User = get_user_model()

# A 32-char hex App ID / certificate shaped like the real ones. Never read from
# the ambient .env: tests must not change behaviour based on whether the
# developer has configured Agora locally.
FAKE_APP_ID = "a" * 32
FAKE_CERTIFICATE = "b" * 32

testing_mode = override_settings(AGORA_APP_ID=FAKE_APP_ID, AGORA_APP_CERTIFICATE="")
signing_mode = override_settings(
    AGORA_APP_ID=FAKE_APP_ID, AGORA_APP_CERTIFICATE=FAKE_CERTIFICATE
)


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

    @testing_mode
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

        # Token endpoint returns a join payload for a participant
        resp = self.client.post("/api/video/token/", {"channelName": channel}, format="json")
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        body = resp.json()
        self.assertEqual(body["channelName"], channel)
        # Testing mode: no certificate -> null token is the correct payload.
        self.assertIsNone(body["token"])
        self.assertTrue(body["stub"])


class AgoraTokenAuthorizationTests(ClerkAuthTestMixin, APITestCase):
    """The token endpoint must never hand a channel credential to a non-party.

    Regression cover for the original hole: any authenticated user could POST an
    arbitrary channelName and receive a valid token for someone else's consult.
    """

    def setUp(self):
        super().setUp()
        self.patient = User.objects.create_user(
            email="pt@example.com", password="pw123456", name="Pt", role="patient"
        )
        self.doctor_user = User.objects.create_user(
            email="dr@example.com", password="pw123456", name="Dr", role="doctor"
        )
        self.stranger = User.objects.create_user(
            email="nosy@example.com", password="pw123456", name="Nosy", role="patient"
        )
        self.doctor = Doctor.objects.create(
            user=self.doctor_user,
            name="Dr Who",
            speciality="General",
            hospital_name="Test Hospital",
            city="Testville",
        )
        self.appointment = Appointment.objects.create(
            patient_user=self.patient,
            doctor=self.doctor,
            kind=AppointmentKind.INSTANT_VIDEO,
        )
        self.invite = CallInvite.objects.create(
            caller=self.patient,
            callee=self.doctor_user,
            channel_name="arogya-deadbeef1234",
            status=CallStatus.RINGING,
        )

    def _token(self, channel_name):
        return self.client.post(
            "/api/video/token/", {"channelName": channel_name}, format="json"
        )

    # ---- appointment channels -------------------------------------------
    @testing_mode
    def test_appointment_patient_allowed(self):
        self.auth_as(self.patient)
        self.assertEqual(self._token(self.appointment.channel_name).status_code, 200)

    @testing_mode
    def test_appointment_doctor_allowed(self):
        self.auth_as(self.doctor_user)
        self.assertEqual(self._token(self.appointment.channel_name).status_code, 200)

    @testing_mode
    def test_appointment_stranger_denied(self):
        self.auth_as(self.stranger)
        resp = self._token(self.appointment.channel_name)
        self.assertEqual(resp.status_code, status.HTTP_403_FORBIDDEN, resp.content)

    @testing_mode
    def test_cancelled_appointment_denied(self):
        self.appointment.status = AppointmentStatus.CANCELLED
        self.appointment.save(update_fields=["status"])
        self.auth_as(self.patient)
        self.assertEqual(
            self._token(self.appointment.channel_name).status_code,
            status.HTTP_403_FORBIDDEN,
        )

    # ---- call-invite channels -------------------------------------------
    @testing_mode
    def test_invite_participant_allowed(self):
        self.auth_as(self.doctor_user)
        self.assertEqual(self._token(self.invite.channel_name).status_code, 200)

    @testing_mode
    def test_invite_stranger_denied(self):
        self.auth_as(self.stranger)
        self.assertEqual(
            self._token(self.invite.channel_name).status_code, status.HTTP_403_FORBIDDEN
        )

    @testing_mode
    def test_declined_invite_denied(self):
        self.invite.status = CallStatus.DECLINED
        self.invite.save(update_fields=["status"])
        self.auth_as(self.patient)
        self.assertEqual(
            self._token(self.invite.channel_name).status_code, status.HTTP_403_FORBIDDEN
        )

    # ---- unknown / crafted channels -------------------------------------
    @testing_mode
    def test_unknown_channel_denied(self):
        self.auth_as(self.patient)
        for crafted in [
            "arogya-appt-999999",  # appointment that does not exist
            "arogya-room-d1",  # the web app's per-doctor room name
            "someone-elses-channel",
            "arogya-appt-",  # malformed
        ]:
            with self.subTest(channel=crafted):
                self.assertEqual(
                    self._token(crafted).status_code, status.HTTP_403_FORBIDDEN
                )

    @testing_mode
    def test_anonymous_denied(self):
        self.client.credentials()  # drop the bearer
        self.assertEqual(
            self._token(self.appointment.channel_name).status_code,
            status.HTTP_401_UNAUTHORIZED,
        )

    # ---- uid is server-derived ------------------------------------------
    @testing_mode
    def test_uid_comes_from_the_authenticated_user(self):
        self.auth_as(self.patient)
        body = self._token(self.appointment.channel_name).json()
        self.assertEqual(body["uid"], rtc_uid_for(self.patient))

    @testing_mode
    def test_client_supplied_uid_is_ignored(self):
        # Sending someone else's uid must not mint a token for that identity.
        self.auth_as(self.patient)
        resp = self.client.post(
            "/api/video/token/",
            {"channelName": self.appointment.channel_name, "uid": 999999},
            format="json",
        )
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.json()["uid"], rtc_uid_for(self.patient))

    # ---- signing / configuration modes ----------------------------------
    @signing_mode
    def test_certificate_set_yields_a_signed_token(self):
        self.auth_as(self.patient)
        body = self._token(self.appointment.channel_name).json()
        self.assertFalse(body["stub"])
        self.assertIsNotNone(body["token"])
        # AccessToken layout: "006" + appId + base64 signature payload.
        self.assertTrue(body["token"].startswith("006" + FAKE_APP_ID))
        self.assertGreater(body["expireAt"], 0)

    @override_settings(AGORA_APP_ID="", AGORA_APP_CERTIFICATE="")
    def test_missing_app_id_is_503_not_a_broken_payload(self):
        self.auth_as(self.patient)
        resp = self._token(self.appointment.channel_name)
        self.assertEqual(resp.status_code, status.HTTP_503_SERVICE_UNAVAILABLE)

    @testing_mode
    def test_channel_name_is_required(self):
        self.auth_as(self.patient)
        resp = self.client.post("/api/video/token/", {}, format="json")
        self.assertEqual(resp.status_code, status.HTTP_400_BAD_REQUEST)
