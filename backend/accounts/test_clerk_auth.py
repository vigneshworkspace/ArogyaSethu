"""Focused tests for Clerk JWT authentication (the identity swap).

We never touch the network: an ephemeral RSA keypair is generated in-process,
used to sign RS256 tokens with the right issuer, and its public key is injected
into the module-level JWKS cache (or via a monkeypatched fetch) so
``ClerkJWTAuthentication`` verifies them exactly as it would a real Clerk token.

Covers: a valid token provisions a Django User; new users default to patient;
name/email claims are stored; the same `sub` reuses one user; an existing
seeded account is linked by email (role preserved); an unknown `kid` triggers a
JWKS refetch; bad signature / wrong issuer / no header are rejected; and the
`set-role` rules (doctor ok, admin rejected, locked after a provider profile).
"""
import time

import jwt
from cryptography.hazmat.primitives.asymmetric import rsa
from django.conf import settings
from django.contrib.auth import get_user_model
from rest_framework import status
from rest_framework.test import APITestCase

from clinical.models import Doctor
from core import authentication as clerk_auth

User = get_user_model()

KID = "test-key-1"


def _make_keypair():
    private_key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    return private_key, private_key.public_key()


class ClerkAuthTests(APITestCase):
    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        cls.private_key, cls.public_key = _make_keypair()

    def setUp(self):
        # Prime the JWKS cache with our ephemeral public key (no network).
        clerk_auth._jwks_cache["keys"] = {KID: self.public_key}
        clerk_auth._jwks_cache["fetched_at"] = time.time()

    def tearDown(self):
        clerk_auth._jwks_cache["keys"] = {}
        clerk_auth._jwks_cache["fetched_at"] = 0.0

    # -- helpers -----------------------------------------------------------
    def _token(self, sub, *, iss=None, key=None, kid=KID, **claims):
        now = int(time.time())
        payload = {
            "sub": sub,
            "iss": iss if iss is not None else settings.CLERK_ISSUER,
            "iat": now,
            "exp": now + 300,
            **claims,
        }
        return jwt.encode(
            payload, key or self.private_key, algorithm="RS256", headers={"kid": kid}
        )

    def _bearer(self, token):
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {token}")

    # -- provisioning ------------------------------------------------------
    def test_valid_token_provisions_patient_user(self):
        self._bearer(self._token("user_abc", email="Jane@Example.com", name="Jane Roe"))
        resp = self.client.get("/api/auth/me/")
        self.assertEqual(resp.status_code, status.HTTP_200_OK, resp.content)
        body = resp.json()
        # New Clerk user defaults to patient with identity from the claims.
        self.assertEqual(body["role"], "patient")
        self.assertEqual(body["clerkId"], "user_abc")
        self.assertEqual(body["email"], "jane@example.com")
        self.assertEqual(body["name"], "Jane Roe")
        self.assertEqual(User.objects.filter(clerk_id="user_abc").count(), 1)

    def test_name_from_first_last_claims(self):
        self._bearer(self._token("user_fl", first_name="Anil", last_name="Kumar"))
        self.client.get("/api/auth/me/")
        self.assertEqual(User.objects.get(clerk_id="user_fl").name, "Anil Kumar")

    def test_same_sub_reuses_single_user(self):
        self._bearer(self._token("user_dup", email="dup@example.com"))
        self.client.get("/api/auth/me/")
        self.client.get("/api/auth/me/")
        self.assertEqual(User.objects.filter(clerk_id="user_dup").count(), 1)

    def test_missing_email_still_provisions(self):
        self._bearer(self._token("user_noemail"))
        resp = self.client.get("/api/auth/me/")
        self.assertEqual(resp.status_code, status.HTTP_200_OK, resp.content)
        user = User.objects.get(clerk_id="user_noemail")
        self.assertEqual(user.role, "patient")

    def test_links_existing_account_by_email_preserving_role(self):
        # A seeded/legacy account with no clerk_id keeps its role when linked —
        # but only for a *verified* email (proven-owned).
        seeded = User.objects.create_user(
            email="seed@arogya.test", password="pw123456", name="Seed Doc", role="doctor"
        )
        self._bearer(
            self._token("user_seed", email="seed@arogya.test", email_verified=True)
        )
        resp = self.client.get("/api/auth/me/")
        self.assertEqual(resp.status_code, status.HTTP_200_OK, resp.content)
        seeded.refresh_from_db()
        self.assertEqual(seeded.clerk_id, "user_seed")
        self.assertEqual(seeded.role, "doctor")
        self.assertEqual(resp.json()["role"], "doctor")
        # No duplicate account was created.
        self.assertEqual(User.objects.filter(email="seed@arogya.test").count(), 1)

    def test_unverified_email_does_not_link_existing_account(self):
        # Without email_verified=True the email claim is untrusted: the seeded
        # account must NOT be adopted. The unique-email constraint then makes the
        # fallback provisioning fail closed with a 401 (never a takeover).
        seeded = User.objects.create_user(
            email="seed2@arogya.test", password="pw123456", name="Seed Doc", role="doctor"
        )
        self._bearer(self._token("user_unverified", email="seed2@arogya.test"))
        resp = self.client.get("/api/auth/me/")
        self.assertEqual(resp.status_code, status.HTTP_401_UNAUTHORIZED, resp.content)
        seeded.refresh_from_db()
        self.assertIsNone(seeded.clerk_id)
        self.assertEqual(seeded.role, "doctor")

    def test_privileged_account_is_never_auto_linked_by_email(self):
        # An admin/superuser row is never adopted by an email match, even with a
        # verified email — the classic role/admin-takeover vector.
        admin = User.objects.create_user(
            email="admin@arogya.test", password="pw123456", name="Platform Admin",
            role="admin", is_staff=True, is_superuser=True,
        )
        self._bearer(
            self._token("user_attacker", email="admin@arogya.test", email_verified=True)
        )
        resp = self.client.get("/api/auth/me/")
        self.assertEqual(resp.status_code, status.HTTP_401_UNAUTHORIZED, resp.content)
        admin.refresh_from_db()
        self.assertIsNone(admin.clerk_id)
        self.assertEqual(admin.role, "admin")
        # No new identity was bound to the attacker's sub.
        self.assertFalse(User.objects.filter(clerk_id="user_attacker").exists())

    def test_email_collision_with_linked_account_returns_401(self):
        # An email already bound to a DIFFERENT Clerk identity must surface as a
        # clean 401, not an unhandled IntegrityError (HTTP 500).
        User.objects.create_user(
            email="dupe@example.com", password="pw123456", name="First", role="patient",
        )
        User.objects.filter(email="dupe@example.com").update(clerk_id="sub_first")
        self._bearer(
            self._token("sub_second", email="dupe@example.com", email_verified=True)
        )
        resp = self.client.get("/api/auth/me/")
        self.assertEqual(resp.status_code, status.HTTP_401_UNAUTHORIZED, resp.content)
        self.assertFalse(User.objects.filter(clerk_id="sub_second").exists())

    def test_unknown_kid_with_fresh_cache_does_not_refetch(self):
        # A forged/unknown kid on a FRESH cache is negative-cached (401) without
        # any outbound JWKS fetch — the DoS-amplification guard.
        calls = {"n": 0}

        def fake_fetch():
            calls["n"] += 1
            return {KID: self.public_key}

        original = clerk_auth._fetch_jwks
        clerk_auth._fetch_jwks = fake_fetch
        try:
            self._bearer(self._token("user_forged_kid", kid="forged-kid-999"))
            resp = self.client.get("/api/auth/me/")
        finally:
            clerk_auth._fetch_jwks = original
        self.assertEqual(resp.status_code, status.HTTP_401_UNAUTHORIZED, resp.content)
        self.assertEqual(calls["n"], 0)

    def test_unknown_kid_triggers_refetch(self):
        # Empty cache so the kid is unknown -> _get_signing_key must refetch.
        clerk_auth._jwks_cache["keys"] = {}
        clerk_auth._jwks_cache["fetched_at"] = 0.0
        calls = {"n": 0}

        def fake_fetch():
            calls["n"] += 1
            return {KID: self.public_key}

        original = clerk_auth._fetch_jwks
        clerk_auth._fetch_jwks = fake_fetch
        try:
            self._bearer(self._token("user_refetch"))
            resp = self.client.get("/api/auth/me/")
        finally:
            clerk_auth._fetch_jwks = original
        self.assertEqual(resp.status_code, status.HTTP_200_OK, resp.content)
        self.assertEqual(calls["n"], 1)

    # -- rejection ---------------------------------------------------------
    def test_no_header_is_unauthorized(self):
        resp = self.client.get("/api/auth/me/")
        self.assertEqual(resp.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_bad_signature_rejected(self):
        other_priv, _ = _make_keypair()
        self._bearer(self._token("user_bad", key=other_priv))
        resp = self.client.get("/api/auth/me/")
        self.assertEqual(resp.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_wrong_issuer_rejected(self):
        self._bearer(self._token("user_iss", iss="https://evil.example.com"))
        resp = self.client.get("/api/auth/me/")
        self.assertEqual(resp.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_expired_token_rejected(self):
        now = int(time.time())
        token = jwt.encode(
            {"sub": "user_exp", "iss": settings.CLERK_ISSUER, "iat": now - 100, "exp": now - 20},
            self.private_key,
            algorithm="RS256",
            headers={"kid": KID},
        )
        self._bearer(token)
        resp = self.client.get("/api/auth/me/")
        self.assertEqual(resp.status_code, status.HTTP_401_UNAUTHORIZED)

    # -- set-role ----------------------------------------------------------
    def test_set_role_to_doctor(self):
        self._bearer(self._token("user_setdoc", email="setdoc@example.com"))
        resp = self.client.post("/api/auth/set-role/", {"role": "doctor"}, format="json")
        self.assertEqual(resp.status_code, status.HTTP_200_OK, resp.content)
        self.assertEqual(resp.json()["role"], "doctor")
        self.assertEqual(User.objects.get(clerk_id="user_setdoc").role, "doctor")

    def test_set_role_admin_rejected(self):
        self._bearer(self._token("user_setadmin", email="setadmin@example.com"))
        resp = self.client.post("/api/auth/set-role/", {"role": "admin"}, format="json")
        self.assertEqual(resp.status_code, status.HTTP_400_BAD_REQUEST, resp.content)
        self.assertIn("role", resp.json())
        self.assertEqual(User.objects.get(clerk_id="user_setadmin").role, "patient")

    def test_set_role_invalid_rejected(self):
        self._bearer(self._token("user_setbad", email="setbad@example.com"))
        resp = self.client.post("/api/auth/set-role/", {"role": "wizard"}, format="json")
        self.assertEqual(resp.status_code, status.HTTP_400_BAD_REQUEST, resp.content)

    def test_set_role_locked_after_provider_profile(self):
        self._bearer(self._token("user_locked", email="locked@example.com"))
        self.client.get("/api/auth/me/")  # provision
        user = User.objects.get(clerk_id="user_locked")
        # Commit to doctor + create a provider profile.
        user.role = "doctor"
        user.save(update_fields=["role"])
        Doctor.objects.create(
            user=user, name="Locked Doc", speciality="GP", hospital_name="H",
            city="C", verification_status="pending",
        )
        resp = self.client.post("/api/auth/set-role/", {"role": "pharmacy"}, format="json")
        self.assertEqual(resp.status_code, status.HTTP_400_BAD_REQUEST, resp.content)
        user.refresh_from_db()
        self.assertEqual(user.role, "doctor")
