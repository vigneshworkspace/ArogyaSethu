"""Clerk JWT authentication for DRF.

Clerk is the identity provider. Every authenticated API request carries a
Clerk-issued JWT in ``Authorization: Bearer <jwt>``. We verify the signature
against Clerk's public JWKS (no secret key required), check the issuer and
expiry, then map the token's ``sub`` (Clerk user id) onto a local Django
``User`` — provisioning one lazily on first sight.

Django remains the source of truth for ``role`` and ``verificationStatus``;
Clerk only proves *who* the caller is, never *what they may do*.
"""
import json
import threading
import time
import urllib.request

import jwt
from django.conf import settings
from django.contrib.auth import get_user_model
from django.db import IntegrityError, transaction
from drf_spectacular.extensions import OpenApiAuthenticationExtension
from jwt.algorithms import RSAAlgorithm
from rest_framework.authentication import BaseAuthentication, get_authorization_header
from rest_framework.exceptions import AuthenticationFailed

from accounts.models import UserRole

# Cache the JWKS signing keys by `kid` for ~1h. Clerk rotates keys rarely; a
# genuine rotation surfaces a new `kid`, which we pick up by refetching — but at
# most once per cooldown window so an attacker flooding requests with forged
# `kid`s cannot force a blocking JWKS GET on every request (negative caching).
_JWKS_TTL_SECONDS = 3600
_JWKS_REFETCH_COOLDOWN_SECONDS = 60
_jwks_lock = threading.Lock()
_jwks_cache = {"keys": {}, "fetched_at": 0.0}


def _fetch_jwks():
    """Fetch Clerk's JWKS and return {kid: public_key}. Uses stdlib urllib so
    no extra runtime dependency is required."""
    req = urllib.request.Request(
        settings.CLERK_JWKS_URL, headers={"Accept": "application/json"}
    )
    with urllib.request.urlopen(req, timeout=10) as resp:  # noqa: S310 (trusted URL)
        data = json.loads(resp.read().decode("utf-8"))
    keys = {}
    for jwk in data.get("keys", []):
        kid = jwk.get("kid")
        if kid:
            keys[kid] = RSAAlgorithm.from_jwk(json.dumps(jwk))
    return keys


def _get_signing_key(kid):
    """Return the RSA public key for ``kid`` from the module cache.

    A hit on a non-stale cache never touches the network. A miss (unknown or
    stale ``kid``) refetches the JWKS to pick up key rotation, but only when the
    cache is stale OR we have not refetched within the cooldown window — so a
    flood of forged ``kid``s is served from the negative cache (return ``None``)
    without a per-request outbound HTTPS GET.
    """
    now = time.time()
    with _jwks_lock:
        age = now - _jwks_cache["fetched_at"]
        if kid in _jwks_cache["keys"] and age <= _JWKS_TTL_SECONDS:
            return _jwks_cache["keys"][kid]
        # Miss. Skip the network entirely when we refetched very recently: an
        # unknown/forged kid must not force a blocking JWKS GET on every request.
        if age < _JWKS_REFETCH_COOLDOWN_SECONDS:
            return None
    try:
        keys = _fetch_jwks()
    except Exception as exc:  # network / parse errors
        raise AuthenticationFailed("Unable to fetch Clerk signing keys.") from exc
    with _jwks_lock:
        _jwks_cache["keys"] = keys
        # Stamp the fetch time even when `kid` is absent so the next forged-kid
        # request hits the cooldown fast-path above and is rejected without I/O.
        _jwks_cache["fetched_at"] = time.time()
        return keys.get(kid)


