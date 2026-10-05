"""Provider onboarding + admin verification endpoints.

Provider self-service (`/api/providers/`):
  * POST doctor/apply/    — submit/resubmit a doctor application
  * POST pharmacy/apply/  — submit/resubmit a pharmacy application
  * GET  me/              — the caller's own application status

Admin review (`/api/admin/`, IsAdmin):
  * GET  verifications/                       — merged applicant queue
  * GET  verifications/<kind>/<id>/           — full application detail
  * POST verifications/<kind>/<id>/approve/   — approve
  * POST verifications/<kind>/<id>/reject/    — reject (reason required)
  * POST verifications/<kind>/<id>/suspend/   — suspend (reason optional)
"""
from datetime import datetime, timezone as _tz

from django.shortcuts import get_object_or_404
from django.utils import timezone
from drf_spectacular.utils import extend_schema
from rest_framework import status
from rest_framework.pagination import PageNumberPagination
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from clinical.models import Doctor
from core.models import VerificationStatus
from core.permissions import IsAdmin, IsDoctor, IsPharmacy
from pharmacy.models import Pharmacy

from .serializers import (
    DoctorApplySerializer,
    DoctorProfileSerializer,
    PharmacyApplySerializer,
    PharmacyProfileSerializer,
)

# Earliest possible aware timestamp — sort key fallback for applicants that
# somehow lack a submitted_at.
_EPOCH = datetime.min.replace(tzinfo=_tz.utc)

# Per-kind wiring so admin routes stay generic.
_KINDS = {
    "doctor": {
        "model": Doctor,
        "profile_serializer": DoctorProfileSerializer,
        "related": "doctor_profile",
    },
    "pharmacy": {
        "model": Pharmacy,
        "profile_serializer": PharmacyProfileSerializer,
        "related": "pharmacy_profile",
    },
}


# ===========================================================================
# Provider self-service
# ===========================================================================
class _ApplyView(APIView):
    """Shared create-or-update-then-submit logic for provider applications."""

    apply_serializer = None
    profile_serializer = None
    related_name = None

    def post(self, request):
        profile = getattr(request.user, self.related_name, None)
        serializer = self.apply_serializer(
            instance=profile, data=request.data, partial=profile is not None
        )
        serializer.is_valid(raise_exception=True)
        extra = {
            "user": request.user,
            "verification_status": VerificationStatus.PENDING,
            "submitted_at": timezone.now(),
            "review_note": "",
        }
        if profile is None and not serializer.validated_data.get("name"):
            # A fresh profile needs a display name only when the applicant did
            # not supply one (doctors have no `name` field; a pharmacy submits
            # its business name). Never override the submitted name — save()
            # merges kwargs over validated_data, so defaulting unconditionally
            # would clobber the pharmacy's business name with the contact name.
            extra["name"] = request.user.name
        profile = serializer.save(**extra)
        data = self.profile_serializer(profile, context={"request": request}).data
        return Response(data, status=status.HTTP_200_OK)


@extend_schema(tags=["providers"])
class DoctorApplyView(_ApplyView):
    permission_classes = [IsAuthenticated, IsDoctor]
    apply_serializer = DoctorApplySerializer
    profile_serializer = DoctorProfileSerializer
    related_name = "doctor_profile"


@extend_schema(tags=["providers"])
class PharmacyApplyView(_ApplyView):
    permission_classes = [IsAuthenticated, IsPharmacy]
    apply_serializer = PharmacyApplySerializer
    profile_serializer = PharmacyProfileSerializer
    related_name = "pharmacy_profile"


