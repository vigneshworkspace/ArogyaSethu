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

        # Login: the deprecated simplejwt endpoint still issues a token pair,
        # but its Bearer token no longer authenticates API requests (Clerk owns
        # identity). We only assert the endpoint still responds with the pair.
        resp = self.client.post(
            "/api/auth/login/",
            {"email": "t@example.com", "password": "secret123"},
            format="json",
        )
        self.assertEqual(resp.status_code, status.HTTP_200_OK, resp.content)
        body = resp.json()
        self.assertIn("access", body)
        self.assertEqual(body["user"]["role"], "patient")

        # Me (authenticated via force_authenticate, matching the Clerk flow).
        user = User.objects.get(email="t@example.com")
        self.client.force_authenticate(user=user)
        resp = self.client.get("/api/auth/me/")
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        me = resp.json()
        self.assertEqual(me["email"], "t@example.com")
        # /me/ now surfaces clerkId (null until a Clerk identity is linked).
        self.assertIn("clerkId", me)
        self.assertIsNone(me["clerkId"])

    def test_me_requires_auth(self):
        resp = self.client.get("/api/auth/me/")
        self.assertEqual(resp.status_code, status.HTTP_401_UNAUTHORIZED)
