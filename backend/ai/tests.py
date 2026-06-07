from django.contrib.auth import get_user_model
from rest_framework import status
from rest_framework.test import APITestCase

from .services import AIService

User = get_user_model()


class AIServiceTests(APITestCase):
    """No GEMINI_API_KEY in tests -> canned fallback path exercised."""

    def test_chat_appends_disclaimer_en(self):
        reply = AIService.chat("I have a headache", "en")
        self.assertIn("not a diagnosis", reply.lower())

    def test_symptoms_localized_fallback_hi(self):
        reply = AIService.analyze_symptoms("बुखार", "hi")
        # Hindi disclaimer marker present.
        self.assertIn("निदान", reply)

    def test_unknown_language_defaults_to_en(self):
        reply = AIService.chat("hello", "fr")
        self.assertIn("not a diagnosis", reply.lower())


class AIEndpointTests(APITestCase):
    def setUp(self):
        User.objects.create_user(email="u@example.com", password="pw123456", name="U", role="patient")
        resp = self.client.post("/api/auth/login/", {"email": "u@example.com", "password": "pw123456"}, format="json")
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {resp.json()['access']}")

    def test_chat_endpoint(self):
        resp = self.client.post("/api/ai/chat/", {"prompt": "I feel tired", "language": "en"}, format="json")
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        self.assertIn("reply", resp.json())

    def test_symptoms_endpoint_requires_auth(self):
        self.client.credentials()  # drop auth
        resp = self.client.post("/api/ai/symptoms/", {"symptoms": "fever"}, format="json")
        self.assertEqual(resp.status_code, status.HTTP_401_UNAUTHORIZED)