@extend_schema(tags=["providers"])
class ProviderMeView(APIView):
    """The caller's own provider application status."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        user = request.user
        if user.role == "doctor":
            return self._profile(request, "doctor", "doctor_profile", DoctorProfileSerializer)
        if user.role == "pharmacy":
            return self._profile(request, "pharmacy", "pharmacy_profile", PharmacyProfileSerializer)
        # patient / admin: no provider concept.
        return Response({"kind": None, "verificationStatus": None})

    def _profile(self, request, kind, related, serializer_cls):
        profile = getattr(request.user, related, None)
        if profile is None:
            return Response({"kind": kind, "verificationStatus": "unsubmitted"})
        data = serializer_cls(profile, context={"request": request}).data
        data["kind"] = kind
        return Response(data)


# ===========================================================================
# Admin verification review
# ===========================================================================
def _resolve_kind(kind):
    """Return the per-kind config dict or None for an unknown kind."""
    return _KINDS.get(kind)


class AdminVerificationListView(APIView):
    """Merged applicant queue across Doctor + Pharmacy (linked-user rows only)."""

    permission_classes = [IsAuthenticated, IsAdmin]

    def get(self, request):
        status_filter = request.query_params.get("status")
        kind_filter = request.query_params.get("kind")
        rows = []
        for kind, cfg in _KINDS.items():
            if kind_filter and kind_filter != kind:
                continue
            qs = cfg["model"].objects.filter(user__isnull=False).select_related("user")
            if status_filter:
                qs = qs.filter(verification_status=status_filter)
            for obj in qs:
                rows.append(
                    {
                        "id": obj.id,
                        "kind": kind,
                        "userName": obj.user.name,
                        "userEmail": obj.user.email,
                        "credentialNumber": obj.credential_number,
                        "verificationStatus": obj.verification_status,
                        "submittedAt": obj.submitted_at,
                    }
                )
        rows.sort(key=lambda r: r["submittedAt"] or _EPOCH, reverse=True)
        paginator = PageNumberPagination()
        page = paginator.paginate_queryset(rows, request, view=self)
        return paginator.get_paginated_response(page)


class AdminVerificationDetailView(APIView):
    permission_classes = [IsAuthenticated, IsAdmin]

    def get(self, request, kind, pk):
        cfg = _resolve_kind(kind)
        if cfg is None:
            return Response({"detail": "Unknown provider kind."}, status=status.HTTP_404_NOT_FOUND)
        obj = get_object_or_404(cfg["model"], pk=pk)
        data = cfg["profile_serializer"](obj, context={"request": request}).data
        data["kind"] = kind
        return Response(data)


class _AdminActionView(APIView):
    """Base for approve/reject/suspend — resolves the target then applies a
    status transition + review audit metadata."""

    permission_classes = [IsAuthenticated, IsAdmin]

    def _apply(self, request, kind, pk, *, new_status, note):
        cfg = _resolve_kind(kind)
        if cfg is None:
            return Response({"detail": "Unknown provider kind."}, status=status.HTTP_404_NOT_FOUND)
        obj = get_object_or_404(cfg["model"], pk=pk)
        obj.verification_status = new_status
        obj.reviewed_at = timezone.now()
        obj.reviewed_by = request.user
        if note is not None:
            obj.review_note = note
        obj.save()
        data = cfg["profile_serializer"](obj, context={"request": request}).data
        data["kind"] = kind
        return Response(data)


class AdminApproveView(_AdminActionView):
    def post(self, request, kind, pk):
        return self._apply(request, kind, pk, new_status=VerificationStatus.APPROVED, note=None)


class AdminRejectView(_AdminActionView):
    def post(self, request, kind, pk):
        reason = request.data.get("reason", "")
        if not str(reason).strip():
            return Response(
                {"reason": ["A rejection reason is required."]},
                status=status.HTTP_400_BAD_REQUEST,
            )
        return self._apply(request, kind, pk, new_status=VerificationStatus.REJECTED, note=reason)


class AdminSuspendView(_AdminActionView):
    def post(self, request, kind, pk):
        reason = request.data.get("reason", "")
        return self._apply(request, kind, pk, new_status=VerificationStatus.SUSPENDED, note=reason)