class ClerkJWTAuthentication(BaseAuthentication):
    """Authenticate a request from its Clerk Bearer token."""

    keyword = b"bearer"

    def authenticate(self, request):
        auth = get_authorization_header(request).split()
        # No / non-Bearer header -> defer (let AllowAny views through, and let
        # SessionAuthentication or the IsAuthenticated permission decide).
        if not auth or auth[0].lower() != self.keyword:
            return None
        if len(auth) == 1:
            raise AuthenticationFailed("Invalid bearer header: no credentials provided.")
        if len(auth) > 2:
            raise AuthenticationFailed("Invalid bearer header: token may not contain spaces.")

        token = auth[1].decode("utf-8")
        payload = self._decode(token)
        user = self._get_or_create_user(payload)
        return (user, payload)

    def authenticate_header(self, request):
        # Drives the 401 (vs 403) WWW-Authenticate response.
        return "Bearer"

    # -- internals ---------------------------------------------------------
    def _decode(self, token):
        try:
            header = jwt.get_unverified_header(token)
        except jwt.PyJWTError as exc:
            raise AuthenticationFailed("Malformed token header.") from exc

        kid = header.get("kid")
        if not kid:
            raise AuthenticationFailed("Token header missing 'kid'.")

        public_key = _get_signing_key(kid)
        if public_key is None:
            raise AuthenticationFailed("No matching Clerk signing key for token.")

        try:
            return jwt.decode(
                token,
                public_key,
                algorithms=["RS256"],
                issuer=settings.CLERK_ISSUER,
                options={"verify_aud": False},
                leeway=10,
            )
        except jwt.PyJWTError as exc:
            raise AuthenticationFailed(f"Token verification failed: {exc}") from exc

    def _get_or_create_user(self, payload):
        sub = payload.get("sub")
        if not sub:
            raise AuthenticationFailed("Token missing 'sub' claim.")

        User = get_user_model()

        # Already linked to a Clerk identity -> use it directly.
        user = User.objects.filter(clerk_id=sub).first()
        if user is not None:
            return user

        email = (payload.get("email") or "").strip().lower()
        name = self._extract_name(payload)

        # Link a pre-existing (seeded/legacy) account by email, preserving its
        # role/verification. This is how demo accounts adopt a Clerk identity.
        #
        # SECURITY: linking trusts the token's email claim, so it must be a
        # *proven-owned* email — require Clerk's `email_verified` to be True and
        # fail closed if the claim is absent. Never auto-adopt a privileged
        # account this way: staff/superuser/admin rows must be bound explicitly
        # (set_role management command / manual clerk_id assignment), otherwise
        # an attacker whose token surfaces an admin's email could take it over.
        if email and payload.get("email_verified") is True:
            existing = User.objects.filter(
                email__iexact=email, clerk_id__isnull=True
            ).first()
            if existing is not None:
                if (
                    existing.is_staff
                    or existing.is_superuser
                    or existing.role == UserRole.ADMIN
                ):
                    raise AuthenticationFailed(
                        "This account cannot be linked automatically; "
                        "bind it explicitly via set_role."
                    )
                existing.clerk_id = sub
                if name and not existing.name:
                    existing.name = name
                    existing.save(update_fields=["clerk_id", "name"])
                else:
                    existing.save(update_fields=["clerk_id"])
                return existing

        # Fresh Clerk sign-up -> provision a patient. Email is unique on the
        # model, so fall back to a synthetic address when the token carries no
        # email (the account is still fully usable; the SPA can set a role next).
        user = User(
            clerk_id=sub,
            email=email or f"clerk_{sub}@users.noreply.arogya",
            name=name,
            role=UserRole.PATIENT,
        )
        user.set_unusable_password()
        try:
            # Savepoint so a unique-constraint failure only rolls back this
            # INSERT, leaving any surrounding transaction usable.
            with transaction.atomic():
                user.save()
        except IntegrityError as exc:
            # The email is already bound to another identity (e.g. an account
            # deleted+recreated in Clerk, or an unverified/privileged email that
            # skipped the link branch above). Surface a clean 401 instead of an
            # unhandled 500 from the unique-email constraint violation.
            raise AuthenticationFailed(
                "Account email already linked to another identity."
            ) from exc
        return user

    def _extract_name(self, payload):
        name = payload.get("name")
        if name:
            return name.strip()
        first = payload.get("first_name") or payload.get("firstName") or ""
        last = payload.get("last_name") or payload.get("lastName") or ""
        return f"{first} {last}".strip()


class ClerkJWTScheme(OpenApiAuthenticationExtension):
    """Advertise Clerk Bearer auth in the generated OpenAPI schema."""

    target_class = "core.authentication.ClerkJWTAuthentication"
    name = "ClerkBearer"

    def get_security_definition(self, auto_schema):
        return {"type": "http", "scheme": "bearer", "bearerFormat": "JWT"}
