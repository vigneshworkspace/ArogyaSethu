from django.contrib.auth import get_user_model
from rest_framework import status
from rest_framework.test import APITestCase

User = get_user_model()


class AuthFlowTests(APITestCase):
    def test_register_login_me(self):
        # Register
        resp = self.client.post(
            "/api/auth/register/",
            {"name": "Test Patient", "email": "t@example.com", "role": "patient", "password": "secret123"},
            format="json",
        )
        self.assertEqual(resp.status_code, status.HTTP_201_CREATED, resp.content)
        self.assertEqual(resp.json()["initials"], "TP")

        # Login
        resp = self.client.post(
            "/api/auth/login/",
            {"email": "t@example.com", "password": "secret123"},
            format="json",
        )
        self.assertEqual(resp.status_code, status.HTTP_200_OK, resp.content)
        body = resp.json()
        self.assertIn("access", body)
        self.assertEqual(body["user"]["role"], "patient")

        # Me (authenticated)
        token = body["access"]
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {token}")
        resp = self.client.get("/api/auth/me/")
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        self.assertEqual(resp.json()["email"], "t@example.com")

    def test_me_requires_auth(self):
        resp = self.client.get("/api/auth/me/")
        self.assertEqual(resp.status_code, status.HTTP_401_UNAUTHORIZED)
