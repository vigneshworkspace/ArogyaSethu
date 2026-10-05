from drf_spectacular.utils import extend_schema
from rest_framework import generics, permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.views import TokenObtainPairView

from .models import UserRole
from .serializers import (
    EmailTokenObtainPairSerializer,
    RegisterSerializer,
    UserSerializer,
)


@extend_schema(tags=["auth"])
class RegisterView(generics.CreateAPIView):
    """Sign up a new account (doctor / patient / pharmacy)."""

    serializer_class = RegisterSerializer
    permission_classes = [permissions.AllowAny]


@extend_schema(tags=["auth"])
class LoginView(TokenObtainPairView):
    """Obtain a JWT access/refresh pair via email + password.

    Returns: {"access", "refresh", "user": {...}}.
    """

    serializer_class = EmailTokenObtainPairSerializer
    permission_classes = [permissions.AllowAny]


@extend_schema(tags=["auth"])
class MeView(APIView):
    """Return the currently authenticated user."""

    permission_classes = [permissions.IsAuthenticated]

    @extend_schema(responses=UserSerializer)
    def get(self, request):
        return Response(UserSerializer(request.user).data)


# Roles a caller may self-assign (never admin).
_SELF_ASSIGNABLE_ROLES = {UserRole.PATIENT, UserRole.DOCTOR, UserRole.PHARMACY}


@extend_schema(tags=["auth"])
class SetRoleView(APIView):
    """Let a freshly-provisioned Clerk user declare their provider role.

    Clerk-provisioned users default to ``patient``. This one-time-ish switch
    lets them become a doctor/pharmacy *before* they commit to it (i.e. while
    still a patient with no provider profile). Admin can never be self-assigned;
    admins are minted only via the ``set_role`` management command.
    """

    permission_classes = [permissions.IsAuthenticated]

    @extend_schema(responses=UserSerializer)
    def post(self, request):
        role = (request.data.get("role") or "").strip()

        if role == UserRole.ADMIN:
            return Response(
                {"role": ["Admin role cannot be self-assigned."]},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if role not in _SELF_ASSIGNABLE_ROLES:
            return Response(
                {"role": ["Role must be one of: patient, doctor, pharmacy."]},
                status=status.HTTP_400_BAD_REQUEST,
            )

        user = request.user
        has_provider_profile = bool(
            getattr(user, "doctor_profile", None)
            or getattr(user, "pharmacy_profile", None)
        )
        if user.role != UserRole.PATIENT or has_provider_profile:
            return Response(
                {"detail": "Role can no longer be changed once a provider role is set."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        user.role = role
        user.save(update_fields=["role"])
        return Response(UserSerializer(user).data)
