"""Admin portal API (PRD §11.2, §5.5).

- ``GET  /api/admin/stats/``            aggregate dashboard counts
- ``GET  /api/admin/users/``            user directory (admin-only)
- ``POST /api/admin/users/{id}/role/``  Clerk-first role change + local mirror

All views require the platform ``admin`` role (``core.permissions.IsAdmin``);
authentication is the global Clerk JWT class.
"""
from django.contrib.auth import get_user_model
from django.db.models import Count
from django.shortcuts import get_object_or_404
from drf_spectacular.utils import extend_schema
from rest_framework import status
from rest_framework.generics import ListAPIView
from rest_framework.response import Response
from rest_framework.views import APIView

from clinical.models import Appointment, TriageSession
from core.permissions import IsAdmin
from pharmacy.models import Prescription

from . import clerk
from .serializers import AdminUserSerializer

User = get_user_model()

VALID_ROLES = {"patient", "doctor", "pharmacy", "admin"}

# Canonical key lists — iterated so a stat key can never go missing and an
# unexpected DB value can never remove a key (zero-filled).
_LEVELS = ["RED", "YELLOW", "GREEN", "BLUE"]
_LAYERS = ["L1", "L2", "L3", "fallback"]
_BOOKING_STATES = ["booked", "completed", "cancelled"]


@extend_schema(tags=["admin"])
class AdminStatsView(APIView):
    """Aggregate platform stats for the admin dashboard.

    Empty DB → all-zero counts and ``fillRate: null`` (HTTP 200, never a 500).
    """

    permission_classes = [IsAdmin]

    def get(self, request):
        level_counts = dict(
            TriageSession.objects.values_list("level")
            .annotate(c=Count("id"))
            .values_list("level", "c")
        )
        layer_counts = dict(
            TriageSession.objects.values_list("layer_used")
            .annotate(c=Count("id"))
            .values_list("layer_used", "c")
        )
        booking_counts = dict(
            Appointment.objects.values_list("status")
            .annotate(c=Count("id"))
            .values_list("status", "c")
        )
        rx_total = Prescription.objects.count()
        rx_filled = Prescription.objects.filter(status="filled").count()

        return Response(
            {
                "triageLevels": {k: level_counts.get(k, 0) for k in _LEVELS},
                "redFlagCount": TriageSession.objects.exclude(red_flag_hit="").count(),
                "layerUsage": {k: layer_counts.get(k, 0) for k in _LAYERS},
                "bookings": {
                    "total": Appointment.objects.count(),
                    **{k: booking_counts.get(k, 0) for k in _BOOKING_STATES},
                },
                "fillRate": round(rx_filled / rx_total, 3) if rx_total else None,
            }
        )


@extend_schema(tags=["admin"])
class AdminUserListView(ListAPIView):
    """User directory (admin-only). Default DRF pagination (demo scale)."""

    permission_classes = [IsAdmin]
    serializer_class = AdminUserSerializer
    queryset = User.objects.order_by("email")


@extend_schema(tags=["admin"])
class AdminUserRoleView(APIView):
    """Change a user's role. Clerk is updated FIRST; the local mirror is only
    written on success (Clerk failure → 502, zero local writes)."""

    permission_classes = [IsAdmin]

    def post(self, request, user_id):
        role = request.data.get("role")
        # 1. Validate the requested role.
        if role not in VALID_ROLES:
            return Response(
                {"detail": "invalid role"}, status=status.HTTP_400_BAD_REQUEST
            )
        # 2. Resolve the target.
        target = get_object_or_404(User, pk=user_id)
        # 3. Block self-demotion (a self "change" to admin is a harmless no-op).
        if target.pk == request.user.pk and role != "admin":
            return Response(
                {"detail": "you cannot remove your own admin role"},
                status=status.HTTP_403_FORBIDDEN,
            )
        # 4. Must have a linked Clerk account to mirror the change to.
        if not target.clerk_id:
            return Response(
                {"detail": "user has no linked Clerk account"},
                status=status.HTTP_409_CONFLICT,
            )
        # 5. Clerk FIRST — on failure make NO local change.
        try:
            clerk.set_user_role(target.clerk_id, role)
        except clerk.ClerkAPIError:
            return Response(
                {"detail": "failed to update role in Clerk; no local changes made"},
                status=status.HTTP_502_BAD_GATEWAY,
            )
        # 6. Mirror locally only after Clerk succeeded.
        target.role = role
        target.save(update_fields=["role"])
        return Response(AdminUserSerializer(target).data, status=status.HTTP_200_OK)
