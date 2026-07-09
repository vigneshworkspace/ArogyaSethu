"""Stage-1 test gate for `ClerkJWTAuthentication` (PRD D2, §5.3).

Every request goes through the real stack via `APIClient` against
`GET /api/auth/me/`, with forged RS256 tokens from `core.test_support` and
`jwt.PyJWKClient.fetch_data` mocked so no network call ever happens. See
`core/test_support.py` for the shared RSA keypair(s)/JWKS/mixin.
"""
import time
from unittest import mock

from django.contrib.auth import get_user_model
from django.test import override_settings
from rest_framework import status
from rest_framework.test import APITestCase

from core.test_support import (
    TEST_JWKS,
    TEST_JWKS_WITH_KID2,
    TEST_KID_2,
    TEST_PRIVATE_KEY_2,
    UNRELATED_PRIVATE_KEY,
    ClerkAuthTestMixin,
    make_token,
)

User = get_user_model()

ME_URL = "/api/auth/me/"


def bearer(token):
    return {"HTTP_AUTHORIZATION": f"Bearer {token}"}


class ClerkJWTAuthenticationTests(ClerkAuthTestMixin, APITestCase):
    def test_valid_token_returns_me_with_clerk_id(self):
        token = make_token()
        resp = self.client.get(ME_URL, **bearer(token))

        self.assertEqual(resp.status_code, status.HTTP_200_OK, resp.content)
        body = resp.json()
        self.assertEqual(body["role"], "patient")
        self.assertEqual(body["clerkId"], "user_abc")
        # camelCase renderer: no leftover snake_case keys.
        self.assertNotIn("clerk_id", body)
        self.assertIn("clerkId", body)

    def test_expired_token_returns_401(self):
        now = int(time.time())
        token = make_token(iat=now - 400, nbf=now - 400, exp=now - 300)
        resp = self.client.get(ME_URL, **bearer(token))

        self.assertEqual(resp.status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertEqual(resp.json()["detail"], "Token expired.")

    def test_expired_within_leeway_ok(self):
        now = int(time.time())
        # exp 10s in the past; CLERK_JWT_LEEWAY=30 in the mixin, so this
        # still verifies (clock-skew tolerance).
        token = make_token(iat=now - 70, nbf=now - 70, exp=now - 10)
        resp = self.client.get(ME_URL, **bearer(token))

        self.assertEqual(resp.status_code, status.HTTP_200_OK, resp.content)

    def test_wrong_issuer_returns_401(self):
        token = make_token(iss="https://evil.example")
        resp = self.client.get(ME_URL, **bearer(token))

        self.assertEqual(resp.status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertEqual(resp.json()["detail"], "Invalid issuer.")

    def test_unknown_kid_refetches_jwks_and_succeeds(self):
        token = make_token(key=TEST_PRIVATE_KEY_2, headers={"kid": TEST_KID_2})

        # First (cached) fetch lacks kid-2; the client's built-in retry
        # refetches once more and this time finds it.
        with mock.patch(
            "jwt.PyJWKClient.fetch_data",
            side_effect=[TEST_JWKS, TEST_JWKS_WITH_KID2],
        ) as fetch_mock:
            resp = self.client.get(ME_URL, **bearer(token))

        self.assertEqual(resp.status_code, status.HTTP_200_OK, resp.content)
        self.assertEqual(fetch_mock.call_count, 2)

    def test_unknown_kid_still_missing_returns_401(self):
        # The mixin's default mock always returns TEST_JWKS (no kid-2), so
        # both the initial fetch and the automatic refetch come up empty.
        token = make_token(key=TEST_PRIVATE_KEY_2, headers={"kid": TEST_KID_2})
        resp = self.client.get(ME_URL, **bearer(token))

        self.assertEqual(resp.status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertEqual(resp.json()["detail"], "Unknown signing key.")

    def test_nbf_future_within_leeway_ok(self):
        now = int(time.time())
        token = make_token(nbf=now + 10)
        resp = self.client.get(ME_URL, **bearer(token))

        self.assertEqual(resp.status_code, status.HTTP_200_OK, resp.content)

    def test_nbf_future_beyond_leeway_401(self):
        now = int(time.time())
        token = make_token(nbf=now + 300)
        resp = self.client.get(ME_URL, **bearer(token))

        self.assertEqual(resp.status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertEqual(resp.json()["detail"], "Token not yet valid.")

    def test_missing_role_claim_defaults_patient(self):
        # No `metadata` claim at all -> `_get_or_provision_user` falls back
        # to "patient" (`metadata.get("role") or "patient"`).
        token = make_token(sub="user_norole", metadata=None)
        resp = self.client.get(ME_URL, **bearer(token))

        self.assertEqual(resp.status_code, status.HTTP_200_OK, resp.content)
        self.assertEqual(resp.json()["role"], "patient")
        user = User.objects.get(clerk_id="user_norole")
        self.assertEqual(user.role, "patient")

    def test_unknown_role_value_defaults_patient(self):
        token = make_token(sub="user_wizard", metadata={"role": "wizard"})
        resp = self.client.get(ME_URL, **bearer(token))

        self.assertEqual(resp.status_code, status.HTTP_200_OK, resp.content)
        self.assertEqual(resp.json()["role"], "patient")
        user = User.objects.get(clerk_id="user_wizard")
        self.assertEqual(user.role, "patient")

    def test_auto_provision_creates_user(self):
        self.assertFalse(User.objects.filter(clerk_id="user_newbie").exists())
        token = make_token(
            sub="user_newbie",
            email="newbie@example.com",
            name="New Bie",
            metadata={"role": "doctor"},
        )
        resp = self.client.get(ME_URL, **bearer(token))

        self.assertEqual(resp.status_code, status.HTTP_200_OK, resp.content)
        user = User.objects.get(clerk_id="user_newbie")
        self.assertEqual(user.email, "newbie@example.com")
        self.assertEqual(user.name, "New Bie")
        self.assertEqual(user.role, "doctor")
        self.assertFalse(user.has_usable_password())

    def test_email_collision_links_existing_user(self):
        existing = User.objects.create(
            email="existing@arogya.test", name="Existing User", role="patient"
        )
        existing_pk = existing.pk
        self.assertIsNone(existing.clerk_id)

        token = make_token(
            sub="user_existing123",
            email="existing@arogya.test",
            name="Existing User",
            metadata={"role": "patient"},
        )
        resp = self.client.get(ME_URL, **bearer(token))

        self.assertEqual(resp.status_code, status.HTTP_200_OK, resp.content)
        # Same PK reused, no duplicate row created for the colliding email.
        self.assertEqual(
            User.objects.filter(email__iexact="existing@arogya.test").count(), 1
        )
        existing.refresh_from_db()
        self.assertEqual(existing.pk, existing_pk)
        self.assertEqual(existing.clerk_id, "user_existing123")

    def test_role_sync_clerk_authoritative(self):
        user = User.objects.create(
            email="syncrole@arogya.test",
            name="Sync Role",
            role="doctor",
            clerk_id="user_syncrole",
        )
        self.assertEqual(user.role, "doctor")

        token = make_token(
            sub="user_syncrole",
            email="syncrole@arogya.test",
            name="Sync Role",
            metadata={"role": "patient"},
        )
        resp = self.client.get(ME_URL, **bearer(token))

        self.assertEqual(resp.status_code, status.HTTP_200_OK, resp.content)
        self.assertEqual(resp.json()["role"], "patient")
        # The proof this test needs: the LOCAL row actually changed, not
        # just that the request came back with the claimed role.
        user.refresh_from_db()
        self.assertEqual(user.role, "patient")

    def test_no_auth_header_returns_401_with_bearer_challenge(self):
        resp = self.client.get(ME_URL)

        self.assertEqual(resp.status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertTrue(resp["WWW-Authenticate"].startswith("Bearer"))

    def test_malformed_header_returns_401(self):
        resp = self.client.get(ME_URL, HTTP_AUTHORIZATION="Bearer")

        self.assertEqual(resp.status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertEqual(resp.json()["detail"], "Malformed Authorization header.")

    def test_bad_signature_returns_401(self):
        # Known kid (so JWKS lookup succeeds and returns the *real* public
        # key) but signed with an unrelated private key.
        token = make_token(key=UNRELATED_PRIVATE_KEY)
        resp = self.client.get(ME_URL, **bearer(token))

        self.assertEqual(resp.status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertEqual(resp.json()["detail"], "Invalid token.")

    def test_inactive_user_returns_401(self):
        User.objects.create(
            email="inactive@arogya.test",
            name="Inactive User",
            role="patient",
            clerk_id="user_inactive",
            is_active=False,
        )
        token = make_token(
            sub="user_inactive",
            email="inactive@arogya.test",
            name="Inactive User",
            metadata={"role": "patient"},
        )
        resp = self.client.get(ME_URL, **bearer(token))

        self.assertEqual(resp.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_jwks_fetch_error_returns_401(self):
        token = make_token()
        with mock.patch(
            "jwt.PyJWKClient.fetch_data", side_effect=ConnectionError("boom")
        ):
            resp = self.client.get(ME_URL, **bearer(token))

        self.assertEqual(resp.status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertEqual(resp.json()["detail"], "Unable to fetch JWKS.")

    def test_clerk_not_configured_returns_401(self):
        token = make_token()
        with override_settings(CLERK_JWKS_URL=""):
            resp = self.client.get(ME_URL, **bearer(token))

        self.assertEqual(resp.status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertEqual(resp.json()["detail"], "Clerk not configured.")

    def test_simplejwt_endpoints_removed(self):
        # An unmatched URL falls through to Django's built-in 404 view,
        # which renders a template. Under Python 3.14 + Django 5.0 (this
        # project's pinned combo), the test client's template-tracking
        # signal receiver (`store_rendered_templates`, used only to expose
        # `response.templates`/`.context` in tests — irrelevant here) hits
        # an unrelated `copy()`/`Context.__copy__` incompatibility and
        # crashes the request before a response is returned. Stub that
        # receiver out so the real 404 response comes back normally.
        with mock.patch("django.test.client.store_rendered_templates"):
            for path in (
                "/api/auth/login/",
                "/api/auth/register/",
                "/api/auth/refresh/",
            ):
                resp = self.client.post(path, {}, format="json")
                self.assertEqual(resp.status_code, status.HTTP_404_NOT_FOUND, path)
