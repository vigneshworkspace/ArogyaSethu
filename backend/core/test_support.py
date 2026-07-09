"""Shared test scaffolding for Clerk-authenticated API tests.

`core.authentication.ClerkJWTAuthentication` verifies RS256 JWTs against a
JWKS fetched from Clerk. Tests can't hit the real Clerk service, so this
module mints its own RSA keypair at import time, exposes it as a JWKS dict
shaped like Clerk's `.well-known/jwks.json`, and provides a mixin that wires
`ClerkJWTAuthentication` to trust that JWKS for the duration of a test.

Usage:

    class MyTests(ClerkAuthTestMixin, APITestCase):
        def test_something(self):
            self.auth_as(some_user)
            ...
"""
import time
from unittest import mock

import jwt
from jwt.algorithms import RSAAlgorithm
from cryptography.hazmat.primitives.asymmetric import rsa
from django.test import override_settings

# --------------------------------------------------------------------------
# One RSA keypair for the whole test run, plus the JWKS it publishes.
# --------------------------------------------------------------------------
_PRIVATE_KEY = rsa.generate_private_key(public_exponent=65537, key_size=2048)
_PUBLIC_KEY = _PRIVATE_KEY.public_key()
TEST_KID = "test-clerk-kid-1"
TEST_ISSUER = "https://clerk.test.example/issuer"

_jwk = RSAAlgorithm.to_jwk(_PUBLIC_KEY, as_dict=True)
_jwk.update({"kid": TEST_KID, "use": "sig", "alg": "RS256"})
TEST_JWKS = {"keys": [_jwk]}

# A second keypair/kid, published in a *separate* JWKS dict, for exercising
# the "unknown kid triggers a JWKS refetch" rotation path (§5.3 step 2).
# Tests that need it mock `fetch_data` with `side_effect=[TEST_JWKS,
# TEST_JWKS_WITH_KID2]` so the first (cached) fetch misses and the refetch
# hits.
_PRIVATE_KEY_2 = rsa.generate_private_key(public_exponent=65537, key_size=2048)
_PUBLIC_KEY_2 = _PRIVATE_KEY_2.public_key()
TEST_KID_2 = "test-clerk-kid-2"

_jwk_2 = RSAAlgorithm.to_jwk(_PUBLIC_KEY_2, as_dict=True)
_jwk_2.update({"kid": TEST_KID_2, "use": "sig", "alg": "RS256"})
TEST_JWKS_WITH_KID2 = {"keys": TEST_JWKS["keys"] + [_jwk_2]}

# A keypair that is never published in any JWKS above. Used to sign a token
# with a *known* kid but the *wrong* private key, so JWKS lookup succeeds
# but signature verification must fail ("bad signature" case).
UNRELATED_PRIVATE_KEY = rsa.generate_private_key(public_exponent=65537, key_size=2048)

# Exposed for tests that need to sign directly against the rotated key.
TEST_PRIVATE_KEY_2 = _PRIVATE_KEY_2


def make_token(claims=None, *, key=None, headers=None, **claim_overrides):
    """Mint a raw RS256 JWT from claims, no `User` object required.

    Defaults mirror a Clerk session token's shape (see `make_clerk_token`)
    but use a fixed placeholder `sub`/email/name, so callers can exercise
    edge cases — unseen `sub`, wrong issuer, bad signature, missing/unknown
    role, clock skew, an unpublished `kid` — that don't correspond to any
    real `User` row. `claims` (a dict) and `claim_overrides` (kwargs) both
    layer on top of the defaults; kwargs win if both set the same key.

    `key` overrides the signing key (default: the module's throwaway RSA
    private key) and `headers` overrides/extends the JOSE header (default:
    `{"kid": TEST_KID}`) — together these let a test sign a token with an
    unrelated key or an unpublished kid.
    """
    now = int(time.time())
    payload = {
        "sub": "user_abc",
        "iss": TEST_ISSUER,
        "iat": now,
        "nbf": now,
        "exp": now + 60,
        "email": "patient@arogya.test",
        "name": "John Doe",
        "metadata": {"role": "patient"},
    }
    if claims:
        payload.update(claims)
    payload.update(claim_overrides)

    signing_key = _PRIVATE_KEY if key is None else key
    jose_headers = {"kid": TEST_KID}
    if headers:
        jose_headers.update(headers)

    return jwt.encode(payload, signing_key, algorithm="RS256", headers=jose_headers)


def make_clerk_token(user, **claim_overrides):
    """Mint an RS256 JWT shaped like a Clerk session token for `user`.

    Signed with the module's throwaway private key and the fixed TEST_KID,
    so it verifies against TEST_JWKS. `claim_overrides` lets a caller
    override or add claims on top of the defaults.
    """
    sub = getattr(user, "clerk_id", None) or f"user_test_{user.pk}"
    claims = {
        "sub": sub,
        "email": user.email,
        "name": user.name,
        "metadata": {"role": user.role},
    }
    claims.update(claim_overrides)
    return make_token(claims)


class ClerkAuthTestMixin:
    """Mix into an APITestCase to authenticate requests as Clerk users.

    Points `ClerkJWTAuthentication` at the module's fake JWKS for the
    duration of each test, then exposes `auth_as(user)` to mint a token and
    set it as the client's bearer credential.
    """

    def setUp(self):
        super().setUp()

        override = override_settings(
            CLERK_JWKS_URL="https://clerk.test.example/.well-known/jwks.json",
            CLERK_ISSUER=TEST_ISSUER,
            CLERK_JWT_LEEWAY=30,
        )
        override.enable()
        self.addCleanup(override.disable)

        fetch_patcher = mock.patch(
            "jwt.PyJWKClient.fetch_data", return_value=TEST_JWKS
        )
        fetch_patcher.start()
        self.addCleanup(fetch_patcher.stop)

        # The auth module caches a PyJWKClient singleton at module level;
        # each test needs its own so the mocked fetch_data actually fires.
        import core.authentication as auth_module

        auth_module._jwks_client = None
        self.addCleanup(setattr, auth_module, "_jwks_client", None)

    def auth_as(self, user):
        token = make_clerk_token(user)
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {token}")
