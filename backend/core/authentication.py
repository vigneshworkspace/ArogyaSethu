"""Clerk JWT authentication — the only auth mechanism (PRD D2, §5.3)."""
import jwt
from django.conf import settings
from django.contrib.auth import get_user_model
from django.db import IntegrityError
from jwt import PyJWKClient, PyJWKClientError
from rest_framework import authentication, exceptions

_jwks_client = None  # module-level singleton: PyJWKClient caches the JWK set

def get_jwks_client() -> PyJWKClient:
    global _jwks_client
    if _jwks_client is None:
        _jwks_client = PyJWKClient(
            settings.CLERK_JWKS_URL,
            cache_jwk_set=True,
            lifespan=3600,   # §5.3: cache 1 h in memory
        )
    return _jwks_client

class ClerkJWTAuthentication(authentication.BaseAuthentication):
    www_authenticate_realm = "api"

    def authenticate(self, request):
        header = authentication.get_authorization_header(request).split()
        if not header or header[0].lower() != b"bearer":
            return None                     # no credentials -> 401 via permission
        if len(header) != 2:
            raise exceptions.AuthenticationFailed("Malformed Authorization header.")
        if not settings.CLERK_JWKS_URL or not settings.CLERK_ISSUER:
            raise exceptions.AuthenticationFailed("Clerk not configured.")
        try:
            token = header[1].decode()
        except UnicodeDecodeError:
            raise exceptions.AuthenticationFailed("Malformed Authorization header.")

        try:
            # PyJWKClient refetches the JWKS when the kid is absent from
            # the cached set (unknown-kid rotation, §5.3 step 2).
            signing_key = get_jwks_client().get_signing_key_from_jwt(token)
        except PyJWKClientError:
            raise exceptions.AuthenticationFailed("Unknown signing key.")
        except Exception:
            raise exceptions.AuthenticationFailed("Unable to fetch JWKS.")

        try:
            payload = jwt.decode(
                token,
                signing_key.key,
                algorithms=["RS256"],
                issuer=settings.CLERK_ISSUER,
                leeway=settings.CLERK_JWT_LEEWAY,   # clock skew: exp AND nbf
                options={"require": ["exp", "iat", "sub"], "verify_aud": False},
            )
        except jwt.ExpiredSignatureError:
            raise exceptions.AuthenticationFailed("Token expired.")
        except jwt.ImmatureSignatureError:
            raise exceptions.AuthenticationFailed("Token not yet valid.")
        except jwt.InvalidIssuerError:
            raise exceptions.AuthenticationFailed("Invalid issuer.")
        except jwt.InvalidTokenError:
            raise exceptions.AuthenticationFailed("Invalid token.")

        user = self._get_or_provision_user(payload)
        if not user.is_active:
            raise exceptions.AuthenticationFailed("User inactive or deleted.")
        return (user, payload)

    def authenticate_header(self, request):
        return f'Bearer realm="{self.www_authenticate_realm}"'

    @staticmethod
    def _get_or_provision_user(payload):
        User = get_user_model()
        sub = payload["sub"]
        metadata = payload.get("metadata") or {}
        role = metadata.get("role") or "patient"          # missing role -> patient
        valid_roles = {c[0] for c in User._meta.get_field("role").choices}
        if role not in valid_roles:
            role = "patient"                              # unknown role -> patient
        email = payload.get("email") or f"{sub}@clerk.local"
        name = payload.get("name") or email.split("@")[0]

        user = User.objects.filter(clerk_id=sub).first()
        if user is None:
            # Link pre-seeded demo users by email instead of colliding on
            # the unique email constraint (see plan Open questions #3).
            user = User.objects.filter(email__iexact=email).first()
            if user is not None:
                user.clerk_id = sub
                user.save(update_fields=["clerk_id"])
            else:
                try:
                    user = User.objects.create(
                        clerk_id=sub, email=email, name=name, role=role)
                except IntegrityError:
                    # Lost the race: another concurrent request just created
                    # this user (unique constraint on clerk_id/email). Fetch
                    # the row the winner created instead of erroring out.
                    user = User.objects.filter(clerk_id=sub).first() \
                        or User.objects.filter(email__iexact=email).first()
                    if user is None:
                        raise
                else:
                    user.set_unusable_password()
                    user.save(update_fields=["password"])
        if user.role != role:                             # §5.3: Clerk authoritative
            user.role = role
            user.save(update_fields=["role"])
        return user
